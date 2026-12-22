"""Check the lip return against skin, ignoring faces sharing a seam vertex."""
import json
from pathlib import Path
import subprocess
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent / 'atlas'))
from check_final import collision_pairs

source = r"""
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {createRig} from './src/rig.js'
import {profiles} from './src/panel.js'
import {Presence} from './src/presence/index.js'
import {jawPose} from './src/jaw.js'
import {broadSmile,frankSmile,sampleSmile} from './src/smile-cycle.js'
import {muscleLooks} from './src/smile-muscles.js'
import {oralBorder,createLining} from './src/lining.js'
const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const rest=rig.pose(profiles.Nova,motor.snapshot(profiles.Nova)).positions
const lining=createLining(T,data.tri,rest)
const geo=lining.mesh.geometry,xyz=geo.attributes.position.array
const cases={repos:{},doux:{smile:.54,part:.06},franc:frankSmile,large:broadSmile,
  ouvert:{...broadSmile,jawOpen:.62},maximum:{...broadSmile,jawOpen:1},baillement:{jawOpen:1}}
for(const t of [.1,.14,.18,.22,.28,.7,.76,.8,.84,.9]){
  cases['phase-'+t]=sampleSmile(broadSmile,t)
  const target={...frankSmile,...muscleLooks.crooked}
  cases['coin-'+t]={...target,...sampleSmile(target,t)}
}
for(const [i,step] of [[1,-1],[-1,1]]){
  cases['decalage-'+i]={...frankSmile,mouthX:5*i,mouthY:step*5,mouthZ:5*i}
  cases['large-'+i]={...broadSmile,mouthX:5*i,mouthY:5*i,mouthZ:step*5}
}
cases.coin={...frankSmile,...muscleLooks.crooked}
cases.droite={smile:1,smileLeft:0,smileRight:1.4}
console.log(JSON.stringify({profiles:Object.keys(profiles),cases:Object.keys(cases),edge:oralBorder(data.tri),
  skin:rest.length,wall:xyz.length,skinIndex:data.tri.length,wallIndex:geo.index.count}))
process.stdout.write(Buffer.from(data.tri.buffer))
process.stdout.write(Buffer.from(Uint32Array.from(geo.index.array).buffer))
for(const base of Object.values(profiles))for(const pose of Object.values(cases)){
  const c={...base,...pose}
  const {positions:p,oralPositions}=rig.pose(c,motor.snapshot(c))
  lining.update(oralPositions,c,jawPose(c).angle)
  for(const a of [p,xyz])process.stdout.write(Buffer.from(new Uint8Array(a.buffer)))
}
"""


def measure(stream):
    params = json.loads(stream.readline())
    def read(key, dtype='<f4'):
        return np.frombuffer(stream.read(4 * params[key]), dtype).reshape(-1, 3)

    skin = read('skinIndex', '<u4')
    wall = read('wallIndex', '<u4')
    edge = params['edge']
    ids = np.full(params['wall']//3, -1)
    ids[:len(edge)] = edge
    samples = 0
    failed = []
    for name in params['profiles']:
        for pose in params['cases']:
            p, q = read('skin').astype(float), read('wall').astype(float)
            assert np.array_equal(p[edge], q[:len(edge)])
            assert np.isfinite(q).all()
            lo, hi = q.min(0), q.max(0)
            tri = p[skin]
            nearby = ((tri.min(1) <= hi) & (tri.max(1) >= lo)).all(1)
            faces = skin[nearby]
            a, b = collision_pairs(q[wall], p[faces]).T
            adjacent = (ids[wall[a]][:, :, None] == faces[b][:, None, :]).any((1, 2))
            hits = a[~adjacent]
            if hits.size:
                centers = q[wall[hits]].mean(1)
                failed.append([name, pose, int(hits.size), centers.min(0).round(2).tolist(),
                               centers.max(0).round(2).tolist()])
                print(failed[-1])
            samples += 1
    print(samples, 'poses,', len(failed), 'défauts de raccord')
    return failed


if __name__ == '__main__':
    with subprocess.Popen(['node', '--input-type=module', '-e', source], stdout=subprocess.PIPE) as process:
        failures = measure(process.stdout)
        if process.wait() or failures:
            raise SystemExit(1)
