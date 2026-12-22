import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Euler,Matrix4,Vector3} from 'three'
import {createRetarget} from '../src/retarget.js'
import {createMirrorMotion,composeMirror} from '../src/mirror-motion.js'
import {createCheekTracking,cheekTriangles} from '../src/cheek-tracking.js'
import {createRig,defaults} from '../src/rig.js'
import {lipIds} from '../src/lip-pose.js'
import {Presence} from '../src/presence/index.js'
import {sampleFace} from './vowels.js'

const rig=createRig(JSON.parse(readFileSync('assets/head.json','utf8')))
const frame=new Presence().snapshot(defaults)
const geometry=c=>rig.pose({...defaults,...c},frame).positions.slice()
const rest=geometry({})
function input({front=0,lift=0,side=0,pad=0,turn=0,scores={}}={}){
  const f=sampleFace(scores)
  const p=f.faceLandmarks[0]
  const set=(i,x,y,z)=>{p[i]={x:.5+.24*x,y:.3+.24*y,z:-.24*z}}
  for(const id of [168,6,197])set(id,0,.24,.18)
  set(2,0,.48,.21)
  for(const id of [0,37,267,13,82,312])set(id,side,(id===0?.61:.68)-lift,.2+front)
  set(14,0,.68,.2)
  set(17,0,.75-pad,.18)
  for(const id of [200,199])set(id,0,.91-pad,.14)
  for(const id of [152,148,377])set(id,0,1.1,.09)
  const matrix=new Matrix4().makeRotationFromEuler(new Euler(turn*.35,turn,-turn*.4,'YXZ'))
  f.facialTransformationMatrixes=[{data:matrix.elements}]
  f.faceLandmarks[0]=p.map(({x,y,z=0})=>{
    const v=new Vector3(x-.5,.3-y,-z).applyMatrix4(matrix)
    return {x:.49+v.x,y:.29-v.y,z:-v.z}
  })
  return f
}
const calibrate=m=>{
  for(let i=0;i<16;i++)m.sample(input(),i*50)
  return m
}

test('Centre supérieur · gestes distincts en repère tête, à largeur de bouche constante',()=>{
  const track=calibrate(createRetarget())
  let t=750
  const get=(q,opts={})=>track.sample(input(q),t+=40,{smoothing:0,...opts}).pose
  const point=lipIds.lipUpper*3
  const move=(q,d)=>geometry(q)[point+d]-rest[point+d]
  const raised=get({lift:.037})
  assert.ok(move(raised,1)>2)
  assert.ok(raised.jawOpen<.01&&raised.mouthOpen<.01)
  assert.ok(move(get({side:.039}),0)<-1)
  const forward=get({front:.052})
  assert.ok(move(forward,2)>4)
  assert.ok(forward.lipUpperZ>forward.lipLowerZ&&forward.jawOpen===0)
  assert.ok(Math.abs(move(get({turn:-.45,front:.052}),2)-move(forward,2))<.001)
  assert.ok(Math.abs(move(get({turn:.42}),2))<.001)
  assert.equal(get({front:.045},{center:0}).lipUpperZ,0)
  for(const direction of [1,-1]){
    const p=get({pad:direction*.018})
    assert.ok(p.chinLift*direction>.72)
    assert.equal(p.jawOpen+p.mouthOpen,0)
  }
})

test('Moue triste · levée interne et descente asymétrique sans rotation ni ouverture supplémentaire',()=>{
  const track=calibrate(createMirrorMotion())
  const sample=track.sample(input({scores:{browInnerUp:.68,mouthFrownLeft:.58,mouthFrownRight:.19,eyeBlinkRight:.52}}),810,{smoothing:0})
  const base=composeMirror(sample,'face'),plus=composeMirror(sample,'face',{emotion:1.55})
  const [a,b]=rig.cornerIds
  const p=geometry(base.pose),q=geometry(plus.pose)
  const diff=(t,i)=>t[i*3+1]-rest[i*3+1]
  assert.ok(diff(p,a)<diff(p,b)&&diff(q,a)<diff(p,a))
  assert.ok(diff(q,208)>3&&diff(q,208)>diff(q,261)+2)
  assert.equal(base.eyes.right.blink,plus.eyes.right.blink)
  for(const k of ['jawOpen','mouthOpen','part'])assert.equal(base.pose[k],plus.pose[k])
  assert.equal(base.pose.mimic.yaw,plus.pose.mimic.yaw)
  const tip=composeMirror({...sample,tongue:{out:.2}},'face')
  assert.equal(tip.pose.jawOpen,base.pose.jawOpen)
  assert.equal(tip.pose.tongueOut,0)
  const extra=composeMirror(sample,'face',{projection:4})
  assert.ok(extra.pose.lipUpperZ>1.8&&extra.pose.lipAdvance>2)
})

test('Raccord de l’arcade · continuité du support sans mouvement des boucles palpébrales',()=>{
  const p=geometry({radixFlow:0}),base=rig.rest.slice(),q=geometry({radixFlow:1.6})
  for(const e of rig.eyes)for(const [row,ring] of e.loops.entries())for(const id of ring){
    const i=3*id
    assert.deepEqual(base.slice(i,i+3),rig.rest.slice(i,i+3))
    // The subdivision stencil extends onto neighbouring facial points
    // at the two outside rows only. The contact bands remain exact.
    if(row===0||row===7)assert.ok(Math.abs(p[i+2]-q[i+2])<.01)
    else assert.deepEqual(p.slice(i,i+3),q.slice(i,i+3))
  }
  assert.ok(q[3*2381+2]<p[3*2381+2]-.45)
  assert.deepEqual(geometry({radixFlow:0}),p)
})

test('Joues · maintien au changement d’angle, libération, perte et désactivation',()=>{
  const track=createCheekTracking()
  const marks=Array.from({length:478},(_,i)=>({x:.1+(i%37)/49,y:.2+(i%23)/40,z:(i%11)/50}))
  marks[13]=marks[14]
  assert.equal(cheekTriangles.length,62)
  let t=0
  const at=(puff,{progress=1,sustain=1,open=0,missing=false,smile=0}={})=>
    track.update(missing?null:{faceLandmarks:[marks]},t+=40,{progress,sustain},{puff,yaw:.16,pitch:0},{mouthOpen:open,smile})
  at(0,{progress:.1})
  at(.62)
  for(let i=0;i<120;i++)assert.ok(at(.28)>.6)
  assert.ok(at(0,{smile:.30})>.6)
  for(let i=0;i<6;i++)assert.ok(at(0)>.6)
  assert.equal(at(0,{open:1}),0)
  // At an oblique angle the width signal can disappear for 600 ms.
  at(.7)
  for(let i=0;i<15;i++)assert.ok(at(0)>.6)
  assert.equal(at(0,{open:1}),0)
  at(.7)
  for(let i=0;i<20;i++)at(0)
  assert.equal(at(0),0,'la perte durable du signal doit finir par relâcher les joues')
  at(.7)
  assert.equal(at(0,{sustain:0}),0)
  at(.7)
  for(let i=0;i<4;i++)at(0,{missing:true})
  assert.equal(at(0),0)
})
