import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {broadSmile} from '../src/smile-cycle.js'
import {upperEdge,lowerEdge} from '../src/mouth.js'

test('Dents · la pénombre suit les deux lèvres, conserve les surfaces et se désactive',()=>{
  const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
  const raw=readFileSync('assets/atlas.bin')
  const update=attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
  const frame=new Presence().snapshot(defaults)
  function pose(patch){
    const c={...defaults,...broadSmile,mode:'skin',...patch}
    const {positions:p,changed}=rig.pose(c,frame)
    update(c,changed,frame,rig.eyes,p,rig.tissue.fat)
    return p
  }
  pose({oralFinish:'classic'})
  const teeth=rig.groups.filter(g=>g.layer==='teeth')
  const original=teeth.map(g=>g.attr.array.slice())
  const p=pose({oralFinish:'detail'})
  const active=teeth[0].mesh.material
  const samples=active.uniforms.edgeSamples.value
  assert.ok(samples.every(Number.isFinite))
  for(const [i,g] of teeth.entries()){
    assert.equal(g.mesh.material,active)
    assert.notEqual(active,g.enamel)
    assert.deepEqual(original[i],g.attr.array)
  }
  const gap=()=>samples[48]-samples[50]
  assert.ok(gap()>3)
  for(const [k,id] of [[48,upperEdge],[50,lowerEdge]]){
    assert.ok(Math.abs(samples[k]-p[id*3+1])<.001)
    assert.ok(Math.abs(samples[k+1]-p[id*3+2])<.001)
  }
  pose({oralFinish:'detail',smile:0,cheek:0,part:0,mouthOpen:0})
  assert.ok(gap()<1)
  pose({oralFinish:'classic'})
  for(const g of teeth)assert.equal(g.mesh.material,g.enamel)
})
