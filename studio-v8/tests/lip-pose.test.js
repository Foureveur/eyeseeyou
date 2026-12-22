import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,identity} from '../src/rig.js'
import {profiles,readCharacter,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {oralBorder} from '../src/lining.js'
import {lipDefaults,lipIds,lipKeys} from '../src/lip-pose.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const pose=(c,gesture={})=>rig.pose({...c,...gesture},motor.snapshot(c)).positions.slice()
const {Nova}=profiles,base=pose(Nova),rim=oralBorder(data.tri)
const shift=(p,i,d=1)=>p[3*i+d]-base[3*i+d]
const y=(p,id)=>shift(p,lipIds[id])

test('Lèvres · les points suivent la surface extérieure et les commandes restent hors fiche',()=>{
  const visible=new Set(data.tri)
  for(const [key,i] of Object.entries(lipIds)){
    assert.ok(visible.has(i)&&base[3*i+2]>26,key)
    assert.ok(key.startsWith('lipUpper')?base[3*i+1]>-58:base[3*i+1]<-61,key)
  }
  for(const k of lipKeys)assert.ok(!(k in identity)&&!(k in Nova))
  assert.deepEqual(readCharacter({...Nova,...lipDefaults,lipAdvance:4}),readCharacter(Nova))
})

test('Lèvres · les deux centres se soulèvent, glissent ou s’abaissent séparément',()=>{
  const upper=pose(Nova,{lipUpperY:4}),lower=pose(Nova,{lipLowerY:-5})
  assert.ok(y(upper,'lipUpper')>3.5&&Math.abs(y(upper,'lipLower'))<.5)
  assert.ok(y(lower,'lipLower')< -4.5&&Math.abs(y(lower,'lipUpper'))<.5)
  const slide=pose(Nova,{lipUpperX:2,lipLowerX:-2})
  assert.ok(shift(slide,lipIds.lipUpper,0)>1.9)
  assert.ok(shift(slide,lipIds.lipLower,0)<-1.9)
})

test('Lèvres · les tiers restent latéralisés, sans marche sur la ligne médiane',()=>{
  for(const bank of ['lipUpper','lipLower'])for(const side of ['L','R']){
    const k=bank+side,other=bank+(side==='L'?'R':'L')
    const s=bank==='lipUpper'?1:-1
    const p=pose(Nova,{[k]:s*2.5})
    assert.ok(y(p,k)*s>2)
    assert.ok(Math.abs(y(p,other))<.1)
    const mid=bank==='lipUpper'?0:84
    const at=i=>shift(p,rim[(mid+i+rim.length)%rim.length])
    assert.ok(Math.abs(at(1)+at(-1)-2*at(0))<.16,k)
  }
})

test('Lèvres · les angles modifient la pente en sens contraires à translation nulle',()=>{
  const p=pose(Nova,{cornerLTilt:32,cornerRTilt:-25})
  const slope=(a,b,c)=>shift(p,rim[a])-.5*(shift(p,rim[b])+shift(p,rim[c]))
  assert.ok(slope(116,136,96)>2.5)
  assert.ok(slope(52,32,72)<-1.8)
  for(const k of rig.cornerIds)assert.equal(shift(p,k,0),0)
})

test('Lèvres · projection de profil globale ou sélective, sans déplacer le nez',()=>{
  const front=pose(Nova,{lipAdvance:5})
  for(const k of ['lipUpper','lipLower']){
    const p=pose(Nova,{[k+'Z']:3}),other=k==='lipUpper'?'lipLower':'lipUpper'
    assert.ok(shift(front,lipIds[k],2)>4.95)
    assert.ok(shift(p,lipIds[k],2)>2.9)
    assert.equal(shift(p,lipIds[other],2),0)
  }
  // Check the nose itself and allow small transmitted strain in the
  // adjacent mobile cheek, which reaches the same height as the alae.
  for(let i=0;i<base.length;i+=3){
    const nose=rig.nostrils.depth[i/3]>0||(Math.abs(base[i])<14&&base[i+1]>-39)
    if(nose)assert.deepEqual(front.slice(i,i+3),base.slice(i,i+3))
    if(base[i+1]>-39)assert.ok(Math.hypot(...[0,1,2].map(d=>front[i+d]-base[i+d]))<.03)
  }
})

test('Lèvres · le premier chargement en pose ne déforme pas le repos des quatre profils',()=>{
  const gesture={lipUpperY:3,lipLowerR:-2,lipAdvance:3,cornerLTilt:23,cornerLX:-2}
  const dummy=createRig(JSON.parse(readFileSync('assets/head.json')))
  for(const c of Object.values(profiles)){
    const face={...c,...frankSmile,mouthY:-2,mouthX:.5}
    const frame=motor.snapshot(face),start=pose(face)
    const moved=dummy.pose({...face,...gesture},frame).positions
    assert.notDeepEqual(moved,start)
    assert.deepEqual(dummy.pose(face,frame).positions,start)
    assert.deepEqual(dummy.pose({...face,...lipDefaults},frame).positions,start)
  }
})
