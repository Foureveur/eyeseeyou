import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {blendLowerLid} from '../src/infraorbital.js'
import {createRig,defaults} from '../src/rig.js'
import {profiles,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const sample=(profile,lidTransition)=>rig.pose({...profile,lidTransition},frame).positions.slice()

test('Sous l’œil · les huit anneaux du maillage initial restent en place',()=>{
  const p=data.positions
  for(const id of [...data.left.flat(),...data.right.flat()]){
    const i=3*id,delta=[0,0,0]
    blendLowerLid(p[i],p[i+1],p[i+2],delta,0,{lidTransition:1.3})
    assert.deepEqual(delta,[0,0,0])
  }
  for(const c of [{subject:'cyclops'},{lidTransition:0}]){
    const delta=[0,0,0]
    blendLowerLid(-28,-11,14,delta,0,c)
    assert.deepEqual(delta,[0,0,0])
  }
})

test('Sous l’œil · la joue rejoint le relief inférieur sans pointe centrale',()=>{
  const before=sample(defaults,0),after=sample(defaults,1)
  // Sagittal samples on the refined cage directly below the pupil.
  for(const [crest,strip,cheek] of [[42,1419,78],[2224,3512,2260]]){
    const gap=p=>p[3*crest+2]-p[3*cheek+2]
    assert.ok(gap(before)>.45)
    assert.ok(Math.abs(gap(after))<.2)
    assert.ok(Math.abs(after[3*crest+2]-after[3*strip+2])<.2)
    assert.ok(after[3*cheek+2]-before[3*cheek+2]<.85)
  }
  assert.deepEqual(sample(defaults,0),before)
})

test('Sous l’œil · les bords palpébraux et les normales restent stables au clignement et au sourire',()=>{
  const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3()
  const t=data.tri,source=rig.sub.apply(data.positions).slice(),region=[]
  for(let q=0;q<t.length;q+=3){
    const i=t[q]*3
    if(Math.abs(source[i])<48&&source[i+1]<-4&&source[i+1]>-28&&source[i+2]>7)region.push(q)
  }
  assert.ok(region.length>500)
  function normal(p,q,n){
    a.fromArray(p,3*t[q])
    return n.fromArray(p,3*t[q+1]).sub(a).cross(b.fromArray(p,3*t[q+2]).sub(a)).normalize()
  }
  for(const profile of Object.values(profiles))for(const action of [{},{...frankSmile,blink:.6},{blink:1}]){
    const c={...profile,...action},before=sample(c,0),after=sample(c,1.3)
    for(const eye of rig.eyes)for(const id of [...eye.upper,...eye.lower]){
      const i=id*3
      for(let k=i;k<i+3;k++)assert.equal(before[k],after[k])
    }
    for(const q of region)assert.ok(normal(before,q,n0).dot(normal(after,q,n1))>.85)
  }
})
