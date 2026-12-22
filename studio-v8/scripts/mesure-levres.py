"""Nonadjacent lip triangles. Run python3 scripts/mesure-levres.py in the V6 repo.

--full also samples 101 phases per profile and the ends of nine controls.
--write runs the full check and refreshes docs/levres-05.json.
Add --baseline /path/to/old/repo to
resample an explicitly supplied study 04 source tree. Otherwise the committed
reference measurements are retained. The test only needs Node, NumPy and SciPy.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent / 'atlas'))
from check_pads import test as separating_axes

REPORT = Path('docs/levres-05.json')
LOW = np.array([-35., -87., 4.])
HIGH = np.array([35., -41., 45.])
TOLERANCE = 1e-7
SAMPLE = r"""
import {readFileSync} from 'node:fs'
import {createRig} from './src/rig.js'
import {profiles} from './src/panel.js'
import {frankSmile,broadSmile,sampleSmile} from './src/smile-cycle.js'
import {Presence} from './src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data), motor=new Presence()
const samples=[]
const suite=process.argv[1]
const limits={cornerRoll:[0,1.4],lipBalance:[-1,1],mouthWidth:[-1,1],
  mouthCorners:[-1,1],upperLip:[-1,1],lowerLip:[-1,1],mouthCurve:[-1,1],
  protrusion:[-1,1],smileBias:[-1,1]}
for(const name of ['Nova','Eliott']){
  const cfg=profiles[name], cycle={...cfg,...broadSmile}
  const targets={}
  if(suite==='cycle'){
    for(let i=0;i<=100;i++)targets['cycle-'+i/100]=sampleSmile(cycle,i/100)
  }else if(suite==='limits'){
    for(const [key,ends] of Object.entries(limits))for(const value of ends){
      targets['repos.'+key+'='+value]={[key]:value}
      targets['franc.'+key+'='+value]={...frankSmile,[key]:value}
    }
  }else{
    Object.assign(targets,{repos:{},doux:{smile:.54,cheek:.06,part:.06},franc:frankSmile,
      large:broadSmile,machoire:{jawOpen:.85}})
    for(const phase of [.12,.18,.23,.69,.75,.80])targets['cycle-'+phase]=sampleSmile(cycle,phase)
  }
  for(const [pose,values] of Object.entries(targets))samples.push([name,pose,values])
}
// Send subdivision topology only once. The position buffer is reused in
// the rig, so copy its bytes before evaluating the next expression.
const nv=rig.pose(profiles.Nova,motor.snapshot(profiles.Nova)).positions.length/3
async function write(data){
  if(!process.stdout.write(data))await new Promise(r=>process.stdout.once('drain',r))
}
await write(JSON.stringify([nv,data.tri.length/3,samples])+'\n')
await write(Buffer.from(data.tri.buffer))
for(const [name,pose,values] of samples){
  const cfg={...profiles[name],...values}
  const p=rig.pose(cfg,motor.snapshot(cfg)).positions
  await write(Buffer.from(new Uint8Array(p.buffer)))
}
"""


def meshes(root, suite):
    command = ['node', '--input-type=module', '-e', SAMPLE, suite]
    with subprocess.Popen(command, cwd=root, stdout=subprocess.PIPE) as process:
        stream = process.stdout
        nv, nf, samples = json.loads(stream.readline())
        faces = np.frombuffer(stream.read(12*nf), '<u4').reshape(nf, 3)
        for name, pose, _ in samples:
            p = np.frombuffer(stream.read(12*nv), '<f4').reshape(nv, 3)
            if not np.isfinite(p).all():
                raise ValueError(f'Coordonnées invalides pour {name} {pose}')
            yield name, pose, p.astype(float), faces
        if process.wait():
            raise RuntimeError('Export interrompu')


def contacts(tri, faces):
    low, high = tri.min(1), tri.max(1)
    keep = np.flatnonzero(((low <= HIGH) & (high >= LOW)).all(1))
    low, high = low[keep], high[keep]
    center = .5*(low + high)
    radius = (high - center).max(1)
    tree = cKDTree(center)
    # Query the larger box in each pair. A bin-specific search radius limits
    # false positives from the coarse triangles at the edge of the cheeks.
    bins = np.ceil(np.log2(np.maximum(radius, .25)))
    pairs = []
    for group in np.unique(bins):
        ids = np.flatnonzero(bins == group)
        near = tree.query_ball_point(center[ids], radius[ids]+radius[ids].max()+TOLERANCE,
                                     p=np.inf, workers=4)
        a = np.repeat(ids, list(map(len, near)))
        b = np.concatenate(near).astype(int)
        unique = (radius[b] < radius[a]) | ((radius[b] == radius[a]) & (b < a))
        overlap = ((low[b] <= high[a]) & (low[a] <= high[b])).all(1)
        a, b = keep[a[unique & overlap]], keep[b[unique & overlap]]
        # Exclude every triangle sharing any vertex, not only shared edges.
        separate = (faces[a, :, None] != faces[b, None, :]).all((1, 2))
        a, b = a[separate], b[separate]
        hits = separating_axes(tri[a], tri[b])
        pairs.append(np.column_stack((a[hits], b[hits])))
    return np.concatenate(pairs)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-15)


def normal(tri):
    return unit(np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]))


def clip(tri, d, axis):
    # Clip each triangle at the other triangle's plane. A plane cutting
    # strictly through a triangle gives exactly two unique endpoints.
    i, j = np.nonzero((d < 0) != (np.roll(d, -1, axis=1) < 0))
    k = (j+1) % 3
    t = d[i, j] / (d[i, j] - d[i, k])
    points = (tri[i, j]+t[:, None]*(tri[i, k]-tri[i, j])).reshape(-1, 2, 3)
    bounds = np.einsum('ijk,ik->ij', points, axis)
    return bounds.min(1), bounds.max(1), points[:, 0], bounds[:, 0]


def segments(tri, pairs):
    # Distinguish penetration from mere contact. Tangent and coplanar
    # candidates remain in the SAT tally but do not count as crossings.
    a, b = tri[pairs[:, 0]], tri[pairs[:, 1]]
    na, nb = normal(a), normal(b)
    da = np.einsum('ijk,ik->ij', a-b[:, :1], nb)
    db = np.einsum('ijk,ik->ij', b-a[:, :1], na)
    valid = ((da.min(1) < -TOLERANCE) & (da.max(1) > TOLERANCE)
             & (db.min(1) < -TOLERANCE) & (db.max(1) > TOLERANCE))
    axis = unit(np.cross(na[valid], nb[valid]))
    al, ah, origin, offset = clip(a[valid], da[valid], axis)
    bl, bh, _, _ = clip(b[valid], db[valid], axis)
    lo, hi = np.maximum(al, bl), np.minimum(ah, bh)
    ends = np.column_stack((lo, hi))
    points = origin[:, None, :] + (ends-offset[:, None])[:, :, None]*axis[:, None, :]
    return points[hi-lo > TOLERANCE]


def assess(root, suite='standard'):
    samples = []
    for name, pose, p, faces in meshes(root, suite):
        tri = p[faces]
        pairs = contacts(tri, faces)
        lines = segments(tri, pairs)
        row = dict(profile=name, pose=pose, satPairs=len(pairs), crossings=len(lines))
        if len(lines):
            row['minXYZ'] = lines.min((0, 1)).round(3).tolist()
            row['maxXYZ'] = lines.max((0, 1)).round(3).tolist()
        samples.append(row)
        if suite == 'standard' or len(pairs):
            print(name, pose, len(pairs), len(lines), flush=True)
    stats = dict(sampleCount=len(samples), satPairs=sum(s['satPairs'] for s in samples),
                 crossings=sum(s['crossings'] for s in samples))
    if suite == 'standard':
        return dict(**stats, samples=samples)
    print(suite, stats, flush=True)
    return dict(**stats, contacts=[s for s in samples if s['satPairs']])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', type=Path, help='Local study 04 checkout (46147cc)')
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--full', action='store_true')
    args = parser.parse_args()
    if args.baseline:
        original = assess(args.baseline.resolve())
    else:
        original = json.loads(REPORT.read_text())['study04']
    current = assess(Path.cwd())
    extra = {}
    if args.full or args.write:
        extra['largeSmile'] = dict(
            scope='Sourire large sur Nova et Eliott, phases 0 à 1 incluses par pas de 0,01.',
            **assess(Path.cwd(), 'cycle'))
        extra['individualLimits'] = dict(
            scope='Nova et Eliott au repos et au sourire franc. Chaque réglage est testé seul à ses deux extrêmes.',
            controls=['cornerRoll', 'lipBalance', 'mouthWidth', 'mouthCorners', 'upperLip',
                      'lowerLip', 'mouthCurve', 'protrusion', 'smileBias'],
            **assess(Path.cwd(), 'limits'))
    if args.write:
        report = {
            'scope': 'Peau de la bouche uniquement. Triangles sans sommet commun dont les boîtes touchent la région. Comparaison sur deux profils, cinq poses et six phases du sourire large. Les deux tests complémentaires sur la 05 recouvrent certaines de ces poses. Les instants intermédiaires ne sont pas contrôlés.',
            'satPairs': 'Contacts ou croisements candidats au test des axes séparateurs.',
            'crossings': 'Paires dont le segment d’intersection traverse les deux triangles. Un simple contact tangent ou coplanaire est exclu. Les bornes minXYZ et maxXYZ correspondent aux extrémités des segments en mm.',
            'boundsXYZ': [LOW.tolist(), HIGH.tolist()],
            'toleranceMm': TOLERANCE,
            'referenceCommit': '46147cc',
            'study04': original,
            'study05': current,
            **extra,
        }
        REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n')
    print(f"04 {original['crossings']} → 05 {current['crossings']} paires, {current['sampleCount']} poses")
    if current['crossings'] or any(s['crossings'] for s in extra.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
