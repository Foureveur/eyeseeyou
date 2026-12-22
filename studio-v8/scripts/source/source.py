from pathlib import Path
import numpy as np, gzip, json, collections
root=Path("src/mpfb/data")
targets=root/'targets'
groups=collections.defaultdict(list)
coords=[]
uv=[]
for row in (root/'3dobjs'/'base.obj').read_text().splitlines():
    p=row.split()
    if not p: continue
    if p[0]=='v': coords.append(list(map(float,p[1:])))
    if p[0]=='vt': uv.append(list(map(float,p[1:])))
    if p[0]=='g': g=p[1]
    if p[0]=='f': groups[g].append([[int(i)-1 for i in v.split('/')[:2]] for v in p[1:]])
v0=np.array(coords)*100
uv=np.array(uv)
def target(name):
    t = np.zeros_like(v0)
    with gzip.open(targets/(name+'.target.gz'),'rt') as f:
        for l in f:
            if l.startswith('#') or not l.strip():continue
            i,x,y,z=l.split()
            t[int(i)]=list(map(float,[x,y,z]))
    return t*100
origins=['caucasian','asian','african']
def mix(weights):
    return sum(weight*target('macrodetails/'+origin+'-female-young') for weight,origin in zip(weights,origins))
v= v0+mix([.65,.25,.10])
quads=np.asarray(groups['body'])
f=quads[:,:,0]
def points(name):
    idx=np.unique(np.array(groups[name])[:,:,0])
    return v[idx]
def centroid(name):
    return points(name).mean(axis=0)
center=0.5*(centroid('joint-l-eye')+centroid('joint-r-eye'))
v -= center
if __name__=='__main__':
    print("bounds",v0.min(axis=0),v0.max(axis=0),v.min(axis=0),v.max(axis=0))
    print("centre",center, "faces",f.shape)
    for name in ['joint-l-eye','joint-r-eye','joint-neck','joint-jaw','helper-l-eye','helper-l-eyelashes-1','joint-mouth']:
        print(name,centroid(name),np.ptp(points(name),axis=0))
    for y in range(-160,-50,10):
        idx=np.unique(f[np.min(v[f,1],axis=1)>=y]); print(y,len(idx),v[idx].min(axis=0),v[idx].max(axis=0))
def boundary(f):
    links=collections.Counter(tuple(sorted((a,b))) for face in f for a,b in zip(face,np.roll(face,-1)))
    ls=collections.defaultdict(list)
    for (a,b),c in links.items():
        if c==1:
            ls[a].append(b)
            ls[b].append(a)
    out=[]
    while len(ls):
        a=min(ls); ring=[]
        while a in ls:
            ring.append(a)
            nexts=ls.pop(a)
            a=next((x for x in nexts if x in ls),None)
        out.append(np.asarray(ring))
    return out
if __name__=="__main__":
    for ring in boundary(f[v[f,1].min(axis=1)>-125]):
        print(len(ring),v[ring].min(axis=0),v[ring].max(axis=0))
        print(' '.join(str(i)+'('+','.join(str(round(x,1)) for x in v[i])+')' for i in ring[:5]))
