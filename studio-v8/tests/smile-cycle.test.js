import test from 'node:test'
import assert from 'node:assert/strict'
import {frankSmile,sampleSmile} from '../src/smile-cycle.js'

const target=Object.freeze({
  smile:.81,cheek:.16,part:.35,mouthOpen:.75,jawOpen:.4,
  smileEyes:.8,smilePad:1.55,jawFollow:.7,
  x:.2,y:.6,blink:.3,protrusion:.45
})

test('le sourire retrouve la pose cible et laisse les réglages indépendants intacts',()=>{
  const peak=sampleSmile(target,.45)
  assert.deepEqual({...target,...peak},target)
  for(const key of ['jawFollow','x','y','blink','protrusion'])assert.ok(!(key in peak))
  assert.deepEqual(sampleSmile({smile:0},.45),frankSmile)
  assert.deepEqual(sampleSmile(target,0),sampleSmile(target,1))
  for(const key of ['smile','cheek','part','mouthOpen','jawOpen']){
    assert.equal(sampleSmile(target,0)[key],0)
  }
})

test('la traction précède l’ouverture, la joue se détend après les lèvres',()=>{
  const early=sampleSmile(target,.08),late=sampleSmile(target,.95)
  assert.ok(early.smile>0&&early.cheek>0)
  assert.equal(early.mouthOpen,0)
  assert.equal(early.jawOpen,0)
  assert.equal(late.smile,0)
  assert.equal(late.mouthOpen,0)
  assert.ok(late.cheek>0)
  const noCoupling=sampleSmile({...target,smileEyes:0,smilePad:0},.28)
  assert.equal(noCoupling.smileEyes,0)
  assert.equal(noCoupling.smilePad,0)
})

test('une même phase reste reproductible dans les deux sens sans saut ni dépassement',()=>{
  const poses=Array.from({length:1001},(_,i)=>sampleSmile(target,i/1000))
  for(let i=1000;i>0;i--){
    assert.deepEqual(sampleSmile(target,i/1000),poses[i])
    for(const [key,value] of Object.entries(poses[i])){
      assert.ok(value>=0&&value<=target[key],key)
      const step=value-poses[i-1][key]
      assert.ok(Math.abs(step)<.009*target[key],key)
      assert.ok(i<=450?step>=0:step<=0,key)
    }
  }
})

test('sourire retenu · la pression précède l’ouverture, le roulement se détend par étapes',()=>{
  const c={...target,smileStyle:'held',restraint:.82,smileDelay:85,smileRelease:-45}
  const onset=sampleSmile(c,.14),closed=sampleSmile(c,.31),release=sampleSmile(c,.47)
  assert.ok(onset.smileTracks.left.smile>onset.smileTracks.right.smile)
  assert.ok(closed.lipSeal>.63&&closed.rollUpper>.35&&closed.rollLower>.45)
  assert.equal(closed.jawOpen+closed.mouthOpen+closed.part,0)
  assert.ok(release.lipSeal<.1&&release.rollUpper<release.rollLower)
  assert.ok(sampleSmile(c,.65).mouthOpen>.65)
  assert.equal(sampleSmile({...c,restraint:0},.31).lipSeal,0)
  assert.deepEqual(sampleSmile(c,0),sampleSmile(c,1))
  assert.deepEqual(sampleSmile(c,.14),onset)
})
