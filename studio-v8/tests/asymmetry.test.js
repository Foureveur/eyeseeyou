import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {Presence} from '../src/presence/index.js'
import {profiles,readSettings} from '../src/panel.js'
import {oralBorder} from '../src/lining.js'
import {frankSmile,sampleSmile,smileSpan} from '../src/smile-cycle.js'
import {smileMuscles,muscleLooks,swapSmile} from '../src/smile-muscles.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const ring=oralBorder(data.tri)
const left=ring[115]*3,right=ring[53]*3
const sample=(base,change)=>{
  const c={...base,...change,mode:'muscle'}
  const frame=motor.snapshot(c)
  const {positions:p,changed}=rig.pose(c,frame)
  update(c,changed,frame,rig.eyes,p)
  return p.slice()
}
const at=(c,ms)=>smileMuscles({...c,...sampleSmile(c,ms/smileSpan(c))})
const near=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' ≠ '+y)

test('décalage signé exact en temps du geste et maintien distinct, à la milliseconde',()=>{
  for(const ms of [1,65,215,400]){
    const c={...frankSmile,smileDelay:ms,smileRelease:137}
    near(at(c,ms).right.pull,0)
    assert.ok(at(c,ms).left.pull>0)
    for(const t of [50,120,350,711,910])near(at(c,t).left.pull,at(c,t+ms).right.pull)
    for(const t of [1245,1650,1800,1990])near(at(c,t).left.pull,at(c,t+ms+137).right.pull)
    const reverse={...c,smileDelay:-ms,smileRelease:-137}
    for(const t of [45,210,710,1900])near(at(reverse,t).left.pull,at(c,t).right.pull)
    assert.deepEqual(at(c,0),at(c,smileSpan(c)))
  }
})

test('inverser échange le jeu musculaire sans changer la mâchoire ni laisser une dérive',()=>{
  const c={...profiles.Eliott,...frankSmile,...muscleLooks.crooked,smileBias:.24,jawOpen:.4}
  const flipped={...c}
  swapSmile(flipped)
  for(const t of [0,.025,.27,.54,.75,.98,1]){
    const a=sampleSmile(c,t),b=sampleSmile(flipped,t)
    for(const k of ['part','jawOpen','mouthOpen'])assert.equal(a[k],b[k])
    const x=smileMuscles({...c,...a}),y=smileMuscles({...flipped,...b})
    assert.deepEqual(x.left,y.right)
    assert.deepEqual(x.right,y.left)
  }
  swapSmile(flipped)
  assert.deepEqual(flipped,c)
  assert.deepEqual(readSettings(muscleLooks.crooked),muscleLooks.crooked)
  assert.deepEqual(readSettings({smileDelay:500,smileRelease:-350,smileLeft:-1,zygoRight:1.55}),
    {smileDelay:400,smileRelease:-250,smileLeft:0,zygoRight:1.55})
})

test('la commissure inactive reste fixe, les deux directions de traction sont distinctes',()=>{
  for(const base of Object.values(profiles)){
    const rest=sample(base,{}),a=sample(base,{smile:1,smileRight:0})
    assert.ok(a[left+1]-rest[left+1]>4)
    for(let i=0;i<3;i++)near(a[right+i],rest[right+i],.002)
    const both=sample(base,{smile:1})
    const lift=sample(base,{smile:1,zygoLeft:1.5})
    const stretch=sample(base,{smile:1,risoriusLeft:1.5})
    assert.ok(lift[left+1]-both[left+1]>1.5)
    assert.ok(both[left]-stretch[left]>1.5)
    assert.ok(sample(base,{smile:1,smileLeft:1.4})[left+1]>sample(base,{smile:1,smileLeft:1.39})[left+1])
    const offset=sample(base,{restHeightRight:.5})
    assert.ok(offset[right+1]>rest[right+1]+.65)
    near(offset[left+1],rest[left+1])
  }
})

test('les muscles suivent le côté visible et le cache réagit au changement des seuls gains',()=>{
  const muscle=name=>rig.groups.find(g=>g.mesh.name===name).attr.array.slice()
  const base={...profiles.Eliott,...frankSmile}
  for(const [key,name] of [['zygo','Zygomaticus major muscle'],['risorius','Risorius muscle'],
    ['levator','Levator labii superioris'],['lipPress','Orbicularis oris muscle'],['cheekPull','Superficial medial cheek fat']]){
    sample(base,{})
    const a=muscle(name+'.r'),b=muscle(name+'.l')
    sample(base,{[key+'Left']:.2})
    assert.notDeepEqual(muscle(name+'.r'),a,name)
    // The orbicularis crosses the centre line by design.
    if(key!=='lipPress')assert.deepEqual(muscle(name+'.l'),b,name)
    sample(base,{})
    assert.deepEqual(muscle(name+'.r'),a)
  }
})

test('l’instant scruté ne dépend pas du sens de lecture, la joue et la paupière suivent leur côté',()=>{
  const c={...profiles.Nova,...frankSmile,...muscleLooks.subtle}
  const pos=t=>sample(c,sampleSmile(c,t))
  const p=pos(.18)
  pos(.8)
  assert.deepEqual(pos(.18),p)
  assert.deepEqual(pos(0),pos(1))
  const q=sample(c,{cheekPullLeft:0}),r=sample(c,{cheekPullLeft:1.1})
  for(const eye of rig.eyes){
    const changed=eye.loops[3].some(i=>Math.abs(r[3*i+1]-q[3*i+1])>.1)
    assert.equal(changed,eye.s<0)
  }
})
