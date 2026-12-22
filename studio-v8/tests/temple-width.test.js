import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {createRig} from '../src/rig.js'
import {profiles,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(profiles.Nova),lips=oralBorder(data.tri)
const pose=(c,templeInset,faceOval)=>rig.pose({...c,templeInset,faceOval},frame).positions.slice()
const near=(a,b,tol=.00003)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('Largeur · translation symétrique du pavillon sculpté et ovale indépendant',()=>{
  const c={...profiles.Eliott,earFlare:.63,earLobe:.51,earSize:-.23}
  pose(c,0,0)
  const base=rig.rest.slice()
  for(const [w,o] of [[1,0],[0,1.35],[1.35,1.35],[0,0]]){
    pose(c,w,o)
    for(const s of [-1,1])for(const [a,b] of [[69,200],[221,401]]){
      for(let id=a;id<=b;id++){
        const i=3*(3800+id-(s<0?(id<221?2074:2072):0))
        near(rig.rest[i],base[i]-s*2.95*w)
        near(rig.rest[i+1],base[i+1])
        near(rig.rest[i+2],base[i+2])
      }
    }
  }
})

test('Ovale · les globes, ouvertures et lèvres restent calés pendant une expression',()=>{
  for(const profile of Object.values(profiles))for(const blink of [0,.5,1]){
    const c={...profile,...(blink===.5?frankSmile:{}),blink}
    const base=pose(c,0,0),centres=rig.eyes.map(e=>e.center.slice())
    const p=pose(c,1,1)
    assert.deepEqual(rig.eyes.map(e=>e.center),centres)
    for(const eye of rig.eyes)for(const id of [...eye.upper,...eye.lower]){
      const i=id*3
      near(p[i],base[i]);near(p[i+1],base[i+1]);near(p[i+2],base[i+2],.01)
    }
    for(const id of lips)for(let k=3*id;k<3*id+3;k++)near(p[k],base[k],.01)
    assert.deepEqual(pose(c,0,0),base)
  }
})

test('Ovale · forme du front et de la pommette au repos',()=>{
  const base=pose(profiles.Nova,0,0),p=pose(profiles.Nova,1,1)
  function depth(q,x,y){
    let z=-Infinity
    for(let i=0;i<q.length;i+=3)if(Math.abs(q[i]-x)<1&&Math.abs(q[i+1]-y)<1)z=Math.max(z,q[i+2])
    assert.ok(Number.isFinite(z))
    return z
  }
  assert.ok(depth(base,0,40)-depth(p,0,40)>4)
  assert.ok(depth(p,46,-22)-depth(base,46,-22)>1.5)
})

test('Ovale · triangles latéraux sur les quatre profils au repos et au sourire',()=>{
  const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3()
  function area(p,i,j,k,n){
    a.fromArray(p,i)
    return n.fromArray(p,j).sub(a).cross(b.fromArray(p,k).sub(a)).length()
  }
  const t=data.tri
  for(const [name,profile] of Object.entries(profiles))for(const action of [{},{...frankSmile,blink:.45}]){
    const c={...profile,...action},base=pose(c,0,0)
    for(const v of [1,1.35]){
      const p=pose(c,v,v)
      let minDot=1,min=1,max=1
      for(let q=0;q<t.length;q+=3){
        const i=3*t[q],j=3*t[q+1],k=3*t[q+2]
        if(Math.abs(base[i])<12&&base[i+1]<10)continue
        const src=area(base,i,j,k,n0)
        if(src<1e-6)continue
        const dst=area(p,i,j,k,n1)
        minDot=Math.min(minDot,n0.dot(n1)/(src*dst))
        min=Math.min(min,dst/src);max=Math.max(max,dst/src)
      }
      assert.ok(minDot>.55&&min>.45&&max<1.8,[name,v,minDot,min,max].join(' · '))
    }
  }
})
