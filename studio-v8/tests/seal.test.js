import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {lipIds} from '../src/lip-pose.js'
import {heldSmile,sampleSmile} from '../src/smile-cycle.js'

const makeRig=()=>createRig(JSON.parse(readFileSync('assets/head.json')))
const rig=makeRig(),motor=new Presence()
const {Nova}=profiles
const pose=(c,gesture={},subject=rig)=>subject.pose({...c,...gesture},motor.snapshot(c)).positions.slice()
const base=pose(Nova),upper=lipIds.lipUpper,lower=lipIds.lipLower
const delta=(p,id,d,ref=base)=>p[3*id+d]-ref[3*id+d]
const distance=(p,id,ref)=>Math.hypot(...[0,1,2].map(d=>delta(p,id,d,ref)))

test('Enroulement · chaque lèvre tourne sur un arc indépendant et réversible',()=>{
  for(const [key,id,other,s] of [['rollUpper',upper,lower,1],['rollLower',lower,upper,-1]]){
    const roll=pose(Nova,{[key]:1}),out=pose(Nova,{[key]:-1})
    assert.ok(delta(roll,id,2)<-.9&&s*delta(roll,id,1)<-.65,key)
    assert.ok(delta(out,id,2)>.65&&s*delta(out,id,1)>.65,key)
    assert.ok(distance(roll,other)<.2&&distance(out,other)<.2,key)
    // The projected and tucked poses have different radii in camera depth.
    assert.ok(delta(roll,id,2)+delta(out,id,2)<-.15,key)
  }
  assert.deepEqual(pose(Nova),base)
})

test('Serrage · le relief augmente seulement lorsque les deux bords se rencontrent',()=>{
  const seal=pose(Nova,{lipSeal:1})
  const jaw={mouthOpen:.87}
  const open=pose(Nova,jaw),openSeal=pose(Nova,{...jaw,lipSeal:1})
  for(const id of [upper,lower]){
    const gain=delta(seal,id,2)
    assert.ok(gain>.4&&gain<1)
    assert.ok(Math.abs(delta(openSeal,id,2,open))<.01)
  }
  const closeGap=delta(openSeal,upper,1,open)-delta(openSeal,lower,1,open)
  assert.ok(closeGap< -1.9)
  assert.deepEqual(pose(Nova,{lipSeal:1}),seal)
})

test('Transmission · la peau voisine accompagne la pression, les centres restent pilotables',()=>{
  const on=pose(Nova,{lipSeal:1,lipTransfer:1}),off=pose(Nova,{lipSeal:1,lipTransfer:0})
  // HM08 surface indices at the mental pad, cheek and lateral alar base.
  for(const [id,min,max] of [[44797,.5,.9],[31205,.12,.48],[30255,.06,.25]]){
    const motion=distance(on,id,off)
    assert.ok(motion>min&&motion<max,`${id} · ${motion} mm`)
  }
  for(const id of [upper,lower])assert.equal(distance(on,id,off),0)
  for(let i=0;i<base.length;i+=3)if(base[i+1]>-20){
    assert.equal(distance(on,i/3,base),0)
  }
})

test('Retenue · retour exact à la base après chargement en pleine contraction et scrubbing',()=>{
  const fresh=makeRig()
  for(const face of Object.values(profiles)){
    const c={...face,...heldSmile}
    const rest=pose(face)
    const at=t=>pose(c,sampleSmile(c,t),fresh)
    const held=at(.31)
    assert.notDeepEqual(held,rest)
    assert.notDeepEqual(at(.64),held)
    assert.deepEqual(at(.31),held)
    assert.deepEqual(at(1),rest)
    assert.deepEqual(pose(face,{},fresh),rest)
  }
})
