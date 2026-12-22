import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createRig} from '../src/rig.js'
import {profiles,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {jawPose} from '../src/jaw.js'
import {sampleSmile} from '../src/smile-cycle.js'
import {lowerEdge,upperEdge} from '../src/mouth.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,
  raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const part=name=>rig.groups.find(g=>g.mesh.name===name).attr.array.slice()
function pose(profile,patch={}){
  const c={...profile,...patch,mode:'split'}
  const frame=motor.snapshot(c)
  const {positions,changed}=rig.pose(c,frame)
  update(c,changed,frame,rig.eyes,positions)
  return positions.slice()
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const lower='Lower medial incisor.l',upper='Upper medial incisor.l'
test('la mandibule et les dents du bas partagent un mouvement rigide, les dents du haut restent fixes',()=>{
  for(const cfg of [profiles.Nova,profiles.Eliott]){
    const bare=pose(cfg)
    const a=part('Mandible'),b=part(lower),top=part(upper)
    const open=pose(cfg,{jawOpen:.8})
    const after=part('Mandible'),bottom=part(lower)
    assert.deepEqual(top,part(upper))
    assert.ok(open[3*lowerEdge+1]<bare[3*lowerEdge+1]-5)
    // At rest the lower lip presses slightly on the upper one. Once
    // released, the upper edge must no longer follow the opening jaw.
    const delta=bare[3*upperEdge+1]-open[3*upperEdge+1]
    assert.ok(delta>0&&delta<1, String(delta))
    const released=pose(cfg,{jawOpen:.48})
    assert.ok(Math.abs(released[3*upperEdge+1]-open[3*upperEdge+1])<1e-4)
    for(let i=0;i<a.length;i+=72){
      assert.ok(Math.abs(dist(a.subarray(i),b)-dist(after.subarray(i),bottom))<.00005)
    }
    assert.ok(dist(bottom,b)>5)
    assert.deepEqual(pose(cfg),bare)
    assert.deepEqual(a,part('Mandible'))
    assert.deepEqual(b,part(lower))
  }
})
test('suivi à zéro, réglage manuel et glissement agissent séparément',()=>{
  const cfg={...profiles.Nova,...frankSmile,jawFollow:0}
  assert.equal(jawPose(cfg).angle,0)
  const fixed=pose(cfg)
  const jaw=part('Mandible')
  const moving=pose(cfg,{jawFollow:1})
  assert.notDeepEqual(jaw,part('Mandible'))
  assert.ok(moving[3*lowerEdge+1]<fixed[3*lowerEdge+1]-2)
  pose(cfg,{jawOpen:.35,jawSlide:0})
  const noSlide=part(lower)
  pose(cfg,{jawOpen:.35,jawSlide:1})
  assert.ok(part(lower)[2]>noSlide[2])
})
test('la compression réagit sur les deux joues, sans déformation persistante au repos',()=>{
  for(const cfg of Object.values(profiles)){
    const start=pose(cfg)
    assert.deepEqual(pose(cfg,{cheekCompression:0}),start)
    const flat=pose(cfg,{...frankSmile,cheekCompression:0})
    const raised=pose(cfg,frankSmile)
    const sides=new Set()
    for(let k=0;k<flat.length;k+=3){
      const dz=Math.abs(flat[k+2]-raised[k+2])
      if(dz>.1)sides.add(Math.sign(flat[k]))
      if(flat[k+1]>-17)assert.equal(dz,0)
    }
    assert.equal(sides.size,2)
    const target={...cfg,...frankSmile}
    for(const phase of [.2,.7,1])pose(cfg,sampleSmile(target,phase))
    assert.deepEqual(pose(cfg),start)
    assert.deepEqual(pose(cfg,frankSmile),raised)
  }
})
test('le recalage des incisives est réversible au changement de modèle',()=>{
  pose(profiles.Eliott,{toothLength:-1,toothVariation:1})
  const short=part(upper)
  pose(profiles.Eliott,{toothLength:1,toothVariation:1})
  assert.notDeepEqual(short,part(upper))
  pose(profiles.Nova)
  pose(profiles.Eliott,{toothLength:-1,toothVariation:1})
  assert.deepEqual(part(upper),short)
})
