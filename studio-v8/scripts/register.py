"""Calage artistique des couches Z-Anatomy sur la cage HM08, en millimètres.
   Exécuter depuis la racine du dépôt. Les points sont des correspondances
   d'atelier, aucune mesure clinique de la même personne n'est disponible."""
from pathlib import Path
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
import json

root = Path(__file__).parent
atlas=root/'atlas'
d=np.load(root/'source/female.npz')
targets=np.load(root/'source/morphs.npz')
p=d['positions'].copy()
h=np.load(atlas/'head.npz')
objects=json.loads((atlas/'head.json').read_text())['objects']
# Atlas and target use the midpoint between the eyes as their origin.
# Paired landmarks are reflected across the median plane.
pairs=[
 # eyeball, anterior, temporal, roof, floor, medial wall
 ((30.54,0,0),(28.52,.07,.03)), ((30.54,0,14.2),(28.52,-.65,14.6)),
 ((45,0,1),(44,0,0)), ((30,15,2),(28.5,15,1)), ((30,-15,2),(28.5,-15,1)),
 ((16,0,1),(13.5,0,1)), ((0,0,0),(0,0,0)),
 # glabella, forehead, temples, tragus, vertex and occiput
 ((0,27,30),(0,21,27)), ((15,28,30.5),(14,20,26.5)), ((35,27,23),(33,19,21)),
 ((0,60,24),(0,54,18)), ((0,114,-40),(0,99,-43)), ((0,118,-75),(0,104,-69)),
 ((76,50,-60),(64,44,-59)), ((82,15,-75),(67,10,-70)),
 ((72,-12,-65),(65,-16,-67)), ((0,24,-171),(0,25,-155)),
 ((60,20,-133),(52,25,-130)), ((0,-28,-150),(0,-31,-136)),
 # nose and midface
 ((0,10,26),(0,6,25)), ((2,-9,36),(2,-9,29)), ((0,-32.5,52.8),(0,-29.3,43.55)),
 ((15,-35,36),(14,-34,32)), ((0,-43,35),(0,-42,33)),
 ((23,-22,23),(22,-22,16)), ((47,-15,12),(44,-17,9)), ((69,-20,-27),(62,-26,-29)),
 # oral commissure, lips, mental eminence and gonial angle
 ((28,-60,19),(23,-62,19)), ((0,-56,37),(0,-54,34)),
 ((0,-68,34),(0,-68,29)), ((0,-90,25),(0,-88,22)), ((0,-103,15),(0,-99,13)),
 ((48,-76,-42),(45,-75,-47)), ((64,-57,-22),(54,-55,-24)),
 ((34,-42,15),(34,-45,11)), ((0,-71,-70),(0,-72,-66))]
anchors=np.array(pairs+[(np.multiply(a,[-1,1,1]),np.multiply(b,[-1,1,1])) for a,b in pairs if a[0]])
warp=RBFInterpolator(anchors[:,0],anchors[:,1],kernel='thin_plate_spline',smoothing=20)
def mapped(x,name):
    a=warp(x)
    # Protect the diploë under the parietal vault and the occiput. Use the
    # same field on adjacent bones and soft tissues to preserve attachments.
    u,y,z=volume(a).T.copy()
    occ=ramp(45,99,-z)*ramp(-38,20,y)
    center=np.array([0,5,-58])
    a-=.109*occ[:,None]*(a-center)
    # Anterior and inferior relief of the wings and lateral cartilages.
    tip=ramp(12,30,z)*ramp(22,10,u)*ramp(-55,-39,y)*ramp(-14,-33,y)
    a[:,1]+=tip*3.65
    a[:,2]-=2.35*ramp(7,22,z)*ramp(22,10,u)*ramp(18,0,y)*ramp(-53,-35,y)
    a[:,2]-=1.5*ramp(3,19,z)*ramp(10,36,y)
    # Leave space for the ocular pocket beneath the lateral orbital rim.
    u,y,z=volume(a).T.copy()
    a[:,1]-=ramp(-24,-11,y)*ramp(1,-9,y)*ramp(24,33,u)*ramp(56,45,u)*ramp(-20,-6,z)*ramp(12,4,z)*3.2
    if name.startswith('Superficial infraorbital'):
        a[:,1]-=ramp(-20,-11,y)*1.9*ramp(3,10,z)
        a[:,1]-=np.maximum(a[:,1]+18.,0.)*.47*ramp(18,23,u)
    elif name.startswith('Superficial medial cheek'):
        a[:,0]+=np.sign(a[:,0])*ramp(26,18,u)*ramp(-33,-39,y)*1.6
    # Keep the upper dental arch behind the mucosal margin. Leave the
    # condyles and the nasal walls unaffected by this short-range field.
    if name.startswith('Upper ') or name.startswith('Maxilla'):
        a[:,2]-=2.6*ramp(-35,-55,y)*ramp(-80,-65,y)*ramp(5,16,z)
    if name.startswith('Orbicularis oris'):
        a[:,2]-=3.65*ramp(9,17,u)*ramp(12,2,abs(y+61))*ramp(0,12,z)
    return a
def ramp(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def field(v,pt,r):
    return np.exp(-.5*np.square((v-pt)/r).sum(axis=1))
def volume(v):
    x,y,z=v.T
    return np.column_stack((abs(x),y,z))

def register():
    groups=[]
    internal={}
    def add(src,o):
        k,l=o['name'],o['layer']
        if l in ('eye','skin'):return
        v=mapped(src[k+'_v'],k)
        f=src[k+'_f']
        internal[k]=v
        groups.append((k,l,v,f))
    for o in objects: add(h,o)
    if (atlas/'pads.npz').exists():
        fat=np.load(atlas/'pads.npz')
        for o in json.loads((atlas/'pads.json').read_text())['objects']: add(fat,o)
    # Spatial weights measured on the registered atlas. Nearest fibre samples
    # blend over the dermal support, never along arbitrary lines of vertices.
    def near(which,radius):
        pts=np.vstack([v for k,v in internal.items() if k.startswith(which)])
        dist,_=cKDTree(pts).query(p,k=8)
        return np.exp(-.5*np.square(dist.mean(1)/radius))
    influence={
      'corr': near('Corrugator supercilii',9),
      'pro': near('Procerus muscle',8),
      'orb': near('Orbital part of orbicularis oculi',10),
      'zygo': near('Zygomaticus major',16),
      'frontal': near('Frontalis muscle',10),
    }
    fatpts=[v for k,l,v,f in groups if l=='fat']
    if fatpts:
        dist,_=cKDTree(np.vstack(fatpts)).query(p,k=6)
        influence['fat']=np.exp(-.5*(dist.mean(1)/10)**2)
    else: influence['fat']=field(volume(p),[32,-25,15],[17,14,12])
    landmarks={}
    for name in ['Zygomatic bone.l','Nasal bone.l','Frontal bone','Mandible','Major alar cartilage.l','Zygomaticus major muscle.l','Corrugator supercilii.l']:
        v=internal[name]
        landmarks[name]=np.stack((v.mean(0),v[v[:,1].argmin()],v[v[:,1].argmax()],v[v[:,2].argmax()])).round(3).tolist()
    meta=[]
    with open('assets/atlas.bin','wb') as out:
        for k,l,v,f in groups:
            assert len(v)<65536 and np.max(np.abs(v))<255
            meta.append([k,l,len(v),len(f)])
            out.write(np.rint(v*128).astype('<i2').tobytes())
            out.write(f.astype('<u2').tobytes())
    return meta,landmarks,influence

def openings():
    # HM08 closes its lips and orbital sockets with blind inner bags. Real
    # eyes and dental arches occupy these spaces. Keep the bags as neighbours
    # for the subdivision stencil only, up to three explicit closed seams.
    q=d['quads']
    left=[520,521,522,514,515,1743,516,421,525,524,528,1359,526,527,1338,529,530,446,519,518,517,523]
    _,mirror=cKDTree(p).query(p[left[-2:0:-1]]*[-1,1,1])
    lips=left+mirror.tolist()
    byEdge={}
    for i,face in enumerate(q):
        for a,b in zip(face,np.roll(face,1)):
            byEdge.setdefault(tuple(sorted([a,b])),[]).append(i)
    for line in (lips,d['right'][6],d['left'][6]):
        for a,b in zip(line,np.roll(line,1)):
            assert len(byEdge.pop(tuple(sorted([a,b]))))==2
    adj=[[] for _ in q]
    for faces in byEdge.values():
        if len(faces)==2:
            i,j=faces
            adj[i].append(j)
            adj[j].append(i)
    todo=list(np.nonzero((q==297).any(axis=1))[0])
    outer=set()
    while todo:
        i=todo.pop()
        if i not in outer:
            outer.add(i)
            todo.extend(adj[i])
    removed=sorted(set(range(len(q)))-outer)
    assert 20<len(removed)<len(q)/2
    print('Removed',len(removed),'internal faces. Lip loop',lips)
    return removed,lips

def save():
    meta,landmarks,inf=register()
    def series(v):return v.round(4).ravel().tolist()
    def delta(a):return targets['expression/'+a].astype(float)
    def both(key):return delta(key+'-left-down')+delta(key+'-right-down')
    def pair(k):return targets['l-eye-'+k]+targets['r-eye-'+k]
    vectors={
        'closureL': delta('eye-left-closure'), 'closureR':delta('eye-right-closure'),
        'wide':pair('scale-incr'),
        'open':pair('height1-incr')*.32+pair('height2-incr')*.78+pair('height3-incr')*.42,
        'brow':both('eyebrows'), 'raise':delta('eyebrows-left-up')+delta('eyebrows-right-up'),
        'smile':delta('mouth-corner-puller'), 'lips':delta('mouth-open'),
        'squint':delta('eye-left-slit')+delta('eye-right-slit'),
        'press':delta('mouth-compression'),
    }
    # End ranges validated against original vertex order. Quantisation in 10 μm.
    def pack(a):
        i=np.flatnonzero(abs(a).max(1)>.004)
        return np.column_stack((i,np.rint(a[i]*100))).astype(int).ravel().tolist()
    data={name:d[name].tolist() for name in ['left','right','eyes','neck']}
    data['inner'],data['mouth']=openings()
    data.update(positions=series(p),quads=d['quads'].ravel().tolist(),groups=meta,landmarks=landmarks,
        sources={k:pack(v) for k,v in vectors.items()},weights={k:np.rint(a*255).astype(int).tolist() for k,a in inf.items()})
    Path('assets/head.json').write_text(json.dumps(data,separators=(',',':')))
    print(len(meta),'structures,',sum(i[2] for i in meta),'internal vertices,',len(p),'controls')
    print('landmarks',json.dumps(landmarks))
if __name__=='__main__':save()
