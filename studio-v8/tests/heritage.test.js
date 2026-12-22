import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tabs} from '../src/panel.js'
import {benchControls} from '../src/bench.js'
import {defaults} from '../src/ref515/src/config.js'
import {defaults as original} from './fixtures/515/src/config.js'
import {movePoint} from '../src/ref515/src/handles.js'
import {browProfile,headX,tailX} from '../src/ref515/src/render/brow.js'

test('Archives · réglages et deux matières de la 5.15 intacts',()=>{
  const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
  assert.equal(sha('assets/iris.webp'),'3adeb3a0f2c1ff7a3a08dfd1862136bfc608d069423a09eeb887294ff37a7c7f')
  assert.equal(sha('assets/skin.webp'),'a8c82a33f102e72c0754557e13afb0f4c836a1e8e550433689c61b692d50163c')
  for(const [k,v] of Object.entries(original))assert.deepEqual(defaults[k],v,k)
})
test('Les 332 réglages de la V6.22 gardent leurs noms, plages et choix',()=>{
  const fields=[...Object.values(tabs).flat().filter(Array.isArray),...benchControls]
  const current=Object.fromEntries(fields.map(([id,,...domain])=>[id,domain]))
  const old=JSON.parse(readFileSync('tests/fixtures/controls622.json'))
  assert.equal(Object.keys(old).length,332)
  for(const [key,def] of Object.entries(old))assert.deepEqual(current[key],def,key)
})
test('Tangentes du gros plan · trois points fixes et dérivée au sommet',()=>{
  const original=browProfile(defaults,1)
  const patch=movePoint(defaults,1,7,0,0,1.4,true)
  const edited=browProfile({...defaults,...patch},1)
  assert.ok(patch.browPeakInR<0)
  assert.equal(patch.browPeakInR,patch.browPeakOutR)
  assert.equal(patch.browPeakIn,undefined)
  const f=x=>edited.column(x).y
  const p=edited.arc[0],h=.0001
  for(const x of [headX,p,tailX])assert.equal(f(x),original.column(x).y)
  assert.ok(Math.abs((f(p)-f(p-h))/h-(f(p+h)-f(p))/h)<.0001)
  assert.ok(Math.abs(f(p-3)-original.column(p-3).y)>.2)
  assert.equal(movePoint(defaults,1,7,0,0,1.4,false).browPeakOutR,undefined)
})
test('Aucun remplacement de scène en fonction du cadrage',()=>{
  for(const name of ['app','eye-closeup','quick-views','framing']){
    const source=readFileSync('src/'+name+'.js','utf8')
    assert.doesNotMatch(source,/orbitalPass|makeRenderer|eyeGate|ref515\/src\/render\/renderer/)
  }
})
