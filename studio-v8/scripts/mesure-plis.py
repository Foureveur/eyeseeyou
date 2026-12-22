"""Local cheek / mouth-corner mesh diagnostics, independent of the renderer.

python3 scripts/mesure-plis.py --steps 2   # smoke test
python3 scripts/mesure-plis.py --write     # 25 phases, docs/plis-09b.json

Requires Node, NumPy and SciPy. --json keeps stdout machine-readable.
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
# Reuse the SAT + exact segment clipping from the lip bench. We supply the
# local triangles ourselves, so disable its narrower global lip window.
lip = runpy.run_path(str(ROOT / 'scripts/mesure-levres.py'))
lip['LOW'][:] = -np.inf
lip['HIGH'][:] = np.inf
LOW = np.array([9., -77., -4.])
HIGH = np.array([50., -18., 55.])
SPLIT_Y = -48.
AREA_MM2 = 1e-8
AREA_RATIO = 1e-4

# Pose through the same expression cycle as the app, including delayed
# tissue motion. Copy the shared vertex buffer before the next rig call.
SOURCE = r"""
import {readFileSync} from 'node:fs'
import {createRig} from './src/rig.js'
import {profiles} from './src/panel.js'
import {microSmile,broadSmile,frankSmile,sampleSmile} from './src/smile-cycle.js'
import {muscleLooks,swapSmile} from './src/smile-muscles.js'
import {Presence} from './src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data), motor=new Presence()
const tensionD={...frankSmile,...muscleLooks.symmetric,smileBias:0,
  smileLeft:.75,smileRight:1.4,smileDelay:400,smileRelease:250,restHeightRight:1,
  zygoLeft:0,zygoRight:1.6,risoriusLeft:1.6,risoriusRight:0,levatorLeft:0,levatorRight:1.6,
  lipPressLeft:1.6,lipPressRight:0,cheekPullLeft:0,cheekPullRight:1.6}
const tensionG={...tensionD}
swapSmile(tensionG)
const cases={
  discret:{...microSmile,...muscleLooks.subtle}, franc:frankSmile,
  coin:{...frankSmile,...muscleLooks.crooked}, large:broadSmile, tensionD,tensionG
}
const names=['Nova','Eliott','Nacre','Silex']
const phases=JSON.parse(process.argv[1])
function pose(c){return rig.pose(c,motor.snapshot(c)).positions}
async function write(bytes){
  if(!process.stdout.write(bytes))await new Promise(r=>process.stdout.once('drain',r))
}
const nv=pose(profiles.Nova).length/3
const nf=data.tri.length/3
await write(JSON.stringify({names,cases,nv,nf})+'\n')
await write(Buffer.from(data.tri.buffer,data.tri.byteOffset,data.tri.byteLength))
for(const name of names)for(const settings of Object.values(cases)){
  const target={...profiles[name],...settings}
  for(const time of phases){
    const p=pose({...target,...sampleSmile(target,time)})
    await write(Buffer.from(new Uint8Array(p.buffer,p.byteOffset,p.byteLength)))
  }
}
"""


def read(stream, n, dtype):
    raw = stream.read(12*n)
    if len(raw) != 12*n:
        raise EOFError('Maillage incomplet')
    return np.frombuffer(raw, dtype).reshape(n, 3)


def frame(tri):
    cross = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    length = np.linalg.norm(cross, axis=1)
    return cross / np.maximum(length[:, None], 1e-30), length*.5


def contacts(tri, faces, selected, sides):
    # A moving patch may meet skin that started outside the rest window.
    # Include every triangle whose box overlaps either posed cheek box.
    low, high = tri.min(1), tri.max(1)
    nearby = np.zeros(len(faces), dtype=bool)
    for ids in sides:
        nearby |= ((high >= low[ids].min(0)) & (low <= high[ids].max(0))).all(1)
    ids = np.flatnonzero(nearby)
    pairs = ids[lip['contacts'](tri[ids], faces[ids])]
    pairs = pairs[selected[pairs].any(1)]
    return len(pairs), lip['segments'](tri, pairs)


def trial(stream, nv, faces, phases):
    events = []
    minima = {}
    motion = 0.
    for phase in phases:
        p = read(stream, nv, '<f4')
        if not np.isfinite(p).all():
            raise ValueError(f'Coordonnées invalides à la phase {phase}')
        tri = p.astype(float)[faces]
        if phase == 0:
            # Keep the SAME material points throughout a cycle. Phase zero
            # retains the character's own shape and resting corner offsets.
            centers = tri.mean(1)
            location = centers.copy()
            location[:, 0] = abs(location[:, 0])
            selected = ((location >= LOW) & (location <= HIGH)).all(1)
            ids = np.flatnonzero(selected)
            sides = [np.flatnonzero(selected & (centers[:, 0]*s > 0)) for s in (-1, 1)]
            zones = {'nezJoue': np.flatnonzero(centers[ids, 1] >= SPLIT_Y),
                     'commissures': np.flatnonzero(centers[ids, 1] < SPLIT_Y)}
            if any(not len(a) for a in [*sides, *zones.values()]):
                raise ValueError('Zone de contrôle absente')
            neutral = tri[ids]
            normal0, area0 = frame(neutral)
        patch = tri[ids]
        motion = max(motion, float(np.max(np.abs(patch-neutral))))
        normal, area = frame(patch)
        ratio = area / np.maximum(area0, AREA_MM2)
        cosine = np.einsum('ij,ij->i', normal, normal0).clip(-1, 1)
        degenerate = (area <= AREA_MM2) | (ratio <= AREA_RATIO)
        reversed_ = (cosine < 0) & ~degenerate
        for zone, region in zones.items():
            stats = minima.setdefault(zone, {'faces': len(region)})
            for key, values in [('areaRatio', ratio), ('areaMm2', area), ('normalDot', cosine)]:
                k = region[values[region].argmin()]
                value = float(values[k])
                if key not in stats or value < stats[key]['value']:
                    stats[key] = dict(value=value, phase=phase, face=int(ids[k]),
                                      xyz=patch[k].mean(0).round(3).tolist())
        sat, lines = contacts(tri, faces, selected, sides)
        if sat or reversed_.any() or degenerate.any():
            row = dict(phase=phase, satPairs=sat, crossings=len(lines),
                       reversed=int(reversed_.sum()), degenerate=int(degenerate.sum()))
            if len(lines):
                row['minXYZ'] = lines.min((0, 1)).round(3).tolist()
                row['maxXYZ'] = lines.max((0, 1)).round(3).tolist()
            for key, mask in [('reversedFaces', reversed_), ('degenerateFaces', degenerate)]:
                if mask.any():
                    row[key] = ids[mask].tolist()
            events.append(row)
    if motion < .01:
        raise ValueError('Aucune déformation locale mesurable sur le cycle')
    for stats in minima.values():
        for key in ('areaRatio', 'areaMm2', 'normalDot'):
            stats[key]['value'] = float(f"{stats[key]['value']:.8g}")
    return dict(minima=minima, events=events)


def measure(stream, phases, quiet):
    meta = json.loads(stream.readline())
    faces = read(stream, meta.pop('nf'), '<u4')
    nv = meta.pop('nv')
    trials = []
    totals = dict(crossings=0, reversed=0, degenerate=0)
    for profile in meta['names']:
        for case in meta['cases']:
            result = trial(stream, nv, faces, phases)
            trials.append(dict(profile=profile, case=case, **result))
            for event in result['events']:
                for key in totals:
                    totals[key] += event[key]
                if not quiet:
                    print(profile, case, event, flush=True)
            if not quiet:
                print(profile, case, len(phases), 'poses', flush=True)
    if stream.read(1):
        raise ValueError('Flux de maillages plus long que prévu')
    return {
        'scope': 'Centres des triangles au repos dans la fenêtre bilatérale. Comparaison avec '
                 'la phase zéro de chaque profil et expression. Croisements stricts de faces '
                 'sans sommet commun, hors tangences et coplanarités. Une normale à plus de '
                 '90° du repos est une alerte, une rotation locale peut aussi la produire. '
                 'Comptages cumulés sur les seules phases échantillonnées.',
        'boundsAbsXYZ': [LOW.tolist(), HIGH.tolist()], 'splitY': SPLIT_Y,
        'toleranceMm': lip['TOLERANCE'], 'areaFloorMm2': AREA_MM2, 'areaRatioFloor': AREA_RATIO,
        **meta, 'phases': phases, 'sampleCount': len(trials)*len(phases), **totals, 'trials': trials
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--steps', type=int, default=24)
    parser.add_argument('--json', action='store_true')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.steps < 2:
        parser.error('Prévoir au moins deux intervalles')
    phases = [i/args.steps for i in range(args.steps+1)]
    cmd = ['node', '--input-type=module', '-e', SOURCE, json.dumps(phases)]
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE) as node:
        report = measure(node.stdout, phases, args.json)
    if node.returncode:
        raise SystemExit(node.returncode)
    text = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False)
    if args.json:
        print(text)
    else:
        print(report['sampleCount'], 'poses,', report['crossings'], 'croisements stricts,',
              report['reversed'], 'normales opposées,', report['degenerate'], 'faces dégénérées')
    if report['crossings'] or report['reversed'] or report['degenerate']:
        raise SystemExit(1)
    if args.write:
        (ROOT / 'docs/plis-09b.json').write_text(text+'\n', encoding='utf8')


if __name__ == '__main__':
    main()
