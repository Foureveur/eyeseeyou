"""Measure resting vs manually dragged mouth corners, directly on the posed meshes.

python3 scripts/mesure-poignees.py              # Nova, Eliott, gesture peaks
python3 scripts/mesure-poignees.py --full       # four heads, intermediate positions
Add --json for a machine-readable report. Requires Node, NumPy and SciPy.
"""
import argparse
import json
from pathlib import Path
import runpy
import subprocess
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
folds = runpy.run_path(str(ROOT / 'scripts/mesure-plis.py'))
atlas = runpy.run_path(str(ROOT / 'scripts/mesure-sourire.py'))
# Clip the search to the two cheeks and the central lip area in the posed
# frame. Keep the normal/area comparison on the same material triangles.
LOW = np.array([-55., -90., -12.])
HIGH = np.array([55., -14., 58.])
HANDLES = ['cornerLX', 'cornerLY', 'cornerRX', 'cornerRY']
PEAKS = {
    'repos': [0, 0, 0, 0],
    'gauche': [-5, 6, 0, 0],
    'droite': [0, 0, 5, 6],
    'sourire': [-5, 6, 5, 6],
    'bas': [-2, -4, 2, -4],
    'pince': [3.5, 0, -3.5, 0],
    'oblique': [-5, 6, 3, -4],
}
EXTRA = {
    'largeur': [-5, 0, 5, 0],
    'haut': [0, 6, 0, 6],
    'pinceHaut': [3.5, 6, -3.5, 6],
    'pinceBas': [3.5, -4, -3.5, -4],
    'obliqueInverse': [-3, -4, 5, 6],
}

# The atlas is evaluated in split mode, which includes the underlying
# anatomical pieces otherwise hidden by opaque clay. Stream topology once.
JS = r"""
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {createRig} from './src/rig.js'
import {profiles} from './src/panel.js'
import {Presence} from './src/presence/index.js'
import {attachAtlas} from './src/atlas.js'
import {createLining,oralBorder} from './src/lining.js'
import {jawPose} from './src/jaw.js'
const {names,cases}=JSON.parse(process.argv[1])
const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const rest=rig.pose(profiles.Nova,motor.snapshot(profiles.Nova)).positions
const lining=createLining(T,data.tri,rest)
const wall=lining.mesh.geometry
const parts=[['skin',rest,data.tri],['wall',wall.attributes.position.array,wall.index.array],
  ...rig.groups.map(g=>[g.mesh.name,g.attr.array,g.mesh.geometry.index.array])]
async function send(a){
  // The next pose reuses every position buffer.
  const bytes=Buffer.from(new Uint8Array(a.buffer,a.byteOffset,a.byteLength))
  if(!process.stdout.write(bytes))await new Promise(r=>process.stdout.once('drain',r))
}
console.log(JSON.stringify({edge:oralBorder(data.tri),parts:parts.map(([k,a,b])=>[k,a.length/3,b.length/3])}))
for(const [,,f] of parts)await send(Uint32Array.from(f))
for(const name of names)for(const settings of cases){
  const c={...profiles[name],...settings,mode:'split'}
  const frame=motor.snapshot(c)
  const {positions:p,oralPositions}=rig.pose(c,frame)
  // The initial Nova pose has already bound the lining before update.
  update(c,true,frame,rig.eyes,p,rig.tissue.fat)
  lining.update(oralPositions,c,jawPose(c).angle)
  parts[0][1]=p
  for(const [,v] of parts)await send(v)
}
"""


def nearby(tri, lo, hi):
    return ((tri.max(1) >= lo) & (tri.min(1) <= hi)).all(1)


def inspect(stream, names, cases, full, quiet):
    meta = json.loads(stream.readline())
    read = folds['read']
    edge = np.array(meta['edge'])
    geometry = [(name, nv, read(stream, nf, '<u4')) for name, nv, nf in meta['parts']]
    (_, _, skin), (_, nw, wall) = geometry[:2]
    seam = np.full(nw, -1)
    seam[:len(edge)] = edge
    corners = edge[np.array([[115, 116, 117], [51, 52, 53]])]
    totals = dict(crossings=0, reversed=0, degenerate=0, seamErrors=0, wallPairs=0,
                  atlasPairs=0, missingMotion=0)
    samples = []
    for name in names:
        for label, inputs in cases.items():
            vertices = [read(stream, nv, '<f4').astype(float) for _, nv, _ in geometry]
            if any(not np.isfinite(v).all() for v in vertices):
                raise ValueError(f'Coordonnées invalides sur {name} {label}')
            p, q = vertices[:2]
            tri = p[skin]
            corner = p[corners].mean(1)
            if label == 'repos':
                base = corner
                centers = tri.mean(1)
                centers[:, 0] = abs(centers[:, 0])
                ids = ((centers >= folds['LOW']) & (centers <= folds['HIGH'])).all(1)
                normal0, area0 = folds['frame'](tri[ids])
            normal, area = folds['frame'](tri[ids])
            ratio = area / np.maximum(area0, folds['AREA_MM2'])
            dot = np.einsum('ij,ij->i', normal, normal0)
            bad = (area < folds['AREA_MM2']) | (ratio < folds['AREA_RATIO'])
            flipped = (dot < 0) & ~bad
            window = nearby(tri, LOW, HIGH)
            local = tri[window]
            pairs = folds['lip']['contacts'](local, skin[window])
            lines = folds['lip']['segments'](local, pairs)
            # Ignore only triangles sharing a vertex at the oral rim.
            faces = skin[nearby(tri, q.min(0), q.max(0))]
            a, b = atlas['collision_pairs'](q[wall], p[faces]).T
            adjacent = (seam[wall[a]][:, :, None] == faces[b][:, None, :]).any((1, 2))
            meshes = {'skin': tri if full else local}
            for (key, _, faces), v in zip(geometry[2:], vertices[2:]):
                part = v[faces]
                meshes[key] = part if full else part[nearby(part, LOW, HIGH)]
            hits = atlas['crossings'](meshes)
            delta = corner - base
            # A build without handles must not pass simply by staying still.
            target = np.array(inputs).reshape(2, 2)
            motion = np.einsum('ij,ij->i', delta[:, :2], target)
            inactive = motion < .2 * np.sum(target**2, axis=1)
            stats = dict(crossings=len(lines), reversed=int(flipped.sum()),
                         degenerate=int(bad.sum()), seamErrors=int(np.any(p[edge] != q[:len(edge)], axis=1).sum()),
                         wallPairs=int((~adjacent).sum()), atlasPairs=hits['skinPairs'],
                         missingMotion=int(inactive.sum()))
            result = dict(profile=name, pose=label, delta=delta.round(3).tolist(),
                          minNormalDot=round(float(dot.min()), 6),
                          minAreaRatio=round(float(ratio.min()), 6), **stats)
            if len(lines):
                result['crossingBounds'] = [v.round(3).tolist() for v in
                                            (lines.min((0, 1)), lines.max((0, 1)))]
            if stats['atlasPairs']:
                result['atlas'] = hits['structures']
            if stats['wallPairs']:
                result['wallXYZ'] = q[wall[a[~adjacent]]].mean((0, 1)).round(2).tolist()
            if flipped.any() or bad.any():
                result['badXYZ'] = tri[ids][flipped | bad].mean((0, 1)).round(2).tolist()
            samples.append(result)
            for k, value in stats.items():
                totals[k] += value
            if not quiet and any(stats.values()):
                print(result, flush=True)
        if not quiet:
            print(name, len(cases), 'poses', flush=True)
    if stream.read(1):
        raise ValueError('Flux de maillages plus long que prévu')
    return dict(sampleCount=len(samples), atlasParts=len(geometry)-2,
                skinWindow=[LOW.tolist(), HIGH.tolist()],
                atlasWindow='full' if full else 'skinWindow', handles=HANDLES, cases=cases,
                notes='Croisements stricts de peau hors sommets communs, contacts peau/paroi et '
                      'peau/atlas. Normales des joues comparées au repos, une rotation locale '
                      'supérieure à 90° déclenche aussi une alerte. Gestes échantillonnés en mm.',
                **totals, samples=samples)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    names = ['Nova', 'Eliott']
    cases = dict(PEAKS)
    if args.full:
        names += ['Nacre', 'Silex']
        cases.update(EXTRA)
        cases.update({k+'50': [x*.5 for x in v] for k, v in list(cases.items()) if k != 'repos'})
    config = dict(names=names, cases=[dict(zip(HANDLES, v)) for v in cases.values()])
    cmd = ['node', '--input-type=module', '-e', JS, json.dumps(config)]
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE) as node:
        report = inspect(node.stdout, names, cases, args.full, args.json)
    if node.returncode:
        raise SystemExit(node.returncode)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False))
    else:
        print({k: v for k, v in report.items() if isinstance(v, int)})
    if any(v for k, v in report.items() if isinstance(v, int) and k not in ('sampleCount', 'atlasParts')):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
