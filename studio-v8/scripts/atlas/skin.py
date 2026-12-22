import numpy as np, bpy, json
from pathlib import Path
from mathutils import Matrix
meta=json.load(open("head.json"))
axes=np.array([[1.,0.,0.],[0.,0.,1.],[0.,-1.,0.]])
center=np.array(meta['sourceOriginXYZmm'])
npz={}
for o in meta['objects']:
    if o['layer']!='skin':continue
    ob=bpy.data.objects[o['name']]
    M=np.array(ob.matrix_world)
    mesh=ob.data
    mesh.calc_loop_triangles()
    v=np.empty(len(mesh.vertices)*3,np.float32)
    tri=np.empty(len(mesh.loop_triangles)*3,np.int32)
    mesh.vertices.foreach_get("co",v)
    mesh.loop_triangles.foreach_get("vertices",tri)
    xyz=((v.reshape(-1,3) @ M[:3,:3].T + M[:3,3])*1000-center)@axes.T
    keep,indices=np.unique(tri,return_inverse=True)
    t=indices.reshape(-1,3)
    if np.linalg.det(M[:3,:3])<0:t=t[:,::-1]
    npz[o['name']+'_v']=xyz[keep].astype(np.float32)
    npz[o['name']+'_f']=t.astype(np.int32)
np.savez("skin.npz",**npz)
