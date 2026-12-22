import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {sculptRidge,ridgeControls,ridgeDefaults} from '../src/supraorbital.js'
import {Vector3} from 'three'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const sample=c=>rig.pose({...defaults,...c},frame).positions.slice()
const delta=(x,y,c={},z=19)=>{
  const d=[0,0,0]
  sculptRidge(c)(x,y,z,d,0)
  return d[2]
}

test('Arcades · la tête de l’arcade domine le creux sans former de traverse nasale',()=>{
  for(const s of [-1,1]){
    assert.ok(delta(12*s,13)>1.1)
    assert.ok(delta(14*s,6)<-.25)
    assert.ok(delta(14*s,6,{ridgeInner:1.75})<delta(14*s,6))
    assert.ok(delta(30*s,18)>1.1)
    assert.ok(delta(45*s,15)>0)
  }
  for(const h of [0,5,12,16,19,23])assert.equal(delta(0,h),0)
  assert.equal(delta(12,13,{ridgeProjection:0}),0)
  assert.equal(delta(15,13,{subject:'cyclops'}),0)
})

test('Arcades · les six commandes sont réversibles, sans modifier le contact palpébral',()=>{
  assert.equal(ridgeControls.length,6)
  const c={blink:.83,frown:.35}
  const before=sample(c)
  for(const [key,,,max] of ridgeControls){
    assert.ok(Number.isFinite(ridgeDefaults[key]))
    const p=sample({...c,[key]:max})
    assert.ok(p.some((v,i)=>Math.abs(v-before[i])>.15),key)
    for(const eye of rig.eyes){
      for(const id of [...eye.upper,...eye.lower]){
        for(let i=3*id;i<3*id+3;i++)assert.equal(p[i],before[i])
      }
    }
  }
  assert.deepEqual(sample(c),before)
})

test('Arcades · les facettes du bord médial restent orientées',()=>{
  const base=sample({ridgeProjection:0})
  const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3()
  function normal(p,i,j,k,n){
    a.fromArray(p,i)
    return n.fromArray(p,j).sub(a).cross(b.fromArray(p,k).sub(a))
  }
  for(const look of [{},{ridgeInner:2},{ridgeProjection:3.5,ridgeHeight:2,ridgeArch:2,ridgeBreadth:.8}]){
    const p=sample(look)
    let count=0,min=1
    for(let t=0;t<data.tri.length;t+=3){
      const i=3*data.tri[t],j=3*data.tri[t+1],k=3*data.tri[t+2]
      if(Math.abs(base[i])>50||base[i+1]<3||base[i+1]>36||base[i+2]<1)continue
      const area=normal(base,i,j,k,n0).length()
      if(area<1e-6)continue
      const after=normal(p,i,j,k,n1).length()
      min=Math.min(min,n0.dot(n1)/(area*after))
      count++
    }
    assert.ok(count>1000&&min>.18,[count,min].join(' · '))
  }
})

test('Naturel · la saillie agit sur la peau et le support des deux paupières',()=>{
  const pose=(ridgeProjection,sculpt515={},ridgeHeight=0)=>{
    const mesh=sample({originEye:true,spacing:56,ridgeProjection,ridgeHeight,sculpt515})
    const {browProjection,browPad,browPadR,browHeight,browHeightR}=rig.orbitVolume.config
    return {mesh,browProjection,browPad,browPadR,browHeight,browHeightR}
  }
  const original=pose(1.55)
  const softer=pose(1,{},.3)
  assert.equal(original.browPad,1)
  assert.equal(original.browPadR,1)
  assert.ok(Math.abs(softer.browProjection+.55)<1e-6)
  assert.ok(softer.browPad<1&&softer.browPad===softer.browPadR)
  assert.ok(original.mesh.some((z,i)=>i%3===2&&original.mesh[i-1]>12&&original.mesh[i-1]<24&&z-softer.mesh[i]>.4))
  assert.equal(softer.browHeight,original.browHeight+.3)
  assert.equal(softer.browHeightR,original.browHeightR+.3)
  const asymmetric=pose(1,{browPadR:1.2})
  assert.equal(asymmetric.browPad,softer.browPad)
  assert.ok(Math.abs(asymmetric.browPadR-asymmetric.browPad-.2)<1e-6)
  assert.deepEqual(pose(1.55),original)
})
