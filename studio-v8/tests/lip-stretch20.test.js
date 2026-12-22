import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles,readCharacter} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {brightSmile,broadSmile,sampleSmile} from '../src/smile-cycle.js'
import {lipIds} from '../src/lip-pose.js'
import {lowerEdge,upperEdge} from '../src/mouth.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence(),ring=oralBorder(data.tri)
const pose=c=>rig.pose(c,motor.snapshot(c)).positions.slice()
const delta=(a,b,id,d=1)=>a[3*id+d]-b[3*id+d]

test('Sourire ouvert · centre, appui cutané et flancs se déforment séparément',()=>{
  for(const [name,base] of Object.entries(profiles)){
    const c={...base,...broadSmile},p=pose(c)
    const flat=pose({...c,lowerTaper:0}),up=pose({...c,lowerDrape:0})
    assert.ok(delta(p,up,lowerEdge)<-.87,name)
    assert.ok(Math.abs(delta(p,flat,lowerEdge))<.08,name)
    for(const id of [lipIds.lipLowerR,lipIds.lipLowerL]){
      assert.ok(delta(p,flat,id)>.9,name)
      assert.ok(delta(p,flat,id,2)<-.65,name)
      assert.ok(Math.abs(delta(p,up,id))<.5,name)
    }
    for(const id of [upperEdge,ring[52],ring[116]]){
      assert.ok(Math.abs(delta(p,flat,id))<.05,name)
      assert.ok(Math.abs(delta(p,up,id))<.05,name)
    }
  }
})

test('Lèvre basse · le mouvement des flancs précède la descente complète du centre',()=>{
  const base=profiles.Nova,c={...base,...broadSmile},at=t=>pose({...c,...sampleSmile(c,t)})
  const rest=at(0),start=at(.28),peak=at(.46)
  const lateral=delta(start,rest,lipIds.lipLowerR,0)/delta(peak,rest,lipIds.lipLowerR,0)
  const central=delta(start,rest,lowerEdge)/delta(peak,rest,lowerEdge)
  assert.ok(lateral>central+.1)
  assert.ok(peak[3*lowerEdge+1]-peak[3*492+1]<.81*(rest[3*lowerEdge+1]-rest[3*492+1]))
  assert.deepEqual(rest,at(1))
  assert.deepEqual(start,at(.28))
})

test('Les réglages du sourire n’imposent aucune pose à une bouche au repos ou en parole',()=>{
  const free={lowerDrape:2.3,lowerTaper:-.1}
  assert.deepEqual(readCharacter(free),free)
  for(const patch of [{},{smile:.86,lipSeal:1},{mouthOpen:.6,part:.5,jawOpen:.4},{lipBite:1}]){
    const c={...profiles.Nova,...patch}
    assert.deepEqual(pose(c),pose({...c,...free}))
  }
  for(const base of Object.values(profiles)){
    const open=pose({...base,...broadSmile}),close=pose({...base,...brightSmile})
    assert.ok(delta(close,open,lowerEdge)>2)
    assert.ok(close[3*lowerEdge+1]<close[3*upperEdge+1])
  }
})
