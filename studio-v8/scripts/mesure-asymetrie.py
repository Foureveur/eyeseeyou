"""Strict lip crossings during bilateral and one-sided smiles.

Run python3 scripts/mesure-asymetrie.py from a V6 checkout. Increase
--steps for finer sampling. --json writes just the report to stdout.
--write records the default grid as docs/asymetrie-09b.json on success.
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
lip = runpy.run_path(str(ROOT / 'scripts/mesure-levres.py'))
# The 05 window stopped at y = -41 mm. An extreme diagonal pull can
# fold the cheek just above it. Keep the same strict test and extend its
# local search box upward and sideways for this standalone invocation.
lip['LOW'][0] = -48
lip['HIGH'][:2] = [48, -26]

# Use the browser's patch order: the manual settings survive unless the
# animation explicitly overrides them. Send the subdivided topology once.
SOURCE = r"""
import {readFileSync} from 'node:fs'
import {createRig} from './src/rig.js'
import {profiles} from './src/panel.js'
import {broadSmile,frankSmile,sampleSmile} from './src/smile-cycle.js'
import {Presence} from './src/presence/index.js'

const steps=Number(process.argv[1])
const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data), motor=new Presence()
const cases={
  discret:{smile:.18,cheek:.02,smileRight:.94,smileDelay:65},
  gauche:{smile:1,smileLeft:1.4,smileRight:0,smileDelay:0},
  droite:{smile:1,smileLeft:0,smileRight:1.4,smileDelay:0},
  retardD:{...broadSmile,smileLeft:1.22,smileRight:.78,smileDelay:400},
  retardG:{...broadSmile,smileLeft:.78,smileRight:1.22,smileDelay:-400},
  microD:{...frankSmile,smileLeft:1,smileRight:.94,smileDelay:60},
  microG:{...frankSmile,smileLeft:.94,smileRight:1,smileDelay:-60},
  tensionD:{...frankSmile,smileLeft:.75,smileRight:1.4,smileDelay:400,smileRelease:250,restHeightRight:1,
    zygoLeft:0,zygoRight:1.6,risoriusLeft:1.6,risoriusRight:0,levatorLeft:0,levatorRight:1.6,
    lipPressLeft:1.6,lipPressRight:0,cheekPullLeft:0,cheekPullRight:1.6},
  tensionG:{...frankSmile,smileLeft:1.4,smileRight:.75,smileDelay:-400,smileRelease:-250,restHeightLeft:1,
    zygoLeft:1.6,zygoRight:0,risoriusLeft:0,risoriusRight:1.6,levatorLeft:1.6,levatorRight:0,
    lipPressLeft:0,lipPressRight:1.6,cheekPullLeft:1.6,cheekPullRight:0}
}
const names=['Nova','Eliott']
function pose(c){return rig.pose(c,motor.snapshot(c)).positions}
function preview(c,t){return pose({...c,...sampleSmile(c,t)})}
async function write(bytes){
  if(!process.stdout.write(bytes))await new Promise(r=>process.stdout.once('drain',r))
}
const nv=pose(profiles.Nova).length/3
const nf=data.tri.length/3
await write(JSON.stringify({names,cases,nv,nf})+'\n')
await write(Buffer.from(data.tri.buffer,data.tri.byteOffset,data.tri.byteLength))
for(const name of names){
  // An old build that ignores the new controls must not report a clean run.
  const c={...profiles[name],...cases.retardD}
  const delayed=preview(c,.23).slice()
  const previewSync=preview({...c,smileDelay:0},.23)
  if(delayed.every((v,i)=>v===previewSync[i]))throw Error('Décalage sans effet sur '+name)
  const left=pose({...profiles[name],...cases.gauche}).slice()
  const right=pose({...profiles[name],...cases.droite})
  if(left.every((v,i)=>v===right[i]))throw Error('Commandes latérales sans effet sur '+name)
  for(const settings of Object.values(cases)){
    const target={...profiles[name],...settings}
    for(let i=0;i<=steps;i++){
      const p=preview(target,i/steps)
      // The next pose mutates the same typed array.
      await write(Buffer.from(new Uint8Array(p.buffer,p.byteOffset,p.byteLength)))
    }
  }
}
"""


def read(stream, n, dtype):
    raw = stream.read(12*n)
    if len(raw) != 12*n:
        raise EOFError('Maillage incomplet')
    return np.frombuffer(raw, dtype).reshape(n, 3)


def measure(stream, steps, quiet):
    meta = json.loads(stream.readline())
    faces = read(stream, meta.pop('nf'), '<u4')
    nv = meta.pop('nv')
    trials = []
    for profile in meta['names']:
        for case in meta['cases']:
            contacts = []
            for i in range(steps+1):
                p = read(stream, nv, '<f4')
                if not np.isfinite(p).all():
                    raise ValueError(f'Coordonnées invalides pour {profile} {case} {i}/{steps}')
                tri = p.astype(float)[faces]
                pairs = lip['contacts'](tri, faces)
                if not len(pairs):
                    continue
                lines = lip['segments'](tri, pairs)
                row = dict(phase=i/steps, satPairs=len(pairs), crossings=len(lines))
                if len(lines):
                    row['minXYZ'] = lines.min((0, 1)).round(3).tolist()
                    row['maxXYZ'] = lines.max((0, 1)).round(3).tolist()
                    if not quiet:
                        print(profile, case, row, flush=True)
                contacts.append(row)
            total = sum(row['crossings'] for row in contacts)
            trials.append(dict(profile=profile, case=case, crossings=total, contacts=contacts))
            if not quiet:
                print(profile, case, steps+1, 'poses,', total, 'croisements', flush=True)
    if stream.read(1):
        raise ValueError('Flux de maillages plus long que prévu')
    return {
        'scope': 'Peau des lèvres et des joues, triangles sans sommet commun. Les croisements '
                 'stricts excluent les contacts tangents et coplanaires. Seules les '
                 'phases échantillonnées sont vérifiées.',
        **meta, 'steps': steps, 'sampleCount': len(trials)*(steps+1),
        'boundsXYZ': [lip['LOW'].tolist(), lip['HIGH'].tolist()],
        'toleranceMm': lip['TOLERANCE'], 'trials': trials,
        'crossings': sum(row['crossings'] for row in trials)
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--steps', type=int, default=50)
    parser.add_argument('--json', action='store_true')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.steps < 2:
        parser.error('Prévoir au moins deux intervalles')
    if args.write and args.steps != 50:
        parser.error('Le rapport de référence utilise 50 intervalles')
    cmd = ['node', '--input-type=module', '-e', SOURCE, str(args.steps)]
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE) as node:
        report = measure(node.stdout, args.steps, args.json)
    if node.returncode:
        raise SystemExit(node.returncode)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(report['sampleCount'], 'poses,', report['crossings'], 'croisements stricts')
    if report['crossings']:
        raise SystemExit(1)
    if args.write:
        target = ROOT / 'docs/asymetrie-09b.json'
        target.write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n', encoding='utf8')


if __name__ == '__main__':
    main()
