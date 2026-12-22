import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Euler,PerspectiveCamera,Quaternion,Vector3} from 'three'
import {composition,fitViewport,mixShots,projectCamera,readCamera} from '../src/framing.js'
import {sampleSequence,sequenceCamera,sequenceStops} from '../src/sequence.js'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {sampleGaze} from '../src/presence/performance.js'

const base=Object.freeze({...defaults,originEye:true,spacing:56,opening:0,pupil:.385,
  subject:'face',mode:'skin',azimuth:-32,referenceLight:26})
const eyes=[-1,1].map(s=>({center:[s*27.967,-.58,-3.62],radius:15.7468}))
const aspects=[390/844,1,16/10,21/9]
function near(a,b,tolerance=1e-8){
  assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
}
function studio(width,height){
  const camera=new PerspectiveCamera(23,width/height,1,2500)
  const controls={object:camera,target:new Vector3(3,-28,-48)}
  camera.position.set(312,-81,430)
  camera.lookAt(controls.target)
  camera.updateMatrixWorld()
  return {c:{focal:23},controls,canvas:{clientWidth:width,clientHeight:height,
    getBoundingClientRect:()=>({width,height,left:0,top:0})}}
}

test('Plan-séquence · l’œil 5.15 reste frontal à la même échelle sur les deux côtés',()=>{
  for(const aspect of aspects)for(const side of [-1,1]){
    const lab=studio(aspect*900,900)
    const shot=sequenceCamera(0,aspect,eyes,side)
    const camera=lab.controls.object
    projectCamera(lab,shot)
    const eye=eyes[side<0?0:1],span=Math.max(39.5,20*aspect)
    const centre=new Vector3(eye.center[0],eye.center[1],shot.z).project(camera)
    near(centre.x,-1.4*side/span)
    near(centre.y,-3.5*aspect/span)
    near(camera.projectionMatrix.elements[0]*span/2,1200)
    assert.equal(camera.view,null)
    assert.deepEqual(shot,sequenceCamera(1,aspect,eyes,side))
  }
})

test('Plan-séquence · premier clignement complet avant tout mouvement de caméra',()=>{
  const engine=new Presence()
  const at=t=>sampleSequence(t,1.6,eyes,base)
  const initial=at(0)
  for(const t of [.008,.012,.018,.027,.035,.04]){
    const {camera,pose}=at(t)
    assert.deepEqual(camera,initial.camera)
    const {left,right}=sampleGaze(engine,pose,0)
    assert.equal(left.blink,right.blink)
    if(t===.018)assert.equal(left.blink,1)
    else if(t===.012||t===.027)near(left.blink,.5)
    else assert.equal(left.blink,0)
  }
  assert.deepEqual(at(.035),initial)
  assert.ok(at(.06).camera.h>initial.camera.h)
  assert.deepEqual(at(1),initial)
})

test('Plan-séquence · étapes réversibles, sans dépassement ni rupture de vitesse',()=>{
  for(const aspect of aspects){
    const lens=t=>sequenceCamera(t,aspect,eyes)
    for(const [t,id] of sequenceStops){
      const a=lens(t-1e-7),b=lens(t),c=lens(t+1e-7)
      for(const field of ['x','y','z','distance','h']){
        near(b[field],composition(id,aspect,eyes)[field])
        near((c[field]-b[field])*1e7,(b[field]-a[field])*1e7,.04)
      }
    }
    let previous=lens(0)
    for(let i=1;i<=2000;i++){
      const t=i/2000,now=lens(t)
      const direction=t<.55?1:-1
      assert.ok(direction*(now.h-previous.h)>=-1e-9)
      assert.ok(direction*(now.distance-previous.distance)<=1e-9)
      previous=now
    }
  }
})

test('Plan-séquence · regard compensé en rotation et enveloppes de sourire et clignement',()=>{
  const rig=new Presence(),rad=Math.PI/180
  const p=t=>sampleSequence(t,1.6,eyes,base)
  assert.deepEqual(p(0),p(1))
  assert.ok(p(.18).pose.blink>.99)
  assert.ok(p(.68).pose.smile>.8)
  for(const t of [.54,.645]){
    const {pose,camera}=p(t)
    const frame=sampleGaze(rig,pose,0)
    assert.ok(Math.abs(pose.headYaw)>10)
    const q=new Quaternion().setFromEuler(new Euler(-pose.headPitch*rad,pose.headYaw*rad,pose.headRoll*rad,'YXZ'))
    const pivot=new Vector3(0,-14,-44)
    const lens=new Vector3(camera.x,camera.y,camera.z+camera.distance)
    for(const [index,eye] of [frame.left,frame.right].entries()){
      const origin=new Vector3().fromArray(eyes[index].center).sub(pivot).applyQuaternion(q).add(pivot)
      const aim=lens.clone().sub(origin)
      const a=eye.x*28*rad,b=eye.y*20*rad
      const ray=new Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).applyQuaternion(q)
      assert.ok(ray.angleTo(aim)<.6*rad)
    }
  }
  for(let i=0;i<=1000;i++){
    const {pose}=p(i/1000)
    assert.equal(pose.mode,base.mode)
    assert.equal(pose.azimuth,base.azimuth)
    assert.equal(pose.referenceLight,base.referenceLight)
    assert.ok(Math.abs(pose.x)<=1&&Math.abs(pose.y)<=1)
    assert.ok(pose.blink>=0&&pose.blink<=1&&pose.near>=0&&pose.near<=1)
  }
  assert.equal(rig.seq,0)
})

test('Plan-séquence · le maillage rejoint le même instant après une lecture en sens inverse',()=>{
  const rig=createRig(JSON.parse(readFileSync('assets/head.json','utf8')))
  const engine=new Presence()
  const at=t=>{
    const {pose}=sampleSequence(t,1.6,rig.eyes,base)
    return rig.pose(pose,sampleGaze(engine,pose,0)).positions.slice()
  }
  const initial=rig.pose(base,sampleGaze(engine,base,0)).positions.slice()
  assert.deepEqual(at(0),initial)
  const smile=at(.648)
  at(.8)
  at(.18)
  assert.deepEqual(at(.648),smile)
  assert.deepEqual(at(1),initial)
  assert.equal(engine.seq,0)
})

test('Cadrages · retour à la projection de l’atelier sans déplacement au changement de surface',()=>{
  for(const [width,height,w,h] of [[1055,900,1440,900],[390,490,390,844]]){
    const lab=studio(width,height)
    const camera=lab.controls.object
    const saved=readCamera(lab)
    const sample=()=>{
      const point=new Vector3(23,14,9).project(camera)
      return [(1+point.x)*lab.canvas.clientWidth/2,(1-point.y)*lab.canvas.clientHeight/2]
    }
    const original=sample()
    const first=fitViewport(saved,lab.canvas.getBoundingClientRect(),{width:w,height:h,left:0,top:0})
    Object.assign(lab.canvas,{clientWidth:w,clientHeight:h})
    projectCamera(lab,first)
    sample().forEach((value,i)=>near(value,original[i]))
    const to=composition('pair',w/h,eyes)
    const mid=mixShots(first,to,.5)
    near(mid.h,Math.sqrt(first.h*to.h))
    projectCamera(lab,mid)
    projectCamera(lab,to)
    assert.equal(camera.view,null)
    Object.assign(lab.canvas,{clientWidth:width,clientHeight:height})
    projectCamera(lab,saved)
    assert.equal(lab.controls.object,camera)
    assert.equal(camera.zoom,saved.zoom)
    assert.equal(camera.near,1)
    assert.deepEqual(camera.position,saved.position)
    sample().forEach((value,i)=>near(value,original[i]))
  }
})
