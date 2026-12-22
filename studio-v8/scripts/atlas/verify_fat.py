"""Static triangle intersections of all fitted pads against the fitted head. Uses NumPy and SciPy."""
from pathlib import Path
import numpy as np
import json,sys
from check_pads import geometry,collisions
from check_final import collision_pairs
ROOT=Path(__file__).resolve().parent
def verify(path):
    source=np.load(path)
    obj=[k[:-2] for k in source if k.endswith('_v') and k!='skin_v']
    fat=[k['name'] for k in json.loads((ROOT/'pads.json').read_text())['objects']]
    mats=geometry(source,[n for n in obj if n not in fat])
    fats=geometry(source,fat)
    f=collision_pairs(source['skin_v'][source['skin_f']].astype(float),fats[0])
    names,counts=np.unique(fats[1][f[:,1]],return_counts=True)
    print('Skin',len(f),'crossing triangle pairs',dict(zip(names.tolist(),counts.tolist())))
    errors=len(f)+collisions(*fats,*mats)+collisions(*fats,*fats)
    if errors:raise SystemExit('Residual fat intersections found')
if __name__=='__main__':verify(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'final.npz')
