import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {makeHair} from '../src/hair.js'
import {groomDefaults} from '../src/scalp.js'
import {sculptNose} from '../src/nose.js'
import {vaultDefaults,vault16,sculptVault} from '../src/vault.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const sample=c=>rig.pose({...defaults,...c},frame).positions.slice()
const near=(a,b,tol=.00002)=>assert.ok(Math.abs(a-b)<tol,a+' / '+b)
const center=e=>Array.from(e.center)
const point=(p,i)=>Array.from(p.subarray(3*i,3*i+3))
function moved([x,y,z],[cx,cy],s,tilt,shift,rise){
  const a=tilt*s*Math.PI/180
  return [cx+s*shift+(x-cx)*Math.cos(a)-(y-cy)*Math.sin(a),
    cy+rise+(x-cx)*Math.sin(a)+(y-cy)*Math.cos(a),z]
}
const group=new THREE.Group(),cook=makeHair(THREE,group,data)
function lashes(p,c){
  cook(p,{...groomDefaults,...c})
  return group.getObjectByName('Cils').geometry.attributes.position.array.slice()
}
function field(warp,x,y,z){
  const out=[0,0,0]
  warp?.(x,y,z,out,0)
  return out
}

test('Le déplacement et l’inclinaison de chaque œil laissent l’autre orbite intacte',()=>{
  const p=sample({}),base=rig.eyes.map(center)
  for(const s of [-1,1]){
    const side=s<0?'L':'R'
    const q=sample({['eyeTilt'+side]:11,['eyeShift'+side]:3.1,['eyeRise'+side]:2.4})
    for(const [j,e] of rig.eyes.entries()){
      const transform=v=>s===e.s?moved(v,base[j],s,11,3.1,2.4):v
      center(e).forEach((v,k)=>near(v,transform(base[j])[k]))
      for(const i of [...e.upper,...e.lower]){
        const expected=transform(point(p,i))
        point(q,i).forEach((v,k)=>near(v,expected[k]))
      }
    }
  }
})

const pose={eyeTiltL:11,eyeShiftL:3.1,eyeRiseL:2.4,eyeTiltR:-7,eyeShiftR:-1.5,eyeRiseR:1.2}
test('Le clignement reste identique dans le repère de chaque paupière inclinée',()=>{
  for(const blink of [0,.5,1]){
    const p=sample({blink}),q=sample({...pose,blink})
    for(const e of rig.eyes){
      const u=e.upper[26],l=e.lower[30],a=(e.s<0?-11:-7)*Math.PI/180
      const gap=(q[3*u+1]-q[3*l+1])*Math.cos(a)-(q[3*u]-q[3*l])*Math.sin(a)
      near(gap,p[3*u+1]-p[3*l+1])
      assert.ok(blink===0?gap>10:blink===1?gap<=0:gap>3&&gap<9)
    }
  }
})

test('Les 420 cils suivent les paupières, de la racine à la pointe',()=>{
  for(const blink of [0,.5,1]){
    const p=sample({blink}),base=rig.eyes.map(center),a=lashes(p,{})
    const b=lashes(sample({...pose,blink}),pose)
    assert.equal(a.length,420*7*3*3)
    for(let i=0;i<a.length;i+=3){
      const v=point(a,i/3)
      const expected=v[0]<0?moved(v,base[0],-1,11,3.1,2.4):moved(v,base[1],1,-7,-1.5,1.2)
      for(let j=0;j<3;j++)near(b[i+j],expected[j])
    }
  }
})

test('La liaison voûte, tempes et entraxe se propage dans les deux sens et se débraye',()=>{
  function spacing(c){
    sample(c)
    return rig.eyes[1].center[0]-rig.eyes[0].center[0]
  }
  const neutral=spacing({})
  assert.ok(spacing({vaultWidth:12})>neutral+1)
  assert.ok(spacing({temple:.6})>neutral+.5)
  near(spacing({vaultWidth:12,vaultLink:0}),neutral)
  const wider=sculptVault({...vaultDefaults,spacing:64})
  assert.ok(field(wider,55,0,-38)[0]>.5)
  assert.ok(field(wider,55,55,-80)[0]>1)
})

test('Le galbe frontal démarre plus tôt que dans la V6.16 sans entraîner l’œil',()=>{
  const depth=(c,y=21)=>field(sculptVault(c),22,y,23)[2]
  assert.ok(depth({foreheadStart:-6})>depth(vaultDefaults))
  assert.ok(depth(vaultDefaults)>depth(vault16)+.25)
  near(depth({foreheadStart:9}),depth(vault16))
  near(depth(vaultDefaults,5),depth(vault16,5))
})

test('La bosse nasale règle hauteur, position et étendue indépendamment des ailes',()=>{
  const ref=sculptNose(defaults)
  function depth(y,humpHeight,humpPosition=0,humpSpan=7){
    const nose=sculptNose({...defaults,humpHeight,humpPosition,humpSpan})
    return field(nose,0,y,30)[2]-field(ref,0,y,30)[2]
  }
  near(depth(-12,2.5),2.5)
  near(depth(-12,-1),-1)
  near(depth(-7,2.5,5),2.5)
  assert.ok(depth(-7,2.5,0,12)>depth(-7,2.5,0,3)+1)
  near(depth(-30,5,-8,13),0)
})

test('Le sommet et la diffusion de la bosse se déplacent aussi sur la peau finale',()=>{
  const rest=rig.sub.apply(data.positions).slice(),p=sample({})
  function profile(humpPosition,humpSpan){
    const q=sample({humpHeight:3,humpPosition,humpSpan})
    let peak=0,y=0,sum=0
    for(let i=0;i<rest.length;i+=3){
      if(Math.abs(rest[i])>1.5||rest[i+2]<24||Math.abs(rest[i+1]+12)>12)continue
      const dz=q[i+2]-p[i+2]
      if(dz>peak){peak=dz;y=rest[i+1]}
      sum+=dz
    }
    return {peak,y,sum}
  }
  const normal=profile(0,7)
  assert.ok(normal.peak>1.5)
  near(profile(5,7).y-normal.y,5,1.5)
  assert.ok(profile(0,12).sum>2*profile(0,3).sum)
})
