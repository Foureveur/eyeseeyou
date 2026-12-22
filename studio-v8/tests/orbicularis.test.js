import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {profiles,readCharacter} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {broadSmile,sampleSmile} from '../src/smile-cycle.js'
import {oralBorder} from '../src/lining.js'
import {upperSupport} from '../src/orbicularis.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence(),ring=oralBorder(data.tri)
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
function pose(options,atlas=false){
  const c={...profiles.Nova,...options,mode:'muscle'}
  const frame=motor.snapshot(c)
  const {positions:p,changed}=rig.pose(c,frame)
  if(atlas)update(c,changed,frame,rig.eyes,p,rig.tissue.fat)
  return p.slice()
}
const snapshot=type=>rig.groups.filter(g=>g.type===type).map(g=>g.attr.array.slice())
const wide={...broadSmile}
const get=(p,n,k)=>p[ring[n]*3+k]

test('Nova · excursion frontale et recul des commissures au sommet',()=>{
  const a=pose({}),b=pose(wide)
  for(const id of [52,116]){
    const [dx,dy,dz]=[0,1,2].map(k=>get(b,id,k)-get(a,id,k))
    const angle=Math.atan2(dy,Math.abs(dx))*180/Math.PI
    assert.ok(angle>45&&angle<51)
    assert.ok(dz< -10&&dz> -13)
    assert.ok(id===52?dx>7:dx< -7)
    // An angle of travel and the inclination of the last portion
    // of the lip are separately editable quantities.
    const n=id===52?25:143
    const down=pose({...wide,lipRake:-10}),up=pose({...wide,lipRake:10})
    assert.ok(get(down,n,1)-get(up,n,1)>.55)
    assert.ok(Math.abs(get(down,id,1)-get(up,id,1))<.05)
  }
  assert.ok(get(a,84,1)-get(b,84,1)>5)
  assert.ok(get(b,0,1)>get(a,0,1)+3)
})

test('Couplage cutané et attaches · muscles mobiles, dents fixes pour la même mâchoire',()=>{
  pose({...wide,lipTension:0},true)
  const before=snapshot('teeth')
  const muscles=['mouth','buccinator','zygo','nasolabial']
  const ref=muscles.map(snapshot)
  const p=pose(wide,true)
  assert.deepEqual(snapshot('teeth'),before)
  assert.ok(before.length>0)
  for(const [j,key] of muscles.entries()){
    assert.equal(ref[j].length,2,key)
    assert.notDeepEqual(ref[j],snapshot(key),key)
  }
  const cover=pose({...wide,lipCover:0},true)
  assert.ok(get(cover,0,1)-get(p,0,1)>.8)
  assert.deepEqual(snapshot('teeth'),before)
  const free=pose({...wide,lipFascia:0})
  assert.notDeepEqual(free,p)
  for(const n of [0,84,52,116])assert.equal(get(free,n,1),get(p,n,1))
})

test('Débrayage au repos, en parole et en morsure, lecture réversible',()=>{
  const controls={lipWrap:1.9,lipTension:2,lipCover:3.45,lipFascia:2.1,lipRake:-25}
  assert.deepEqual(readCharacter(controls),controls)
  for(const c of [{},{smile:.8,lipSeal:1},{part:.6,mouthOpen:.6},{lipBite:1}]){
    assert.deepEqual(pose(c),pose({...c,...controls}))
  }
  const track={...profiles.Nova,...wide,smileDelay:190,smileRelease:-73}
  const at=t=>pose({...track,...sampleSmile(track,t)})
  const early=at(.32),rest=at(0)
  at(.6)
  assert.deepEqual(at(.32),early)
  assert.deepEqual(at(1),rest)
})

test('Appui antérieur · enveloppe locale en lecture seule et mode sans atlas',()=>{
  assert.equal(upperSupport([]),null)
  const p=new Float32Array([1,-58,21,0,-58,22])
  const q=p.slice()
  const envelope=upperSupport([{layer:'teeth',mesh:{name:'Upper test'},rest:p}])
  assert.ok(envelope(0,-58)>22)
  assert.ok(envelope(30,-58)<0)
  assert.deepEqual(p,q)
})
