import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {score} from '../src/speech-fr.js'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {upperEdge,lowerEdge} from '../src/mouth.js'
import {lipIds} from '../src/lip-pose.js'

test('Parole · mots UTF-16, pauses et vitesse de lecture',()=>{
  const text='🔎 L’œil de Nova.  Papa boit un café.'
  const a=score(text),b=score(text,.5)
  assert.deepEqual(a.words.map(w=>w.text),['L’œil','de','Nova','Papa','boit','un','café'])
  assert.equal(b.duration,2*a.duration)
  for(const [i,w] of a.words.entries()){
    assert.equal(text.slice(w.index,w.index+w.text.length),w.text)
    assert.equal(a.sample(w.start).word,i)
    assert.deepEqual(a.sample(w.start),b.sample(2*w.start))
  }
  const pause=a.sample((a.words[2].end+a.words[3].start)/2)
  assert.deepEqual(pause,a.sample(a.duration))
  assert.deepEqual(a.sample(-1),pause)
  assert.ok(Object.values(pause.pose).every(x=>x===0))
  assert.equal(score(' ... ').duration,0)
})

test('Parole · trajectoire continue, réversible et sans fuite vers les réglages',()=>{
  const a=score('Papa boit un café. Maman me fait un bisou.')
  const symbols=new Set()
  let prev=a.sample(0)
  for(let i=1;i<=Math.ceil(a.duration*1000);i++){
    const frame=a.sample(i/1000)
    for(const [key,value] of Object.entries(frame.pose)){
      assert.ok(Number.isFinite(value))
      assert.ok(Math.abs(value-prev.pose[key])<.16,key)
    }
    symbols.add(frame.viseme)
    prev=frame
  }
  for(const key of ['M/P/B','OU','A','É','F/V','I'])assert.ok(symbols.has(key))
  const original=a.sample(.51)
  a.sample(.51).pose.jawOpen=400
  assert.deepEqual(a.sample(.51),original)
  for(const key of ['mouthWidth','lowerLip','smile','smileLeft','lowerArc'])assert.ok(!(key in original.pose))
})

test('Parole · fermeture bilabiale, appui labiodental et voyelles sur le maillage de Nova',()=>{
  const rig=createRig(JSON.parse(readFileSync('assets/head.json','utf8'))),motor=new Presence()
  function measure(sound){
    const s=score(sound)
    const {pose,viseme}=s.sample(.49*s.words[0].end)
    const c={...defaults,...pose}
    const p=rig.pose(c,motor.snapshot(c)).positions
    return {gap:p[3*upperEdge+1]-p[3*lowerEdge+1],depth:p[3*lipIds.lipUpper+2],viseme,bite:pose.lipBite}
  }
  for(const consonant of ['M','P','B'])assert.ok(measure(consonant).gap<=0)
  for(const consonant of ['F','V'])assert.ok(measure(consonant).bite>.7)
  const [a,e,i,o,u,ou]=['A','E','I','O','U','OU'].map(measure)
  assert.equal(new Set([a,e,i,o,u,ou].map(x=>x.viseme)).size,6)
  assert.ok(a.gap>o.gap&&o.gap>i.gap&&u.gap>0)
  assert.ok(ou.depth>u.depth&&u.depth>i.depth+2)
})
