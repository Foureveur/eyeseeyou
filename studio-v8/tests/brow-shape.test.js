import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {makeHair} from '../src/hair.js'
import {groomDefaults} from '../src/scalp.js'
import {browDefaults,browControls,browAnchors} from '../src/brow-shape.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8'))
const rig=createRig(data),frame=new Presence().snapshot(defaults)
const group=new THREE.Group(),cook=makeHair(THREE,group,data)
const pose=(c={})=>rig.pose({...defaults,...c},frame).positions
const neutral=pose().slice()
const fibres=name=>group.getObjectByName(name).geometry.attributes.position.array
function sample(params={},p=neutral){
  const c={...groomDefaults,...browDefaults,...params}
  cook(p,c)
  return [browAnchors(p,c,-1),browAnchors(p,c,1)]
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' / '+b)

test('Sourcils · chaque ancre déplace le dessin de son côté sur les deux axes',()=>{
  const base=sample(),strand=fibres('Sourcils').slice(),lashes=fibres('Cils').slice()
  assert.equal(strand.length,970*45)
  assert.equal(browControls.length,26)
  for(const [side,suffix] of ['L','R'].entries()){
    const s=side?1:-1
    for(const [j,label] of ['Inner','Peak','Tail'].entries()){
      for(const [axis,key] of ['X','Y'].entries()){
        const next=sample({['brow'+label+key+suffix]:2})
        assert.deepEqual(next[1-side],base[1-side])
        for(let k=0;k<3;k++){
          near(next[side][k][0]-base[side][k][0],j===k&&!axis?s*2:0)
          near(next[side][k][1]-base[side][k][1],j===k&&axis?2:0)
        }
        // The anatomical left (+X) is generated first, on screen right.
        const q=fibres('Sourcils'),n=q.length/2
        assert.equal(q.length,strand.length)
        assert.deepEqual(q.subarray(side*n,(side+1)*n),strand.subarray(side*n,(side+1)*n))
        assert.ok(q.some((v,i)=>Math.abs(v-strand[i])>.1))
        assert.deepEqual(fibres('Cils'),lashes)
      }
    }
  }
  assert.deepEqual(sample(),base)
  assert.deepEqual(fibres('Sourcils'),strand)
  assert.deepEqual(neutral,pose())
})

test('Sourcils · la pente relève la queue, les ancres suivent le froncement',()=>{
  const c={browRoot:.5,browInset:1,browArc:.4,browHeight:.7}
  const base=sample(c),tilt={...c,browTiltL:8,browTiltR:-8}
  const next=sample(tilt)
  for(const [side,sign] of [[0,1],[1,-1]]){
    assert.ok(sign*(next[side][2][1]-base[side][2][1])>2)
    assert.ok(sign*(next[side][0][1]-base[side][0][1])< -2)
  }
  const geometry=group.getObjectByName('Sourcils').geometry
  const posed=sample(tilt,pose({frown:1}))
  assert.equal(group.getObjectByName('Sourcils').geometry,geometry)
  for(const [side] of posed.entries())assert.ok(posed[side][0][1]<next[side][0][1]-.1)
  assert.deepEqual(sample(tilt,pose()),next)
})

test('Sourcils · les valeurs hors curseur conservent une ligne ordonnée et des fibres finies',()=>{
  for(const s of [-1,1]){
    const extreme=Object.fromEntries(browControls.map(([k])=>[k,s*100]))
    const [l,r]=sample(extreme)
    for(const a of [l,r]){
      assert.ok(a.flat().every(Number.isFinite))
      assert.ok(Math.abs(a[0][0])<Math.abs(a[1][0])&&Math.abs(a[1][0])<Math.abs(a[2][0]))
    }
    const p=fibres('Sourcils')
    assert.ok(p.length>0&&p.every(Number.isFinite))
  }
})
