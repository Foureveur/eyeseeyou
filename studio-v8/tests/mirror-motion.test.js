import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4} from 'three'
import {createMirrorMotion,composeMirror,driveEyes} from '../src/mirror-motion.js'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {sampleFace} from './vowels.js'

const data=()=>JSON.parse(readFileSync('assets/head.json','utf8'))
const input=(gap=0,yaw=0,scores={})=>({...sampleFace({jawOpen:3*gap,...scores},{gap}),
  facialTransformationMatrixes:[{data:new Matrix4().makeRotationY(-yaw).elements}]})
const light={smoothing:20,frown:1.45,opening:1.1,puff:1.55}
function ready(speaking=false){
  const motion=createMirrorMotion()
  for(let i=0;i<16;i++)motion.sample(input(speaking?(i%2?.14:.03):0),50*i,light)
  return motion
}

test('Miroir · une calibration agitée laisse passer une petite ouverture dès la première mesure',()=>{
  const rig=createRig(data()),frame=new Presence().snapshot(defaults)
  const motion=ready(true)
  function gap(time,g,options=light){
    const sample=motion.sample(input(g),time,options)
    assert.equal(sample.unstable,true)
    const p=rig.pose({...defaults,...sample.pose},frame).positions
    return p[3*520+1]-p[3*523+1]
  }
  assert.ok(gap(783,.05)>2)
  assert.ok(gap(816,.14)>9)
  assert.ok(gap(849,0)<0)
  assert.ok(gap(882,.055,{...light,opening:.65})<gap(915,.055,{...light,opening:1.7}))
  motion.reset()
  assert.equal(motion.sample(input(),950).unstable,false)
})

test('Miroir · ouverture, front et paupières reproduisent les deux côtés sans modifier le personnage',()=>{
  const rig=createRig(data()),frame=new Presence().snapshot(defaults)
  const initial=rig.pose(defaults,frame).positions.slice()
  const capture=ready().sample(input(.14,.28,{browDownLeft:.95,eyeBlinkRight:1}),790,light)
  const full=composeMirror(capture,'face',light)
  const gaze=driveEyes(frame,full.eyes)
  assert.equal(gaze.right.blink,1)
  assert.equal(gaze.left.blink,0)
  assert.equal(frame.right.blink,0)
  assert.equal(frame.mech,gaze.mech)
  assert.ok(full.pose.mimic.yaw>.22)
  const p=rig.pose({...defaults,...full.pose},gaze).positions
  assert.ok(p[3*208]-initial[3*208]>2)
  assert.ok(p[3*208+1]-initial[3*208+1]<-4)
  assert.ok(p[1561]-p[1570]>8)
  const lips=composeMirror(capture,'lips')
  assert.equal(lips.pose.mimic.yaw,0)
  assert.equal(lips.eyes,null)
  const eyes=composeMirror(capture,'eyes')
  assert.equal(eyes.pose.mimic.yaw,0)
  assert.equal(eyes.eyes.right.blink,1)
  assert.deepEqual(rig.pose(defaults,frame).positions,initial)
})

test('Miroir · les joues entraînent le maillage souple et se relâchent sans toucher aux yeux',()=>{
  const rig=createRig(data()),frame=new Presence().snapshot(defaults)
  const motion=ready(),initial=rig.pose(defaults,frame).positions.slice()
  const current=motion.sample(input(0,0,{cheekPuff:1}),790,light)
  const inflated=composeMirror(current,'face',light)
  assert.equal(inflated.pose.mimic.puff,1)
  const p=rig.pose({...defaults,...inflated.pose},frame).positions
  let peak=0
  for(let i=0;i<p.length;i+=3){
    if(initial[i+1]>0)assert.equal(p[i+2],initial[i+2])
    peak=Math.max(peak,Math.abs(initial[i]-p[i]))
  }
  assert.ok(peak>6)
  assert.ok(rig.tissue.stats.peak>0)
  const released=composeMirror(motion.sample(null,1490,light),'face',light)
  assert.equal(released.pose.mimic.puff,0)
  assert.deepEqual(rig.pose({...defaults,...released.pose},frame).positions,initial)
})
