from source import *
weights=[.65,.25,.10]
rings=[[6785,6784,6790,6793,6796,6799,6802,6805,6808,6811,11693,6814,6817,6820,6825,6828,6831,6834,11695,6837,6856,6853,6850,6847,6886,6844,6841,6838]]
def nextRing(first,ring):
    loop=[first]
    for a,b in zip(ring,ring[1:]+ring[:1]):
        face,=f[(f==a).any(axis=1)&(f==b).any(axis=1)&(f==loop[-1]).any(axis=1)]
        x,=set(face)-{a,b,loop[-1]}
        loop.append(int(x))
    assert loop[0]==loop[-1]
    return loop[:-1]
for i in [13352,7748,7774,7800]: rings.append(nextRing(i,rings[-1]))
for i in [11465,6787,6789]: rings.insert(0,nextRing(i,rings[0]))
mirror={int(a):int(b) for a,b,c in (l.split() for l in (root/'mesh_metadata'/'hm08.mirror').read_text().splitlines())}
sides={'left':rings,'right':[[mirror[i] for i in ring] for ring in rings]}
keep=v[f,1].min(axis=1)>-125
ids=np.unique(f[keep])
tids=np.unique(quads[keep,:,1])
toLocal=np.full(len(v),-1)
toLocal[ids]=np.arange(len(ids))
toLocalUV=np.full(len(uv),-1)
toLocalUV[tids]=np.arange(len(tids))
coords=v[ids]
faces=toLocal[f[keep]]
tex=toLocalUV[quads[keep,:,1]]
rift,=boundary(faces)
coords[rift,1]=-125
loops={k:toLocal[r].tolist() for k,r in sides.items()}
def obj(path,coords):
    with open(path,'w') as stream:
        print('# MakeHuman HM08 / MPFB2 CC0 1.0, processed head. mm. +Y up, +Z anterior.',file=stream)
        for x,y,z in coords: print(f'v {x:.6f} {y:.6f} {z:.6f}',file=stream)
        for x,y in uv[tids]: print(f'vt {x:.6f} {y:.6f}',file=stream)
        for ff,tt in zip(faces,tex):
            print('f',' '.join('%d/%d'%(a+1,b+1) for a,b in zip(ff,tt)),file=stream)
def dump(path,d): Path(path).write_text(json.dumps(d,separators=(',',':')))
def sparse(d):
    idx=np.flatnonzero((d!=0).any(axis=1))
    return [[int(i),*d[i].round(5).tolist()] for i in idx]
def morphs():
    out={}
    for folder in ['cheek','chin','ears','eyebrows','eyes','forehead','head','mouth','nose']:
        for path in sorted((targets/folder).glob('*.target.gz')):
            name=path.name.split('.')[0]
            out[name]=target(folder+'/'+name)[ids]
    for path in sorted((targets/'expression'/'units'/'caucasian').glob('*.target.gz')):
        name=path.name.split('.')[0]
        out['expression/'+name]=sum(weight*target('expression/units/'+origin+'/'+name) for weight,origin in zip(weights,origins))[ids]
    return out
if __name__=='__main__':
    obj('female.obj',coords)
    data={'source0':ids.tolist(),'neck':rift.tolist(),'loops':loops,'eyes':{s:centroid("joint-"+s[0]+"-eye").round(6).tolist() for s in sides},'positions':coords.round(6).tolist(),'quads':faces.tolist()}
    dump('female.json',data)
    print(coords.shape,faces.shape,loops['left'][3])
    mt=morphs()
    print(len(mt))
    dump('morphs.json',{k:sparse(d) for k,d in mt.items()})
    np.savez_compressed('female.npz',positions=coords,quads=faces,source0=ids,left=loops['left'],right=loops['right'],eyes=list(data['eyes'].values()),neck=rift,uv=uv[tids],quad_uv=tex)
    np.savez_compressed('morphs.npz',**{k:d.astype('f') for k,d in mt.items()})
