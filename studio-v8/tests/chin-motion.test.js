import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createRig,identity} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {lipIds} from '../src/lip-pose.js'
import {lowerEdge,upperEdge} from '../src/mouth.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,
  raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const part=name=>rig.groups.find(g=>g.mesh.name===name).attr.array.slice()
const center=11676,underside=732
const delta=(before,after,id,d=1)=>after[id*3+d]-before[id*3+d]

function pose(profile,chinLift,jawOpen=0){
  const c={...profile,chinLift,jawOpen,mode:'split'}
  const frame=motor.snapshot(c)
  const {positions,changed}=rig.pose(c,frame)
  update(c,changed,frame,rig.eyes,positions)
  return positions.slice()
}

test('Menton · les deux sens restent indépendants de la mâchoire et du contact labial',()=>{
  assert.ok(!('chinLift' in identity))
  for(const profile of Object.values(profiles))for(const jaw of [0,.9]){
    const before=pose(profile,0,jaw)
    for(const sign of [-1,1]){
      const after=pose(profile,sign,jaw)
      const lift=sign*delta(before,after,center)
      assert.ok(lift>3.5&&lift<4)
      assert.ok(sign*delta(before,after,center,2)>1.4)
      assert.ok(sign*delta(before,after,underside)>.65)
      const lip=sign*delta(before,after,lipIds.lipLower)
      assert.ok(lip>.15&&lip<.5)
      for(const id of [upperEdge,lowerEdge,lipIds.lipUpper,...rig.cornerIds]){
        // The lip contact solver can transmit a small pressure correction.
        for(let d=0;d<3;d++)assert.ok(Math.abs(delta(before,after,id,d))<.01)
      }
    }
    assert.deepEqual(pose(profile,0,jaw),before)
  }
})

test('Menton · les deux muscles se raccourcissent à origine fixe, dents et nuque immobiles',()=>{
  const before=pose(profiles.Nova,0)
  const jaw=part('Mandible'),teeth=part('Lower medial incisor.l')
  const muscles=['Mentalis muscle.l','Mentalis muscle.r']
  const bases=muscles.map(part)
  const after=pose(profiles.Nova,1)
  assert.deepEqual(jaw,part('Mandible'))
  assert.deepEqual(teeth,part('Lower medial incisor.l'))
  for(const [j,name] of muscles.entries()){
    const b=bases[j],a=part(name)
    let lo=Infinity,hi=-Infinity
    for(let i=1;i<a.length;i+=3){
      lo=Math.min(lo,a[i]-b[i])
      hi=Math.max(hi,a[i]-b[i])
    }
    assert.ok(lo<.01&&hi>3)
  }
  for(let i=0;i<before.length;i+=3){
    if(before[i+2]<0||before[i+1]<-107)assert.equal(before[i+1],after[i+1])
  }
})

test('Menton · la commande conserve les petites amplitudes, borne les extrêmes et revient au repos',()=>{
  const base=pose(profiles.Nova),high=pose(profiles.Nova,1)
  const small=pose(profiles.Nova,.02)
  assert.ok(Math.abs(delta(base,small,center)-.02*delta(base,high,center))<.00001)
  assert.deepEqual(pose(profiles.Nova,3),high)
  assert.deepEqual(pose(profiles.Nova,NaN),base)
})
