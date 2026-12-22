import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {Presence} from '../src/presence/index.js'
import {profiles} from '../src/panel.js'
import {oralBorder} from '../src/lining.js'
import {microSmile,frankSmile,broadSmile,sampleSmile} from '../src/smile-cycle.js'
import {measure} from '../scripts/mesure-commissures.mjs'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence(),ring=oralBorder(data.tri)
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const pose=c=>{
  const frame=motor.snapshot(c)
  const {positions:p,changed}=rig.pose(c,frame)
  update({...c,mode:'muscle'},changed,frame,rig.eyes,p,rig.tissue.fat)
  return p.slice()
}
const snapshot=c=>measure(pose(c),ring)
const atlas=name=>rig.groups.find(g=>g.mesh.name===name).attr.array.slice()

test('les deux coins continuent à monter en grand sourire et la lèvre s’étire',()=>{
  for(const c of Object.values(profiles)){
    const r=snapshot(c),m=snapshot({...c,...microSmile})
    const f=snapshot({...c,...frankSmile}),b=snapshot({...c,...broadSmile})
    for(const k of ['left','right']){
      assert.ok(m[k]-r[k]>0&&m[k]-r[k]<1.7)
      assert.ok(f[k]-r[k]>6&&b[k]>f[k])
    }
    assert.ok(r.span<m.span&&m.span<f.span&&f.span<b.span)
    assert.ok(b.span>1.22*r.span)
    const free=snapshot({...c,...broadSmile,lowerSpread:0})
    assert.ok(b.span-free.span>3)
    assert.ok(Math.abs(free.height-b.height)<.01)
    assert.ok(Math.abs(free.width-b.width)<.01)
  }
})
test('les abaisseurs et le mentonnier modifient à la fois leur atlas et la peau',()=>{
  const base={...profiles.Nova,...frankSmile}
  for(const [key,name] of [['depressor','Depressor labii inferioris'],['mentalis','Mentalis muscle']]){
    const p=pose(base),a=atlas(name+'.r'),b=atlas(name+'.l')
    const q=pose({...base,[key+'Left']:0})
    assert.notDeepEqual(a,atlas(name+'.r'))
    // The strand can transmit a small horizontal displacement across
    // the midline, never an activation of the other depressor.
    const passive=atlas(name+'.l')
    for(let i=0;i<b.length;i++){
      if(i%3===0)assert.ok(Math.abs(passive[i]-b[i])<.015)
      else assert.equal(passive[i],b[i])
    }
    assert.notDeepEqual(p,q)
  }
  const open={...profiles.Nova,mouthOpen:.75,jawOpen:.4}
  assert.deepEqual(pose(open),pose({...open,mentalisRight:0,depressorLeft:0,lowerSpread:0}))
})
test('une traction asymétrique se propage en gardant un centre continu et revient à zéro',()=>{
  const c={...profiles.Nova,...frankSmile,smileRight:0,smileDelay:200}
  const p=t=>pose({...c,...sampleSmile(c,t)})
  const a=p(0),b=p(.45)
  assert.ok(a[3*36804]-b[3*36804]>1.8)
  assert.ok(Math.abs(a[3*53799]-b[3*53799])<.5)
  assert.deepEqual(a,p(1))
  assert.deepEqual(b,p(.45))
})
test('le déplacement oral entraîne les incisives, préserve les yeux et reste réversible',()=>{
  const c={...profiles.Nova,...frankSmile}
  const p=pose(c)
  const tooth=rig.groups.find(g=>g.layer==='teeth'&&g.mesh.name.includes('medial incisor')).mesh.name
  const rest=atlas(tooth)
  const q=pose({...c,mouthX:3,mouthY:-2,mouthZ:1})
  assert.ok(Math.abs(q[3*523]-p[3*523]-3)<.001)
  assert.notDeepEqual(rest,atlas(tooth))
  for(const eye of rig.eyes)for(const n of eye.loops[3])
    assert.deepEqual(p.slice(n*3,n*3+3),q.slice(n*3,n*3+3))
  assert.deepEqual(pose(c),p)
  assert.deepEqual(atlas(tooth),rest)
})
