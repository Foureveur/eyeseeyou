"""Run from Blender 5, --background --disable-autoexec Startup.blend -P extract.py."""
import bpy,numpy as np,struct,json,collections
from pathlib import Path
src='https://github.com/Z-Anatomy/Models-of-human-anatomy'
attrib='Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0 | BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan'
def layer(obj):
    if obj.type != 'MESH':return
    n=obj.name
    cats=set(c.name for c in obj.users_collection)
    if n=='Mandible':return 'bone'
    if 'Teeth' in cats and 'Head' in cats:return 'teeth'
    if 'Cranium' in cats and 'Auditory ossicles' not in cats and 'Axial skeleton' in cats and not n.startswith('Sinus of'):
        return 'cartilage' if 'Cartilages' in cats else 'bone'
    if ('9: Regions of human body' in cats and 'Head' in cats and n.endswith(('.l','.r')) and not n.startswith(('Hairs','Eyelashes'))):return 'skin'
    if '4: Muscular system' in cats and 'Head' in cats and n.endswith(('.l','.r')) and not n.startswith(('Genioglossus','Hyoglossus')):
        if 'Oculomotor nerve (III)' in cats or 'tarsus' in n or 'rectus muscle' in n or 'oblique muscle' in n or 'tendinous ring' in n:return 'orbit'
        if 'fascia' in n or 'aponeurosis' in n:return 'fascia'
        return 'muscle'
    if n.startswith(('Cornea.', 'Sclera.', 'Iris.', 'Lens.')) and n.endswith(('.l','.r')):return 'eye'
deps=bpy.context.evaluated_depsgraph_get()
axes=np.array([[1.,0.,0.],[0.,0.,1.],[0.,-1.,0.]])
def read(obj):
    ep=obj.evaluated_get(deps)
    mesh=ep.to_mesh()
    mesh.calc_loop_triangles()
    v=np.empty(len(mesh.vertices)*3,np.float32)
    tri=np.empty(len(mesh.loop_triangles)*3,np.int32)
    mesh.vertices.foreach_get("co",v)
    mesh.loop_triangles.foreach_get("vertices",tri)
    M=np.array(ep.matrix_world)
    xyz=(v.reshape(-1,3) @ M[:3,:3].T + M[:3,3]) @ axes.T*1000
    tri=tri.reshape(-1,3)
    if np.linalg.det(M[:3,:3])<0:tri=tri[:,::-1]
    ep.to_mesh_clear()
    return xyz,tri
def sclera(n):
    v,_=read(bpy.data.objects['Sclera.'+n])
    origin=v.mean(axis=0)
    d=v-origin
    c=np.linalg.lstsq(np.c_[2*d,np.ones(len(d))],np.sum(d*d,axis=1),rcond=None)[0][:3]+origin
    return c
left,right=sclera('l'),sclera('r')
center=(left+right)*.5
meta={'source':src,'copyright':attrib,'extraction':'Selected meshes, evaluated modifiers and tessellation. Coordinates in mm, right handed X = viewer right, Y = up, Z = towards viewer. Recentered at midpoint between least-squares fitted sclera centers. Names with .l are anatomical left (screen right).', 'sourceOriginXYZmm':(center@axes).tolist(), 'left':(left-center).tolist(), 'right':(right-center).tolist(), 'objects':[]}
glb={'asset':{'version':'2.0','generator':'EyeSeeYou extraction','copyright':attrib,'extras':{'url':src,'units':'mm'}},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'buffers':[]}
buf=bytearray()
def accessor(arr):
    isidx=arr.dtype==np.uint32
    k=len(glb['accessors'])
    glb['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=arr.nbytes,target=34963 if isidx else 34962))
    ac=dict(bufferView=k,componentType=5125 if isidx else 5126,count=arr.size if isidx else len(arr),type='SCALAR' if isidx else 'VEC3')
    if not isidx:ac.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
    glb['accessors'].append(ac)
    buf.extend(arr.tobytes())
    return k
npz={}
for obj in bpy.data.objects:
    l=layer(obj)
    if not l:continue
    v,t=read(obj)
    if not len(t):continue
    v=(v-center).astype(np.float32)
    a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]
    n=np.cross(b-a,c-a)
    normals=np.zeros_like(v)
    for i in range(3):np.add.at(normals,t[:,i],n)
    mag=np.linalg.norm(normals,axis=1)
    normals/=np.maximum(mag,1e-12)[:,None]
    normals[mag<1e-12]=[0.,0.,1.]
    idx=len(glb['nodes'])
    name=obj.name
    npz[name+"_v"]=v
    npz[name+"_f"]=t.astype(np.int32)
    glb['nodes'].append(dict(name=name,mesh=idx,extras={'layer':l,'sourceName':name}))
    glb['scenes'][0]['nodes'].append(idx)
    glb['meshes'].append(dict(name=name,primitives=[dict(attributes={'POSITION':accessor(v),'NORMAL':accessor(normals)},indices=accessor(t.astype(np.uint32)))]))
    meta['objects'].append(dict(index=idx,name=name,layer=l,vertices=len(v),triangles=len(t),min=v.min(axis=0).tolist(),max=v.max(axis=0).tolist(),modifiers=[m.name for m in obj.modifiers if m.show_viewport]))
glb['buffers'].append({'byteLength':len(buf)})
js=json.dumps(glb,separators=(',',':')).encode('utf-8')
js+=b' '*(-len(js)%4)
with open('head.glb','wb') as f:
    f.write(struct.pack('<4sIII4s',b'glTF',2,len(js)+len(buf)+28,len(js),b'JSON'))
    f.write(js)
    f.write(struct.pack('<I4s',len(buf),b'BIN\x00'))
    f.write(buf)
Path('head.json').write_text(json.dumps(meta,indent=2))
print('centers',meta['left'],meta['right'],'objects',collections.Counter(o['layer'] for o in meta['objects']))
np.savez('head.npz',**npz)
