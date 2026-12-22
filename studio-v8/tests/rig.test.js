import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults,structure} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {surface} from '../src/subdivide.js'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data), motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
function sample(params={}){
  const c={...defaults,...params,mode:'split'}
  const {positions,changed}=rig.pose(c,motor.snapshot(c))
  update(c,changed,motor.snapshot(c),rig.eyes)
  return positions.slice()
}
test('145 objets identifiables, carte d’occlusion et surface compatibles',()=>{
  const p=sample()
  assert.equal(new Set(rig.groups.map(g=>g.mesh.name)).size,145)
  assert.equal(rig.groups.filter(g=>g.layer==='fat').length,10)
  assert.equal(p.length/3,readFileSync('assets/ao.bin').length)
  assert.ok(data.tri.every(i=>i<p.length/3))
  assert.equal(data.tri.length/3,103104)
})
test('la subdivision conserve le plan et la translation des bords',()=>{
  const s=surface({positions:Array(12),quads:[0,1,2,3],inner:[]})
  const v=s.apply(new Float32Array([0,0,2,1,0,2,1,1,2,0,1,2]))
  for(let i=2;i<v.length;i+=3)assert.equal(v[i],2)
})
test('les trois profils changent simultanément os et peau dans les trois axes',()=>{
  const base=sample()
  const bone=rig.groups.find(g=>g.mesh.name==='Zygomatic bone.l')
  const b=bone.attr.array.slice()
  for(const style of [profiles.Silex,profiles.Nacre]){
    const p=sample(style)
    for(const [a,ref] of [[p,base],[bone.attr.array,b]]){
      for(let j=0;j<3;j++)assert.ok(a.some((x,i)=>i%3===j&&Math.abs(x-ref[i])>.25))
    }
    // At the bony handle the vertical component is 2 mm per unit.
    const handle=data.landmarks['Zygomatic bone.l'][0], out=[]
    structure(data,style)(handle,out)
    assert.ok(Math.abs(out[1]-handle[1]-2*style.zygoma)<1e-5)
    assert.ok(p.every(Number.isFinite))
  }
  assert.deepEqual(sample(),base)
})
test('ouverture centrale décroissante, retour au repos, deux globes',()=>{
  for(const style of Object.values(profiles)){
    const start=sample(style)
    for(const e of rig.eyes){
      let last=Infinity
      for(let i=0;i<=12;i++){
        const p=sample({...style,blink:i/12})
        const span=p[3*e.loops[3][0]+1]-p[3*e.loops[3][15]+1]
        assert.ok(span<last)
        last=span
      }
      assert.ok(last<.22&&last>-.5)
    }
    assert.deepEqual(sample(style),start)
  }
})
test('les tissus glissent au sourire et la glabelle descend au froncement',()=>{
  const p=sample()
  const pad=rig.groups.find(g=>g.mesh.name.startsWith('Superficial medial cheek'))
  const prev=pad.attr.array.slice()
  const smile=sample({smile:.72,cheek:.16,part:.13})
  assert.ok(pad.attr.array.some((x,i)=>i%3===1&&x-prev[i]>1))
  assert.ok(smile[1337*3+1]-p[1337*3+1]>2)
  const frown=sample({frown:.8})
  assert.ok(p.some((y,i)=>i%3===1&&Math.abs(p[i-1])<7&&y>9&&y<20&&p[i+1]>15&&y-frown[i]>1))
})
test('bornes de l’atelier et commandes EyeMech finies',()=>{
  for(const a of [-1,1]){
    const p=sample({jaw:a,chin:a,temple:a,arch:a,tip:a,opening:a>0?1.28:0,depth:a,size:a>0?1.3:0,frown:1,blink:.92,smile:1,cheek:1,part:1})
    assert.ok(p.every(Number.isFinite))
    for(const g of rig.groups)assert.ok(g.attr.array.every(Number.isFinite))
  }
  const clock=new Presence()
  clock.blink()
  for(let i=0;i<80;i++){
    const f=clock.step(1/60,{light:.45})
    assert.ok(f.pupil>0&&f.pupil<1)
    for(const k of ['TL','TR','BL','BR'])assert.ok(f.mech[k]>=0&&f.mech[k]<=1)
  }
  assert.ok(clock.frame.stats.blinks>=1)
})
