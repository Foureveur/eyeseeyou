"""Check intersections in the rest pose between fitted pads and source triangles.
Usage: python3 check_pads.py, after pads.py. No external files or package beyond NumPy and SciPy.
"""
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
import json
ROOT=Path(__file__).resolve().parent
def geometry(data,names):
    geo=[];ids=[]
    for n in names:
        tri=data[n+'_v'][data[n+'_f']].astype(float)
        geo.append(tri)
        ids+=[n]*len(tri)
    return np.concatenate(geo),np.asarray(ids)
def edges(a):
    return np.roll(a,-1,axis=1)-a
def test(A,B):
    # Separating-axis test including in-plane axes for potential coplanar faces.
    aa=edges(A);bb=edges(B)
    na=np.cross(aa[:,0],aa[:,1])[:,None]
    nb=np.cross(bb[:,0],bb[:,1])[:,None]
    ax=np.concatenate([na,nb,np.cross(aa[:,:,None],bb[:,None,:]).reshape(len(A),9,3),np.cross(na,aa),np.cross(nb,bb)],axis=1)
    p=np.matmul(ax,A.transpose(0,2,1))
    q=np.matmul(ax,B.transpose(0,2,1))
    return np.all((p.min(axis=2)<=q.max(axis=2)+1e-8)&(q.min(axis=2)<=p.max(axis=2)+1e-8),axis=1)
def collisions(ta,ia,tb,ib):
    amin,amax=ta.min(1),ta.max(1)
    valid=np.all((tb.max(1)>=amin.min(0))&(tb.min(1)<=amax.max(0)),axis=1)
    tb,ib=tb[valid],ib[valid]
    bmin,bmax=tb.min(1),tb.max(1)
    ac,bc=(amin+amax)*.5,(bmin+bmax)*.5
    radii=(bmax-bc).max(1)+(amax-ac).max()
    inds=cKDTree(ac).query_ball_point(bc,radii,p=np.inf)
    aa=np.concatenate(inds).astype(int);bb=np.repeat(np.arange(len(tb)),list(map(len,inds)))
    broad=np.all((bmin[bb]<=amax[aa]) & (amin[aa]<=bmax[bb]),axis=1) & (ia[aa]!=ib[bb])
    aa,bb=aa[broad],bb[broad]
    hits={}
    for i in range(0,len(aa),12000):
        a,b=aa[i:i+12000],bb[i:i+12000]
        hit=test(ta[a],tb[b])
        for pair in zip(ia[a[hit]].tolist(),ib[b[hit]].tolist()):hits[pair]=hits.get(pair,0)+1
    print(len(aa),'candidate triangle pairs;',hits)
    return len(hits)
if __name__=='__main__':
    source=np.load(ROOT/'head.npz')
    skin=np.load(ROOT/'skin.npz')
    pads=np.load(ROOT/'pads.npz')
    mats=geometry(source,[obj['name'] for obj in json.loads((ROOT/'head.json').read_text())['objects'] if obj['layer']!='skin'])
    derm=geometry(skin,[n[:-2] for n in skin if n.endswith('_v')])
    fats=geometry(pads,[n[:-2] for n in pads if n.endswith('_v')])
    total=sum(collisions(*fats,*other) for other in (derm,mats,fats))
    assert not total
