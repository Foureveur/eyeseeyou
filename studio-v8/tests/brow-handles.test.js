import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as THREE from 'three'
import {createRig,defaults} from '../src/rig.js'
import {readCharacter} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {makeHair} from '../src/hair.js'
import {groomDefaults} from '../src/scalp.js'
import {browCurve,browGuide,browControls,browTangentPatch} from '../src/brow-shape.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const rest=rig.pose(defaults,frame).positions.slice()
const group=new THREE.Group(),update=makeHair(THREE,group,data)
const cfg={...defaults,...groomDefaults}
const geom=(name='Sourcils')=>group.getObjectByName(name).geometry
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' / '+b)
const keys=browControls.map(([k])=>k).filter(k=>/Angle|Reach/.test(k))

test('Sourcils · les douze commandes supportent les valeurs hors curseur et les fiches V6',()=>{
  assert.equal(keys.length,12)
  const overrides=Object.fromEntries(keys.map((k,j)=>[k,j%2?78.125:-62.5]))
  assert.deepEqual(readCharacter(JSON.parse(JSON.stringify(overrides))),overrides)
  const legacy={...cfg}
  for(const key of keys)delete legacy[key]
  update(rest,legacy)
  // Captured before introducing the handle controls, on the same HM08 mesh.
  const buffer=geom().attributes.position.array.slice()
  assert.equal(createHash('sha256').update(buffer).digest('hex'),
    '5d8113d419234e3c094dc9fb2ef36601a420e5ce82d62ac3ded090c2d3940356')
  update(rest,cfg)
  assert.deepEqual(geom().attributes.position.array,buffer)
})

test('Sourcils · chaque tangente déforme les fibres du bon côté et suit la surface sans déplacer les ancres',()=>{
  update(rest,cfg)
  const full=geom().attributes.position.array.slice()
  const lashes=geom('Cils').attributes.position.array.slice()
  for(const key of keys){
    const side=key.endsWith('L')?-1:1
    update(rest,cfg)
    const before=browGuide(rest,cfg,side)
    const params={...cfg,[key]:key.includes('Reach')?-40:10}
    update(rest,params)
    const after=browGuide(rest,params,side)
    assert.deepEqual(after.anchors,before.anchors)
    assert.equal(after.path.length,49)
    assert.notDeepEqual(after.path,before.path,key)
    after.anchors.forEach((point,i)=>point.forEach((x,j)=>near(x,after.path[i*24][j])))
    const next=geom().attributes.position.array
    const from=side<0?0:full.length/2,to=from+full.length/2
    assert.equal(next.length,full.length)
    assert.ok(next.some((v,i)=>Math.abs(v-full[i])>.015),key)
    assert.deepEqual(next.subarray(from,to),full.subarray(from,to))
    assert.deepEqual(geom('Cils').attributes.position.array,lashes)
    update(rest,cfg)
    assert.deepEqual(geom().attributes.position.array,full)
  }
})

test('Sourcils · chaque poignée se retrouve à la position tirée, avec une tangente commune au sommet',()=>{
  for(const side of [-1,1]){
    const curve=browCurve(rest,cfg,side)
    for(const [i,arm] of curve.handles.entries()){
      const patch=browTangentPatch(arm,side,-.5*side*arm.dir,.8)
      const {height,handles,x0,x1,split}=browCurve(rest,{...cfg,...patch},side)
      const moved=handles[i]
      near(moved.dx,arm.dx-.5)
      near((moved.dy-arm.dy)*arm.dir,.8)
      const t=[0,split,split,1][i],step=arm.dir*1e-7
      near((height(t+step)-height(t))/step/(x1-x0),moved.dy/moved.dx,.0002)
      near(handles[1].dy/handles[1].dx,handles[2].dy/handles[2].dx)
    }
  }
})

test('Sourcils · une tangente persiste pendant le froncement et revient sans dérive',()=>{
  const c={...cfg,browPeakAngleR:-18,browInnerReachR:-32}
  update(rest,c)
  const neutral=browGuide(rest,c,1),mesh=geom()
  const pose=rig.pose({...c,frown:1},frame).positions
  update(pose,c)
  const bent=browGuide(pose,c,1)
  assert.deepEqual(bent.handles,neutral.handles)
  assert.notDeepEqual(bent.path,neutral.path)
  assert.equal(geom(),mesh)
  update(rest,c)
  assert.deepEqual(browGuide(rest,c,1),neutral)
})
