import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {makeHair} from '../src/hair.js'
import {groomDefaults} from '../src/scalp.js'
import {lashes} from '../src/ref515/src/render/follicles.js'
import {defaults as reference} from '../src/ref515/src/config.js'
import {outline} from '../src/ref515/src/render/contour.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const head=new T.Group(),group=new T.Group()
head.add(group)
const sphere=new T.SphereGeometry(1,96,64)
for(const eye of rig.eyes)eye.mesh=new T.Mesh(sphere)
const c={...defaults,...groomDefaults,originEye:true,spacing:56,canthusWrap:0,canthusTilt:0,
  opening:0,azimuth:-32,referenceLight:26}
const engine=new Presence()
const rest=rig.pose(c,engine.snapshot(c)).positions.slice()
const cook=makeHair(T,group,data,rest,rig.eyes)
function pose(values={}){
  const cfg={...c,...values},frame=engine.snapshot(cfg)
  const p=rig.pose(cfg,frame).positions
  cook(p,cfg,true,frame)
  const hair=group.getObjectByName('Cils'),shadow=hair.getObjectByName('Pénombre des cils')
  const [a,b,lid]=shadow.children
  const uniforms=lid.material.uniforms
  return {hair,frame,shadow,a,b,lid,uniforms,atlas:uniforms.attenuation.value.image.data}
}

test('Cils · les 474 follicules 5.15 restent groupés sur leurs propres paupières',()=>{
  const {hair,frame}=pose()
  const ref=lashes(),n=ref.length/16,step=hair.geometry.attributes.position.count/(n*2)
  const {position,strand}=hair.geometry.attributes
  assert.equal(2*n,474)
  assert.equal(step,30)
  for(const [side,s] of [1,-1].entries()){
    const shape=outline(reference,frame,s)
    let error=0
    for(let i=0;i<n;i++){
      const k=8*(i+(1-side)*n),t=ref[k],row=ref[k+1],dir=ref[k+3],top=dir>0
      const start=(side*n+i)*step,end=start+step-1
      const ideal=shape.at(t)
      const u=Math.min(1,Math.max(0,(Math.abs(t)-.35)/.68))
      const dist=reference.lidThickness*(top?.39:.77)*(1-.52*u*u*(3-2*u))
      const y=(top?ideal.up:ideal.low)-.58+dir*Math.max(.06,dist+row*(top?1:1.67))
      assert.ok(Math.abs(position.getX(start)-ideal.x)<.001)
      error+=Math.abs(position.getY(start)-y)
      assert.equal(strand.getW(start),0)
      assert.equal(strand.getZ(end),0)
      assert.ok(Math.abs(position.getZ(end)-position.getZ(start)-.77*ref[k+4])<.001)
    }
    assert.ok(error/n<.12)
  }
})

test('Pénombre · la lumière suit les fibres en 3D et atteint la peau au clignement',()=>{
  const {a,b,lid,hair,atlas}=pose()
  assert.equal(a.geometry.attributes.position,sphere.attributes.position)
  assert.equal(b.geometry.index,sphere.index)
  assert.ok(a.material.depthTest&&!a.material.depthWrite)
  assert.ok(a.renderOrder<hair.renderOrder)
  assert.ok(!lid.visible&&atlas.some(v=>v>0))
  const original=atlas.slice()
  const half=pose({blink:.5})
  assert.notDeepEqual(half.atlas,original)
  assert.equal(half.hair,hair)
  const closed=pose({blink:1})
  assert.ok(closed.lid.visible)
  assert.ok(closed.lid.geometry.attributes.position.array.every(Number.isFinite))
  assert.deepEqual(closed.uniforms.closed.value.toArray(),[1,1])
  assert.notDeepEqual(closed.atlas,original)
  const contact=closed.lid.geometry.attributes.position.array.slice()
  pose({blink:.89})
  assert.notDeepEqual(lid.geometry.attributes.position.array,contact)
  assert.deepEqual(pose().atlas,original)
})

test('Pénombre · le zoom préserve la projection, la pose et la lampe la déplacent',()=>{
  const {hair,uniforms,atlas,shadow}=pose()
  const original=atlas.slice(),positions=hair.geometry.attributes.position.array.slice()
  for(const h of [260,2048])hair.onBeforeRender({getCurrentViewport:v=>v.set(0,0,1200,h)})
  assert.deepEqual(atlas,original)
  head.rotation.y=.3
  assert.notDeepEqual(pose().atlas,original)
  head.rotation.y=0
  assert.notDeepEqual(pose({azimuth:32}).atlas,original)
  assert.ok(uniforms.shift.value.x>0)
  assert.deepEqual(hair.geometry.attributes.position.array,positions)
  assert.equal(pose({lashDensity:0}).hair.visible,false)
  assert.equal(pose({lashLength:0}).hair.visible,false)
  pose({originEye:false})
  assert.equal(shadow.visible,false)
  assert.deepEqual(pose().atlas,original)
  assert.equal(shadow.visible,true)
})

test('Cils · chaque paupière commande sa propre émergence et sa pénombre',()=>{
  const {hair,uniforms}=pose()
  const half=engine.snapshot({...c,blink:.5}),closed=engine.snapshot({...c,blink:1})
  const frame={...half,right:closed.right}
  cook(rig.pose(c,frame).positions,c,true,frame)
  assert.deepEqual(hair.material.uniforms.rolling.value.toArray(),[1,0])
  // The mesh banks are ordered anatomical left (+X) first.
  assert.deepEqual(uniforms.closed.value.toArray(),[1,0])
  pose()
  assert.deepEqual(hair.material.uniforms.rolling.value.toArray(),[0,0])
  assert.deepEqual(uniforms.closed.value.toArray(),[0,0])
})
