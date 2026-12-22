import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {profiles,readCharacter} from '../src/panel.js'
import {lowerLipControls,lowerLipDefaults} from '../src/lower-lip.js'
import {lipIds} from '../src/lip-pose.js'
import {upperEdge,lowerEdge} from '../src/mouth.js'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const pose=values=>rig.pose({...defaults,...values},frame).positions.slice()
const rest=pose({}),delta=(p,id,d,ref=rest)=>p[id*3+d]-ref[id*3+d]
// Material landmarks on the midline, from the dry lip to the chin.
const belly=lipIds.lipLower,insertion=492,sulcus=724

test('Lèvre basse · implantation, éversion et creux distincts, bord humide préservé',()=>{
  const saved=Object.fromEntries(lowerLipControls.map(([k,,,max])=>[k,max]))
  assert.deepEqual(readCharacter(saved),saved)
  for(const [k,v] of Object.entries(lowerLipDefaults))assert.equal(defaults[k],v)
  const high=pose({lowerSeat:1}),out=pose({lowerEversion:1}),deep=pose({lowerSulcus:1})
  assert.ok(delta(high,insertion,1)>.9)
  assert.ok(delta(out,belly,2)>.65&&delta(out,belly,1)<-.3)
  assert.ok(delta(deep,sulcus,2)<-.9&&Math.abs(delta(deep,belly,2))<.01)
  for(const p of [high,out,deep])for(const id of [upperEdge,lowerEdge,...rig.cornerIds]){
    for(let d=0;d<3;d++)assert.ok(Math.abs(delta(p,id,d))<.01,id+' · '+d)
  }
  assert.deepEqual(pose({}),rest)
})

test('Lèvre basse · étirement et avancée changent la coupe centrale en sens opposés',()=>{
  const smile=pose(frankSmile),free=pose({...frankSmile,lowerSpread:0})
  assert.ok(delta(smile,belly,2,free)<-.2)
  assert.ok(delta(smile,belly,1,free)>.05)
  const off=pose({...frankSmile,lowerElasticity:0})
  assert.ok(delta(smile,belly,2,off)<-.2)
  const kiss={lipAdvance:3.1,lipLowerZ:.45,lipUpperZ:2.2}
  const rolled=pose(kiss),slid=pose({...kiss,lowerMobility:0})
  assert.ok(delta(rolled,belly,2,slid)>.2)
  assert.ok(delta(rolled,insertion,2,slid)<-.1)
  assert.equal(delta(rolled,upperEdge,2,slid),0)
})

test('Lèvre basse · les flancs se dissocient et l’appui remonte sous pression',()=>{
  for(const [active,other] of [['lipLowerL','lipLowerR'],['lipLowerR','lipLowerL']]){
    const p=pose({[active]:-2.5}),fixed=pose({[active]:-2.5,lowerMobility:0})
    assert.ok(delta(p,lipIds[active],1,fixed)<-.4)
    assert.ok(Math.abs(delta(p,lipIds[other],1,fixed))<.01)
  }
  const seal=pose({lipSeal:1}),passive=pose({lipSeal:1,lowerBrace:0})
  assert.ok(delta(seal,insertion,1,passive)>.3)
  assert.ok(delta(seal,sulcus,2,passive)<-.1)
  const open={mouthOpen:.87,lipSeal:1}
  assert.deepEqual(pose(open),pose({...open,lowerBrace:0}))
})

test('Lèvre basse · pas de retournement sous pression ou sourire à implantation haute',()=>{
  const a=new Vector3(),b=new Vector3(),before=new Vector3(),after=new Vector3()
  function face(p,i,j,k,n){
    a.fromArray(p,i)
    n.fromArray(p,j).sub(a).cross(b.fromArray(p,k).sub(a))
  }
  const limits=Object.fromEntries(lowerLipControls.map(([k,,,max])=>[k,max]))
  const off=Object.fromEntries(lowerLipControls.map(([k])=>[k,0]))
  const t=data.tri
  for(const profile of Object.values(profiles))for(const action of [{lipSeal:1,rollLower:1},broadSmile]){
    const c={...profile,...action}
    const fixed=pose({...c,...off})
    for(const lowerEversion of [-1,1]){
      const current=pose({...c,...limits,lowerEversion})
      let checked=0
      for(let q=0;q<t.length;q+=3){
        const i=t[q]*3,j=t[q+1]*3,k=t[q+2]*3
        if(Math.abs(rest[i])>22||rest[i+1]>-59||rest[i+1]<-84||rest[i+2]<10)continue
        face(fixed,i,j,k,before)
        if(before.lengthSq()<1e-10)continue
        face(current,i,j,k,after)
        assert.ok(before.dot(after)>0,'Triangle '+q/3)
        checked++
      }
      assert.ok(checked>100)
    }
  }
})
