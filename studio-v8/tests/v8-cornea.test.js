import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cornea,ocularSurface,liftAt,lidLift} from '../src/optics/cornea.js'
import {opticalDefaults,makeEye} from '../src/optics/eye.js'
const radius=15.7468,eye={s:1,radius}
const c={...opticalDefaults,originEye:true,iris:5.54/radius}
const origin=cornea(eye,c,{x:0,y:0})

test('V8 · sommet, transition et suivi de chaque axe en millimètres',()=>{
  const north=(x,y)=>Math.sqrt(radius**2-x*x-y*y)
  const z=(cap,x,y)=>north(x,y)+liftAt(cap,x,y)
  assert.ok(Math.abs(z(origin,0,.1)-radius-1.11)<1e-8)
  for(const s of [-1,1])for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const cap=cornea({radius,s},c,{x,y})
    const dot=Math.cos(y*Math.PI/9)*Math.cos(x*28*Math.PI/180)
    assert.ok(Math.abs(cap.z-(radius-12+5.31*dot))<1e-9)
    assert.ok(Math.abs(z(cap,cap.x,cap.y)-cap.z-7.8)<1e-8)
    for(const iris of [.09,.35,.71,.90]){
      const other=cornea({radius,s},{...c,iris},{x,y})
      for(let u=-14;u<14;u+=.05){
        const lift=liftAt(other,u,.1*s)
        assert.ok(Number.isFinite(lift)&&lift>=0&&lift<2.8)
        assert.ok(Math.abs(lift-liftAt(other,u+.05,.1*s))<.09)
      }
      assert.equal(liftAt(other,14,0),0)
    }
  }
})

test('V8 · le contact suit le globe sans inversion de la peau',()=>{
  for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const cap=cornea(eye,c,{x,y})
    for(let i=-9;i<9;i+=.5){
      const base=Math.sqrt(radius*radius-i*i)
      assert.equal(lidLift(cap,i,0,base),liftAt(cap,i,0))
      assert.equal(lidLift(cap,i,0,base+5),0)
      let last=0
      for(let d=-1;d<5;d+=.05){
        const pos=base+d+lidLift(cap,i,0,base+d)
        assert.ok(pos>last)
        last=pos
      }
    }
  }
})

test('V8 · tampons indépendants, positions, normales et retour à la sphère',()=>{
  const a=ocularSurface(T),b=ocularSurface(T)
  const p=a.geometry.attributes.position
  const rest=p.array.slice()
  a.update(origin)
  assert.equal(a.geometry.attributes.position,p)
  assert.notDeepEqual(p.array,rest)
  assert.deepEqual(b.geometry.attributes.position.array,rest)
  const first=p.array.slice()
  for(const x of [-1,1]){
    a.update(cornea(eye,c,{x,y:1}))
    assert.notDeepEqual(p.array,first)
    assert.ok(p.array.every(Number.isFinite))
    assert.ok(a.geometry.attributes.normal.array.every(Number.isFinite))
  }
  a.update(origin)
  assert.deepEqual(p.array,first)
  for(const settings of [{corneaRelief:0},{originEye:false},{subject:'cyclops'}]){
    const cfg={...c,...settings}
    const cap=cornea(eye,cfg,{x:.1,y:0})
    assert.equal(cap,null)
    a.update(cap)
    assert.deepEqual(p.array,rest)
    const material=makeEye(T,1,new T.Texture())
    material.pose({optics:cfg})
    assert.equal(material.uniforms.domeGain.value,0)
    material.dispose()
  }
})
