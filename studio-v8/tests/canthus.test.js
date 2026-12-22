import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {createRig,defaults} from '../src/rig.js'
import {profiles,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const sample=c=>rig.pose({...defaults,...c},frame).positions.slice()
const legacy={orbitalWall:0,canthusWrap:0,canthusTilt:0}

test('Orbite · les deux coins tournent autour des grands globes, indépendamment de la hauteur',()=>{
  const base=sample(legacy),eyes=rig.eyes.map(e=>({center:e.center.slice(),radius:e.radius}))
  const neutral=sample({...legacy,orbitalWall:1})
  const turned=sample({canthusTilt:0})
  const raised=sample({})
  for(const [index,e] of rig.eyes.entries()){
    const k=3*(e.s<0?e.upper[0]:e.upper.at(-1))
    const {radius,center}=eyes[index]
    assert.equal(e.radius,radius)
    assert.equal(e.center[0],center[0])
    assert.equal(e.center[1],center[1])
    assert.ok(center[2]-e.center[2]>3)
    assert.ok(turned[k+2]<neutral[k+2]-1)
    assert.ok((turned[k]-neutral[k])*e.s>.4)
    assert.ok(raised[k+1]>turned[k+1]+.45)
    // The central opening stays registered relative to the globe.
    for(const id of [e.upper[26],e.lower[26]]){
      const i=3*id
      for(let j=0;j<3;j++)assert.ok(Math.abs((base[i+j]-center[j])-(raised[i+j]-e.center[j]))<.05)
    }
  }
  assert.deepEqual(sample(legacy),base)
})

test('Orbite · aucun effet sur le cyclope, y compris au retour au visage',()=>{
  const face=sample({}),solo=sample({subject:'cyclops'})
  assert.deepEqual(sample({...legacy,subject:'cyclops'}),solo)
  assert.deepEqual(sample({}),face)
})

test('Coin externe · la peau garde son orientation pendant le clignement et le sourire',()=>{
  const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3(),t=data.tri
  const material=rig.sub.apply(data.positions).slice(),region=[]
  for(let q=0;q<t.length;q+=3){
    const i=3*t[q]
    if(Math.abs(material[i])>34&&Math.abs(material[i+1])<42&&material[i+2]>-67)region.push(q)
  }
  assert.ok(region.length>500)
  function area(p,q,n){
    a.fromArray(p,3*t[q])
    return n.fromArray(p,3*t[q+1]).sub(a).cross(b.fromArray(p,3*t[q+2]).sub(a)).length()
  }
  for(const [name,profile] of Object.entries(profiles))for(const blink of [0,.45,.75,1]){
    for(const expression of [{},frankSmile]){
      const c={...profile,...expression,blink}
      const base=sample({...c,...legacy})
      for(const ctrl of [{},{orbitalWall:1.25,canthusWrap:1.25,canthusTilt:2},{canthusTilt:-1.5}]){
        const p=sample({...c,...ctrl})
        let dot=1,min=1,max=1
        for(const q of region){
          const src=area(base,q,n0)
          if(src<1e-6)continue
          const dst=area(p,q,n1)
          dot=Math.min(dot,n0.dot(n1)/(src*dst))
          min=Math.min(min,dst/src)
          max=Math.max(max,dst/src)
        }
        assert.ok(dot>.35&&min>.35&&max<2.1,[name,blink,dot,min,max].join(' · '))
      }
    }
  }
})
