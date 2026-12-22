"""Generate schematic fat compartments. Run python3 pads.py next to head.{json,npz} and skin.npz.
Requirements: numpy and scipy. Z-Anatomy derivatives, CC BY-SA 4.0, see CREDITS.md.
"""
import json
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
ROOT=Path(__file__).resolve().parent
meta=json.loads((ROOT/'head.json').read_text())
raw=np.load(ROOT/'head.npz')
skin=np.load(ROOT/'skin.npz')
step=.25
xaxis=np.arange(0.,68.01,step)
yaxis=np.arange(-65.,8.01,step)
X,Y=np.meshgrid(xaxis,yaxis,indexing='ij')
def surfaces(namelist,side=1,use_skin=False):
    data=skin if use_skin else raw
    low=np.full_like(X,np.inf)
    high=np.full_like(X,-np.inf)
    for name in namelist:
        v=data[name+'_v'].astype(float)*[side,1,1]
        f=data[name+'_f']
        triangles=v[f]
        mins=triangles.min(axis=1)
        maxs=triangles.max(axis=1)
        keep=(mins[:,0] <= xaxis[-1]) & (maxs[:,0] > 4) & (mins[:,1] <= yaxis[-1]) & (maxs[:,1] >= yaxis[0]) & (maxs[:,2] > -38)
        for (a,b,c),mn,mx in zip(triangles[keep],mins[keep],maxs[keep]):
            imin,jmin=np.maximum(0,np.ceil((mn[:2]-[xaxis[0],yaxis[0]])/step).astype(int))
            imax,jmax=np.floor((mx[:2]-[xaxis[0],yaxis[0]])/step).astype(int)+1
            if imin>=imax or jmin>=jmax: continue
            indices=np.s_[imin:imax,jmin:jmax]
            xx=X[indices]-a[0]; yy=Y[indices]-a[1]
            u=b-a; v=c-a; den=u[0]*v[1]-v[0]*u[1]
            if abs(den)<1e-10:continue
            bu=(xx*v[1]-yy*v[0])/den; bv=(yy*u[0]-xx*u[1])/den
            hit=(bu>=-1e-5)&(bv>=-1e-5)&(bu+bv<=1.00001)
            depth=a[2]+bu*u[2]+bv*v[2]
            np.minimum(low[indices],depth,out=low[indices],where=hit)
            np.maximum(high[indices],depth,out=high[indices],where=hit)
    low[~np.isfinite(low)]=np.nan
    high[~np.isfinite(high)]=np.nan
    return low,high
def layers(side):
    groups={k:[o['name'] for o in meta['objects'] if o['layer']==k] for k in ('bone','cartilage','skin','eye','orbit','muscle','fascia')}
    n='.l' if side>0 else '.r'
    oom=['Orbital part of orbicularis oculi'+n, 'Palpebral part of orbicularis oculi'+n]
    elev=['Levator anguli oris'+n,'Levator labii superioris'+n,'Levator nasolabialis'+n,'Zygomaticus minor muscle'+n,'Zygomaticus major muscle'+n]
    return dict(skin=surfaces(groups['skin'],side,True)[1],bone=surfaces(groups['bone']+groups['cartilage']+groups['eye']+groups['orbit'],side)[1],muscle=surfaces(groups['muscle']+groups['fascia'],side)[1],oom0=surfaces(oom,side)[0],oom1=surfaces(oom,side)[1],elev0=surfaces(elev,side)[0],elev1=surfaces(elev,side)[1])
def fill(arr,default):
    return np.where(np.isfinite(arr),arr,default)
def blur(arr,sigma):
    return nd.gaussian_filter(arr,sigma/step,mode='nearest')
def field(arr,x,y):
    return nd.map_coordinates(arr,[(x-xaxis[0])/step,(y-yaxis[0])/step],order=1,mode='nearest')
def window(d,kind):
    # Project onto atlas triangles, suppress rear skull intersections and
    # floor discontinuities through the open orbit and maxillary cavities.
    bone=fill(d['bone'],-45.)
    surface=fill(d['skin'],-45.)
    upper_m=fill(d['oom0'],45.)
    upper_l=fill(d['elev0'],45.)
    if kind=='soof':
        front=np.minimum.reduce([upper_m,upper_l,surface-1.6])
        back=np.maximum(bone,front-4.3)
        present=np.isfinite(d['oom0'])
    elif kind=='deep':
        # Continue the narrow levator sheet laterally only over the maxilla.
        front=np.minimum.reduce([upper_m,upper_l,surface-10.95,14.1-.44*(X-18.)])
        back=np.maximum(bone,front-6.5)
        present=np.isfinite(d['bone'])
    else:
        front=surface-1.0
        floor=5.1 if kind=='iof' else 9.3
        back=np.maximum.reduce([bone,fill(d['muscle'],-45.),front-floor])
        present=np.isfinite(d['skin'])
    # Erode available Z interval slightly against tessellation differences.
    lo=nd.maximum_filter(back,size=3)+.12
    hi=nd.minimum_filter(front,size=3)-.12
    return lo,hi,present
# Dimensions in mm are artistic control cages, not sampled clinical data.
# x, y, radii, oblique tangent, arc. An arc is the upward displacement
# in y for x at either end of the footprint.
specs=[
 ('Medial SOOF', 'soof', 26.,-16.6, 6.55,3.55,-.16,1.05),
 ('Lateral SOOF','soof',39.,-13.55,6.6,4.0,.48,1.0),
 ('Deep medial cheek fat','deep',28.5,-32.,8.7,10.8,-.25,-.2),
 ('Superficial infraorbital fat','iof',33.,-13.8,18.,4.7,.04,2.4),
 ('Superficial medial cheek fat','smc',34.,-31.5,16.3,12.4,.32,.6),
]
def loft(spec,d,side):
    name,kind,xc,yc,rx,ry,slope,bend=spec
    lo,hi,present=window(d,kind)
    # Restrict to continuous material around this landmark, without
    # bridging gaps in the anatomy. The result remains star-shaped in xy.
    sectors=56
    latitudes=18
    phi=np.arange(sectors)*2*np.pi/sectors
    def xy(r):
        x=xc+rx*r*np.cos(phi)
        y=yc+ry*r*np.sin(phi)+slope*(x-xc)+bend*((x-xc)/rx)**2
        return x,y
    good=(hi-lo>.25)&present
    r=np.linspace(0,1.01,128)[:,None]
    x,y=xy(r)
    ok=field(good.astype(float),x,y)>.99
    ok[-1]=False
    limit=np.maximum(0,(np.argmax(~ok,axis=0)-2)*r[1,0])
    if limit.min()<=.05:raise ValueError((name,side,'empty seed'))
    limit=np.minimum(limit,nd.gaussian_filter1d(limit,1.5,mode='wrap'))
    limit=np.minimum(limit,nd.gaussian_filter1d(limit,1.25,mode='wrap'))
    limit=nd.minimum_filter1d(limit,size=3,mode='wrap')*.98
    mid=blur((lo+hi)/2,.40)
    def positions(x,y,h):
        loz=field(lo,x,y);hiz=field(hi,x,y)
        assert np.all(hiz>loz)
        gap=hiz-loz
        zc=np.clip(field(mid,x,y),loz+.39*gap,hiz-.39*gap)
        z=zc+np.minimum(zc-loz,hiz-zc)*.925*h
        return np.stack((side*x,y,z),axis=-1)
    vertices=[positions(np.array([xc]),np.array([yc]),1.)]
    for j in range(1,latitudes):
        t=np.pi*j/latitudes
        vertices.append(positions(*xy(np.sin(t)*limit),np.cos(t)))
    vertices.append(positions(np.array([xc]),np.array([yc]),-1.))
    v=np.concatenate(vertices).astype(np.float32)
    faces=[]
    for i in range(sectors):
        a,b=i+1,1+(i+1)%sectors
        faces.append((0,a,b))
        for j in range(latitudes-2):
            c,e=a+sectors,b+sectors
            faces.extend(((a,c,b),(b,c,e)))
            a,b=c,e
        faces.append((len(v)-1,b,a))
    f=np.array(faces,np.int32)
    if side<0:f=f[:,::-1]
    return v,f.copy()
def save():
    npz={}
    output={k:meta[k] for k in ('copyright','source','sourceOriginXYZmm','left','right')}
    output.update(extraction='Illustrative original fat volumes fitted to Z-Anatomy, not atlas segmentations. Coordinates in mm as in head.json. See CREDITS.md.', objects=[])
    for side in [1,-1]:
        d=layers(side)
        for spec in specs:
            name=spec[0]+('.l' if side>0 else '.r')
            v,f=loft(spec,d,side)
            volume=np.sum(v[f[:,0]].astype(float)*np.cross(v[f[:,1]].astype(float),v[f[:,2]].astype(float)))/6
            assert volume>0 and np.isfinite(v).all()
            edges=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
            _,counts=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
            assert np.all(counts==2) and len(v)-len(counts)+len(f)==2
            checks=np.concatenate([v,v[f].mean(axis=1),v[edges].mean(axis=1)])
            x,y,z=checks.T;x=x*side
            margins=[field(fill(d['skin'],-50.),x,y)-z,z-field(fill(d['bone'],-45.),x,y)]
            if spec[1] in ('soof','deep'):
                margins.extend(field(fill(d[k],45.),x,y)-z for k in ('oom0','elev0'))
            else:margins.append(z-field(fill(d['muscle'],-45.),x,y))
            distances=[round(float(m.min()),3) for m in margins]
            print(name,'AABB',v.min(axis=0).round(1),v.max(axis=0).round(1),'volume',round(volume),'mm3, margins',distances)
            assert min(distances)>0
            npz[name+'_v']=v
            npz[name+'_f']=f
            output['objects'].append(dict(index=len(output['objects']),name=name,layer='fat',compartment=spec[1],vertices=len(v),triangles=len(f),min=v.min(axis=0).tolist(),max=v.max(axis=0).tolist(),volumeMm3=float(volume),modifiers=[]))
    np.savez(ROOT/'pads.npz',**npz)
    (ROOT/'pads.json').write_text(json.dumps(output,indent=2))
if __name__=='__main__':save()
