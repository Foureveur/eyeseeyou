import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {profiles,readCharacter} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {broadSmile,sampleSmile} from '../src/smile-cycle.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence(),ring=oralBorder(data.tri)
const raw=readFileSync('assets/atlas.bin')
attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
function pose(options){
  const c={...profiles.Nova,...options,mode:'muscle'}
  const frame=motor.snapshot(c)
  const {positions:p}=rig.pose(c,frame)
  return p.slice()
}
const delta=(a,b,id,axis=1)=>a[3*id+axis]-b[3*id+axis]

test('Sourire large · les flancs se tendent et la pointe pivote sans déplacer les attaches',()=>{
  for(const [name,base] of Object.entries(profiles)){
    const c={...base,...broadSmile},p=pose(c)
    const free=pose({...c,lowerFan:0}),flat=pose({...c,lipPitch:0})
    // Two neighbouring material samples on the lower bank and the margin.
    assert.ok(delta(p,free,13573)-delta(p,free,ring[72])>.8,name)
    assert.ok(delta(p,flat,ring[40])>1.3,name)
    for(const i of [52,84,116]){
      for(const q of [flat,free]){
        for(let d=0;d<3;d++)assert.ok(Math.abs(delta(p,q,ring[i],d))<.05,name)
      }
    }
  }
})

test('Profil · le corps de la lèvre recule et se soulève au sommet',()=>{
  const c={...profiles.Nova,...broadSmile}
  const p=pose(c),free=pose({...c,lowerRecoil:0})
  assert.ok(delta(p,free,495,2)<-2.5)
  assert.ok(delta(p,free,495)>.6)
  // The dry contour must continue behind the crest without a second bulge.
  const contour=[494,513,495,496,9641,492,47028,1720,491]
  for(let n=1;n<contour.length;n++){
    const i=contour[n-1]*3,j=contour[n]*3
    assert.ok(p[i+2]>p[j+2]&&p[i+1]>p[j+1])
  }
  const at=t=>pose({...c,...sampleSmile(c,t)})
  assert.deepEqual(at(0),at(1))
})

test('Traction · aucun saut à zéro ni intervention au repos, en parole ou en morsure',()=>{
  const extra={lipPitch:1.55,lowerFan:1.9,lowerRecoil:1.7,toothSize:1.24}
  assert.deepEqual(readCharacter(extra),extra)
  for(const patch of [{},{mouthOpen:.6,part:.5,jawOpen:.4},{...broadSmile,lipBite:1}]){
    assert.deepEqual(pose(patch),pose({...patch,lipPitch:0,lowerRecoil:0,lowerFan:0}))
  }
  const zero=pose({...broadSmile,lipTension:0}),tiny=pose({...broadSmile,lipTension:.00001})
  for(const id of [495,496,13573,ring[72],ring[40]]){
    for(let d=0;d<3;d++)assert.ok(Math.abs(delta(zero,tiny,id,d))<.001)
  }
})

test('Les couronnes antérieures changent de taille, les molaires restent en place',()=>{
  const tooth=name=>rig.groups.find(g=>g.mesh.name===name).rest.slice()
  const width=a=>{
    const xs=a.filter((_,k)=>k%3===0)
    return Math.max(...xs)-Math.min(...xs)
  }
  for(const base of Object.values(profiles)){
    pose({...base,toothSize:1})
    const inc=tooth('Upper medial incisor.l'),mol=tooth('Lower first molar tooth.r')
    pose(base)
    assert.ok(Math.abs(width(tooth('Upper medial incisor.l'))/width(inc)-.94)<.005)
    assert.deepEqual(tooth('Lower first molar tooth.r'),mol)
    pose({...base,toothSize:1})
    assert.deepEqual(tooth('Upper medial incisor.l'),inc)
  }
})
