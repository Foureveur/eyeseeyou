"""Static intersections of final posed anatomy vs skin. python3 check_final.py [final.npz].
Exact triangle tests for pairs passing bounding boxes. Vertex offsets are diagnostic estimates
using the skin's nearest vertex and smooth normal, not exact penetration distances.
"""
import json,numpy as np,sys
from pathlib import Path
from scipy.spatial import cKDTree
from check_pads import test
ROOT=Path(__file__).resolve().parent
def collision_pairs(A,B):
 # Index the skin triangles in bins of radii, to avoid blowing up on outliers.
 amin,amax=A.min(1),A.max(1); ac=(amin+amax)*.5
 bmin,bmax=B.min(1),B.max(1); bc=(bmin+bmax)*.5
 ar=(amax-ac).max(1); br=(bmax-bc).max(1)
 out=[]; bins=np.ceil(np.log2(np.maximum(ar,.25)))
 for g in np.unique(bins):
    inds=np.where(bins==g)[0]; tree=cKDTree(ac[inds])
    ignore=np.any((bmin>amax[inds].max(0))|(bmax<amin[inds].min(0)),axis=1)
    viable=np.where(~ignore)[0]
    for j in range(0,len(viable),8000):
        batch=viable[j:j+8000]
        neighbors=tree.query_ball_point(bc[batch],br[batch]+ar[inds].max()+1e-8,p=np.inf,workers=4)
        counts=np.array(list(map(len,neighbors)))
        if counts.sum()==0:continue
        aa=inds[np.concatenate(neighbors[counts>0]).astype(int)]
        bb=np.repeat(batch,counts)
        broad=np.all((bmin[bb]<=amax[aa]) & (amin[aa]<=bmax[bb]),axis=1)
        aa,bb=aa[broad],bb[broad]
        for i in range(0,len(aa),12000):
            a,b=aa[i:i+12000],bb[i:i+12000]
            hit=test(A[a],B[b])
            if hit.any():out.append(np.column_stack((a[hit],b[hit])))
 return np.concatenate(out) if out else np.empty((0,2),int)
def normals(v,f):
 t=v[f]
 n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
 norm=np.zeros_like(v)
 for i in range(3):np.add.at(norm,f[:,i],n)
 norm/=np.maximum(np.linalg.norm(norm,axis=1),1e-10)[:,None]
 sign_volume=(t[:,0]*n).sum()/6
 if sign_volume<0:norm=-norm
 return norm
def run(path):
 data=np.load(path)
 skin=data['skin_v'].astype(float);sf=data['skin_f'].astype(int).reshape(-1,3)
 n=normals(skin,sf)
 print('skin',len(skin),len(sf),skin.min(0),skin.max(0),'normals on Z+',n[skin[:,2]>np.percentile(skin[:,2],95)].mean(0),flush=True)
 tree=cKDTree(skin)
 names=[k[:-2] for k in data if k.endswith('_v') and k!='skin_v']
 layers={o['name']:o['layer'] for f in ('head.json','pads.json') for o in json.loads((ROOT/f).read_text())['objects']}
 ts=[];ids=[];output={}
 for i,name in enumerate(names):
    v=data[name+'_v'].astype(float)
    f=data[name+'_f'].astype(int).reshape(-1,3)
    ts.append(v[f]);ids.append(np.full(len(f),i,dtype=int))
    p=v[np.unique(f)]
    dist,idx=tree.query(p)
    offs=np.einsum('ij,ij->i',p-skin[idx],n[idx])
    # Ignore depths far from the nearest patch, especially through holes.
    meaningful=(dist<20) & (offs>0.15) & (offs>dist*.35)
    k=np.argmax(np.where(meaningful,offs,-1))
    output[name]=dict(layer=layers.get(name,'unknown'),nOutside=int(meaningful.sum()),nVertices=len(p),depth=round(offs[k],3) if meaningful.any() else 0.,worst=p[k].round(2).tolist(),normal=n[idx[k]].round(3).tolist(),crossings=0)
 A=skin[sf];B=np.concatenate(ts);groups=np.concatenate(ids)
 print('Estimated positive projections (>0.15) near skin, pending SAT test',flush=True)
 for name,o in sorted(output.items(),key=lambda i:-i[1]['depth']):
    if o['nOutside'] and not name.endswith('.r'):print(name,o['nOutside'],o['depth'],o['worst'],o['normal'],flush=True)
 print('testing',len(B),'triangles',flush=True)
 pairs=collision_pairs(A,B)
 for i in np.unique(groups[pairs[:,1]]):
    touches=pairs[groups[pairs[:,1]]==i]
    locations=A[touches[:,0]].mean(1)
    output[names[i]].update(crossings=len(touches),skinFaces=len(np.unique(touches[:,0])),min=locations.min(0).round(2).tolist(),max=locations.max(0).round(2).tolist())
 print('intersections',len(pairs),len(np.unique(pairs[:,0])),'affected skin faces')
 for name,o in sorted(output.items(),key=lambda i:-i[1]['crossings']):
    if o['crossings']:print(name,o['crossings'],o['skinFaces'],o['min'],o['max'])
 (path.parent/(path.stem+'-check.json')).write_text(json.dumps(output,indent=2))
if __name__=='__main__':run(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'final.npz')
