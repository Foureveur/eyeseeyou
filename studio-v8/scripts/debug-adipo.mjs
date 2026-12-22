function compare(a,b,k){if(!ArrayBuffer.isView(a))return assert.deepEqual(a,b,k);const id=a.findIndex((v,i)=>!Object.is(b[i],v));if(id>=0)throw new Error((k||"delta")+" "+id+" "+a[id]+" "+b[id])}
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {readSettings,profiles} from '../src/panel.js'
import {muscleLooks} from '../src/smile-muscles.js'
import {sampleSmile,frankSmile,broadSmile} from '../src/smile-cycle.js'
import {fatControls} from '../src/adipose.js'
import {attachAtlas} from '../src/atlas.js'
import {half} from '../src/cheek-grid.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const atlas=attachAtlas(THREE,new THREE.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const smile={...defaults,...frankSmile}
function capture(goal,t){
  const c={...goal,...(t==null?{}:sampleSmile(goal,t)),mode:'fat'}
  const frame=motor.snapshot(c)
  const {positions:p,changed}=rig.pose(c,frame)
  const {fat,slipField}=rig.tissue
  atlas(c,changed,frame,rig.eyes,p,fat)
  const pad=type=>rig.groups.find(g=>g.mesh.name===type+' medial cheek fat.r').attr.array.slice()
  return {skin:p.slice(),slip:slipField.slice(),offset:fat.offset.slice(),stats:{...fat.stats},
    fat:pad('Superficial'),deep:pad('Deep')}
}
function meanY(p){
  let y=0
  for(let i=1;i<p.length;i+=3)y+=p[i]
  return y/(p.length/3)
}
test('les six réglages traversent le JSON, les vues de contrôle restent temporaires',()=>{
  const keys=Object.fromEntries(fatControls.map(([k])=>[k,defaults[k]]))
  assert.equal(Object.keys(keys).length,6)
  compare(readSettings(JSON.parse(JSON.stringify({...keys,slipMap:true,bypassFat:true,fatClock:{}}))),keys)
  for(const [k,,lo,hi] of fatControls){
    assert.equal(readSettings({[k]:-999})[k],lo)
    assert.equal(readSettings({[k]:999})[k],hi)
  }
})
test('la viscosité retarde la remontée puis le retour et disparaît à équilibre constant',()=>{
  const slow={...smile,fatViscosity:300},fast={...smile,fatViscosity:0}
  const up=capture(slow,.23),down=capture(slow,.77)
  const a=capture(fast,.23),b=capture(fast,.77)
  assert.ok(meanY(up.fat)<meanY(a.fat)-.08)
  assert.ok(meanY(down.fat)>meanY(b.fat)+.08)
  assert.notDeepEqual(up.skin,a.skin)
  assert.notDeepEqual(down.skin,b.skin)
  compare(up.deep,a.deep)
  compare(down.deep,b.deep)
  compare(capture(slow).skin,capture(fast).skin)
  const neutral=capture(defaults)
  const end=capture(slow,1)
  compare(end.skin,neutral.skin)
  compare(end.fat,neutral.fat)
  assert.equal(end.stats.peak,0)
  assert.ok(end.slip.every(x=>x===0))
})
test('les glissements restent indépendants et la carte suit la déformation réelle',()=>{
  const a=capture(smile,.22)
  assert.ok(a.slip.some(x=>x>.04))
  for(const [key] of fatControls){
    const value=smile[key]*.35
    const altered=capture({...smile,[key]:value},.22)
    assert.notDeepEqual(a.skin,altered.skin,key)
    assert.notDeepEqual(a.offset,altered.offset,key)
    assert.notDeepEqual(a.fat,altered.fat,key)
    compare(a.skin,capture(smile,.22).skin,key)
  }
  for(const option of [{bypassFat:true},{bypassTissue:true},{cheekCompression:0},{fatMobility:0}]){
    const pinned=capture({...smile,...option},.22)
    assert.ok(pinned.offset.every(x=>x===0))
    assert.ok(pinned.slip.every(x=>x===0))
  }
})
test('les joues ne partagent pas leurs historiques et le retour arrière est reproductible',()=>{
  const c={...smile,smileRight:0,cheekPullRight:0,smileDelay:350}
  const initial=capture(c,.265)
  assert.ok(initial.offset.slice(0,half*3).some(x=>Math.abs(x)>.01))
  assert.ok(initial.offset.slice(half*3).every(x=>x===0))
  const steps=initial.stats.steps
  capture(c,.265)
  assert.equal(rig.tissue.fat.stats.steps,steps)
  const forward=capture(c,.81)
  compare(capture(c,.265).skin,initial.skin)
  assert.equal(rig.tissue.fat.stats.steps,forward.stats.steps)
  capture({...profiles.Eliott,...broadSmile},.7)
  const again=capture(c,.265)
  compare(initial.skin,again.skin)
  compare(initial.fat,again.fat)
  compare(initial.offset,again.offset)
})
test('lecture à fréquences différentes, phase identique et historique borné',()=>{
  const c={...smile,...muscleLooks.crooked,fatViscosity:350}
  const target=capture(c,.65)
  for(const hz of [30,60,120]){
    capture(c,0)
    for(let i=1;i<=5;i++)capture(c,i/hz)
    const p=capture(c,.65)
    compare(target.offset,p.offset)
    compare(target.skin,p.skin)
    assert.ok(rig.tissue.fat.cacheSize<=286)
  }
})
test('bornes de glissement et de raideur, pas de dérive ni de valeur non finie',()=>{
  for(const base of Object.values(profiles)){
    const start=capture(base)
    for(const high of [0,1]){
      const c={...base,...broadSmile,...muscleLooks.crooked,fatMobility:1.6,
        fatViscosity:350,fatCohesion:2*high,fatSkinSlip:high,fatMuscleSlip:1-high,
        fatElasticity:high?2:.25,smileDelay:-400,smileRelease:-250}
      for(const t of [.21,.49,.79,.99]){
        const v=capture(c,t)
        assert.ok(v.skin.every(Number.isFinite)&&v.offset.every(Number.isFinite))
        assert.ok(v.stats.peak<7)
      }
    }
    compare(capture(base).skin,start.skin)
  }
})
