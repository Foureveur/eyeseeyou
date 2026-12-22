import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createGingiva} from '../src/gingiva.js'
import {jawPose} from '../src/jaw.js'
import {oralBorder} from '../src/lining.js'
import {makeEye} from '../src/optics/eye.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {createRig} from '../src/rig.js'
import {brightSmile,broadSmile,sampleSmile} from '../src/smile-cycle.js'
import {measure} from '../scripts/mesure-commissures.mjs'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence(),ring=oralBorder(data.tri)
const pose=c=>rig.pose(c,motor.snapshot(c))
function rim(c){
  const {positions:p}=pose(c)
  return {...measure(p,ring),top:p[3*ring[0]+1],bottom:p[3*ring[ring.length/2]+1]}
}

test('Éclat · la pointe de chaque commissure se relève indépendamment et la lèvre basse s’étire',()=>{
  for(const [name,base] of Object.entries(profiles)){
    const c={...base,...brightSmile},full=rim(c),straight=rim({...c,lowerArc:0})
    for(const [key,side,other] of [['cornerRiseLeft','left','right'],['cornerRiseRight','right','left']]){
      const one=rim({...c,[key]:0})
      assert.ok(full[side]-one[side]>1.5,name)
      assert.ok(Math.abs(full[other]-one[other])<.01,name)
    }
    assert.ok(full.span-straight.span>2.5,name)
    assert.ok(full.bottom-straight.bottom>1,name)
    assert.ok(Math.abs(full.top-straight.top)<.05,name)
    const closed={...c,mouthOpen:0,part:0,lipSeal:1}
    assert.deepEqual(rim(closed),rim({...closed,lowerArc:0}))
  }
})

test('Éclat · la fermeture ne neutralise ni la commande de mâchoire ni le retour au repos',()=>{
  for(const [name,base] of Object.entries(profiles)){
    const c={...base,...brightSmile}
    const at=t=>rim({...c,...sampleSmile(c,t)})
    const rest=rim(base),full=at(.46)
    assert.ok(jawPose(c).angle<.12*jawPose({...base,...broadSmile}).angle,name)
    assert.ok(full.top-full.bottom>7,name)
    const large=rim({...base,...broadSmile})
    assert.ok(full.bottom-large.bottom>1.25,name+' · la lèvre suit la mandibule')
    const opened=rim({...c,jawOpen:.3})
    assert.ok(full.bottom-opened.bottom>2.5,name)
    assert.ok(Math.abs(full.top-opened.top)<.05,name)
    assert.deepEqual(at(1),rest)
    assert.deepEqual(at(.46),full)
    assert.deepEqual(at(0),rest)
  }
})

test('la découpe gingivale suit les deux arcades, laisse leur base fixe et ne déplace aucune dent',()=>{
  const raw=readFileSync('assets/atlas.bin')
  attachAtlas(THREE,new THREE.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
  const gum=createGingiva(THREE,rig.groups,new THREE.MeshStandardMaterial())
  const sample=gumScallop=>{
    const c={...profiles.Nova,gumScallop}
    gum.update(c,pose(c).changed)
    return [gum.upper,gum.lower].map(m=>m.geometry.attributes.position.array.slice())
  }
  const flat=sample(0)
  const teeth=rig.groups.filter(g=>g.layer==='teeth'),saved=teeth.map(g=>g.rest.slice())
  const curved=sample(1)
  for(const [i,p] of curved.entries()){
    const offsets=[]
    for(let j=1;j<p.length;j+=3)offsets.push((i?-1:1)*(flat[i][j]-p[j]))
    assert.ok(Math.min(...offsets)>-.001)
    assert.ok(offsets.filter(v=>v>1).length>20)
    assert.ok(offsets.filter(v=>v<.001).length>20)
    assert.ok(p.every(Number.isFinite))
  }
  assert.deepEqual(teeth.map(g=>g.rest),saved)
  assert.deepEqual(sample(0),flat)
})

test('cornée · les réglages extrêmes restent dans le profil et les uniformes gardent des valeurs finies',()=>{
  const iris=new THREE.Texture(),studio=new THREE.Texture()
  const a=makeEye(THREE,-1,iris,studio),b=makeEye(THREE,1,iris)
  const optics=Object.freeze({chamber:42,volume:-5,environment:10})
  const read=eye=>eye.uniforms.opticsLab.value.toArray()
  try{
    a.pose({optics})
    b.pose({optics})
    assert.deepEqual(read(a),[1,7,0,3])
    assert.deepEqual(read(b),[1,7,0,0])
    a.pose({optics:{corneaModel:'classic',chamber:NaN,volume:Infinity,environment:0}})
    assert.deepEqual(read(a),[0,4.7,1,0])
    a.pose({})
    assert.deepEqual(read(a),[1,4.7,1,1])
  }finally{a.dispose();b.dispose();iris.dispose();studio.dispose()}
})
