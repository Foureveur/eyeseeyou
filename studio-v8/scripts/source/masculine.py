"""Reproject the MPFB HM08 masculine adult target onto the V6 cage.
Run from the V6 root with 'python3 scripts/source/masculine.py /path/to/mpfb2'.
The input must be the same revision as used to prepare female.npz.
"""
from pathlib import Path
import os, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates

here = Path(__file__).resolve().parent
os.chdir(sys.argv[1])
import source as mh

weights = [.65, .25, .10]
female = np.load(here / 'female.npz')
p = female['positions']
ids = female['source0']
assert np.allclose(mh.v[ids][p[:, 1] > -125], p[p[:, 1] > -125])
male = sum(w * mh.target('macrodetails/' + name + '-male-young')
           for w, name in zip(weights, mh.origins))
delta = male - mh.mix(weights)
def eye(side):
    idx = np.unique(np.array(mh.groups[f'joint-{side}-eye'])[:, :, 0])
    return delta[idx].mean(axis=0)
d = delta[ids] - .5 * (eye('l') + eye('r'))

def ramp(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)

# Register to the existing orbital rig. Do not recalculate spacing or alter
# the closure rings. Retain the anatomical nasal and mandibular contours
# while reducing the difference in total height for the short neck crop.
x, y, z = p.T
u = np.abs(x)
orbit = ramp(1, 0.58, np.hypot((u-29)/26, y/21)) * ramp(-11, 0, z)
d[:, 0] *= .93
d[:, 1] *= .48
d[:, 2] *= .85 - .38 * ramp(0, -70, z)
d *= 1-orbit[:, None]
# Maintain a continuous neck width at the horizontal crop. The source
# transition to the shoulders extends beyond this study's last row.
collar = ramp(-53,-121,y)*ramp(6,-35,z)
d[:,0] += collar*(.135*x-d[:,0])
d[:,1] *= ramp(-125,-94,y)
d[:,2] += collar*(.115*(z+32)-d[:,2])
d[np.r_[female['left'].ravel(), female['right'].ravel()]] = 0

# Extend displacements through the atlas. Local weighted nearest-neighbour
# regression fits a coarse 3D grid and limits the influence of fine folds.
# Use regular samples of the cage surface, avoiding bias from small quads.
q = female['quads']
tri = p[q]
area = .5 * np.linalg.norm(np.cross(tri[:,2]-tri[:,0],tri[:,3]-tri[:,1]),axis=1)
support = np.bincount(q.ravel(), weights=np.repeat(area/4,4))
step = 12
grid = np.mgrid[-96:97:step,-132:109:step,-168:49:step].reshape(3,-1).T
dist, idx = cKDTree(p).query(grid, k=256)
w = np.exp(-(dist**2-dist[:,:1]**2)/(2*9**2)) * support[idx]
w /= w.sum(axis=1,keepdims=True)
field = np.einsum('ij,ijk->ik',w,d[idx]).reshape(17,21,19,3)
flip = np.array([-1,1,1])
field = (field+field[::-1]*flip)*.5
field = field[8:].copy()
x,y,z = np.mgrid[0:97:step,-132:109:step,-168:49:step]
field *= (1-ramp(1, .6, np.hypot((x-29)/28,y/24))*ramp(-24,0,z))[...,None]
field[:,:,:,1] *= ramp(-132,-102,y)

# Keep near-contact regions close to the same field as the deep structures.
# At other locations retain the individual HM08 features of the skin cage.
coords = (np.array([np.abs(p[:,0]),p[:,1]+132,p[:,2]+168])) / step
smooth = np.column_stack([map_coordinates(field[...,k],coords,order=1,mode='nearest') for k in range(3)])
smooth[:,0] *= np.sign(p[:,0])
x,y,z = p.T
central = ramp(24,7,u)*ramp(0,20,z)*ramp(-53,-38,y)*ramp(6,-6,y)
mouth = ramp(38,23,u)*ramp(-7,16,z)*ramp(-81,-72,y)*ramp(-34,-50,y)
# Blend the temple into the lateral orbital wall before the helix.
temple = ramp(36,55,u)*ramp(-16,5,y)*ramp(-64,-30,z)
weight = (1-.9*central)*(1-.68*mouth)*(1-.8*temple)*(1-.4*collar)
adjusted = smooth+(d-smooth)*weight[:,None]
adjusted[female['neck'],1]=0
adjusted[np.r_[female['left'].ravel(),female['right'].ravel()]]=0

out = here.parents[1] / 'src/masculine-data.js'
with out.open('w') as stream:
    print('// HM08 adult morph, MPFB2 CC0 1.0, processed by scripts/source/masculine.py.',file=stream)
    print('// Units of 0.01 mm, xyz triples. Lattice origin [0,-132,-168], step 12 mm.',file=stream)
    for name, array in [('surface', adjusted), ('grid', field)]:
        print(f'export const {name}=new Int16Array([',file=stream)
        flat=np.rint(array.ravel()*100).astype(int)
        for k in range(0,len(flat),24):
            print(','.join(str(t) for t in flat[k:k+24])+',',file=stream)
        print('])',file=stream)
print('Delta bounds',adjusted.min(0).round(2),adjusted.max(0).round(2))
print('Nose shift',adjusted[297].round(2),'chin',adjusted[1594].round(2))
