import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {makeHair} from '../src/hair.js'
import {groomDefaults} from '../src/scalp.js'
import {browCurve,browGuide} from '../src/brow-shape.js'
import {defaults as reference} from '../src/ref515/src/config.js'
import {browProfile,headX,tailX} from '../src/ref515/src/render/brow.js'

const classic={...defaults,...groomDefaults}
const natural={...classic,originEye:true,spacing:56,canthusWrap:0,canthusTilt:0,opening:0,browDensity:.78}
const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const pose=c=>rig.pose(c,new Presence().snapshot(c)).positions.slice()
const nova=pose(classic),rest=pose(natural)
const group=new T.Group(),update=makeHair(T,group,data,rest)
const brows=()=>group.getObjectByName('Sourcils')
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} / ${y}`)

test('Naturel · le tracé 3D reprend les deux arcs 5.15 et leurs tangentes indépendantes',()=>{
  const sculpt515={browHeightR:16.5,browPeak:3.74,browHead:.47,browArchR:2.65,
    browTailR:-.43,browPeakOut:.13,browPeakIn:-.2,browOutSlopeR:.11,browInSlopeR:.11}
  update(nova,classic)
  for(const c of [natural,{...natural,sculpt515}]){
    update(rest,c)
    for(const s of [-1,1]){
      const source=browProfile({...reference,...c.sculpt515},s)
      const curve=browCurve(rest,c,s)
      const expected=x=>source.column(x).y-.58+.1*s
      for(let j=0;j<=96;j++)near(curve.height(j/96),expected(headX+(tailX-headX)*j/96))
      const guide=browGuide(rest,c,s)
      for(const [j,x] of [headX,source.arc[0],tailX].entries()){
        near(guide.anchors[j][0],s*(28+x))
        near(guide.anchors[j][1],expected(x))
        near(guide.anchors[j][2],guide.path[24*j][2])
      }
    }
  }
})

test('Naturel · la densité et le zoom conservent les mêmes brins ancrés à la peau',()=>{
  update(rest,natural)
  const mesh=brows(),{geometry,material}=mesh
  const {fibre,position}=geometry.attributes
  const xyz=position.array.slice()
  assert.equal(position.count,2237*14)
  assert.ok(fibre.array.every(Number.isFinite))
  assert.ok(material.transparent&&material.depthTest&&!material.depthWrite)
  for(let i=0;i<position.count;i+=14){
    assert.equal(fibre.getY(i),0)
    assert.equal(fibre.getY(i+12),0)
    assert.ok(fibre.getY(i+6)>0&&fibre.getY(i+6)<.10)
    assert.ok(fibre.getZ(i)>.04&&fibre.getZ(i)<.69)
  }
  update(rest,{...natural,browDensity:0})
  assert.equal(mesh.visible,false)
  update(rest,{...natural,browDensity:.2},false)
  assert.equal(mesh.visible,true)
  assert.deepEqual(material.uniforms.finishBrow.value.toArray(),[.2,0])
  for(const height of [256,1920,8192]){
    mesh.onBeforeRender({getCurrentViewport:v=>v.set(0,0,800,height)})
    assert.equal(material.uniforms.viewportHeight.value,height)
    assert.equal(brows().geometry,geometry)
    assert.deepEqual(position.array,xyz)
  }
  update(rest,{...natural,sculpt515:{knot0Y:.4,knot2AXR:.8}})
  assert.equal(brows().geometry,geometry)
  const frown={...natural,frown:1}
  update(pose(frown),frown)
  assert.equal(brows().geometry,geometry)
  assert.ok(position.array.every(Number.isFinite))
  assert.ok(position.array.some((x,i)=>Math.abs(x-xyz[i])>.5))
  update(rest,natural)
  assert.deepEqual(position.array,xyz)
})

test('Naturel · modifier une poignée préserve les mèches opposées et le retour depuis Nova',()=>{
  update(rest,natural)
  const xyz=brows().geometry.attributes.position.array.slice()
  const next={...natural,browPeakAngleL:19,browInnerReachL:-10,browTailYL:-1.3}
  update(rest,next)
  const moved=brows().geometry.attributes.position.array
  assert.equal(moved.length,xyz.length)
  let changed=false
  for(let i=0;i<xyz.length;i+=3){
    if(xyz[i]>0)assert.deepEqual(moved.subarray(i,i+3),xyz.subarray(i,i+3))
    else if(Math.abs(xyz[i+1]-moved[i+1])>.1)changed=true
  }
  assert.ok(changed)
  update(nova,classic)
  assert.ok(brows().material.isMeshStandardMaterial)
  update(rest,natural)
  assert.deepEqual(brows().geometry.attributes.position.array,xyz)
  assert.equal(group.children.filter(x=>x.name==='Sourcils').length,1)
})
