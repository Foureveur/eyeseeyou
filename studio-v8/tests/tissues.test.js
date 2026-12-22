import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles,readSettings,tabs} from '../src/panel.js'
import {benchControls} from '../src/bench.js'
import {Presence} from '../src/presence/index.js'
import {smileMuscles} from '../src/smile-muscles.js'
import {microSmile,frankSmile,sampleSmile} from '../src/smile-cycle.js'
import {oralBorder} from '../src/lining.js'
import {noseControls,noses} from '../src/nose.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const corner=3*oralBorder(data.tri)[115]
const pose=(c,phase)=>{
  const vars=phase==null?c:{...c,...sampleSmile(c,phase)}
  return rig.pose(vars,motor.snapshot(vars)).positions.slice()
}
const tissue=['skinGlide','skinViscosity','fatMobility','lipAnchor','lipRoll','modiolus','lowerSpread','depressorLeft','depressorRight','mentalisLeft','mentalisRight']
const base={...profiles.Nova,...frankSmile}
test('les commandes du nez et des attaches traversent la sauvegarde',()=>{
  const keys=['orbitalWall','canthusWrap','canthusTilt','faceOval','templeInset','sideTurn','turnStart','earPlane','radixFlow','chinLift','philtrumDepth','philtrumLength','philtrumWidth','philtrumRidge',
    'toothSize','lowerFan','lowerRecoil','tongueOut','tongueSide','tongueUp','smileStyle','restraint','rollUpper','rollLower','lipSeal','lipTransfer','lipRake','lipPitch','lipCover','lipFascia','lipWrap','lipTension','templeRound',...noseControls.map(([k])=>k),...tissue]
  for(const settings of Object.values(noses)){
    const patch=Object.fromEntries(keys.map(k=>[k,settings[k]??base[k]]))
    assert.deepEqual(readSettings(JSON.parse(JSON.stringify(patch))),patch)
  }
  const fields=[...Object.values(tabs).flat().filter(Array.isArray),...benchControls]
  for(const k of keys)assert.equal(fields.filter(([id])=>id===k).length,1)
  for(const k of ['corneaRelief','lashFollow','tearFold'])assert.equal(fields.filter(([id])=>id===k).length,1)
  assert.equal(new Set(fields.map(([k])=>k)).size,345+3)
})
test('pendant la montée le muscle précède la peau, puis la graisse. Ordre inverse au retour',()=>{
  const c={...base,skinViscosity:1.6}
  const track=t=>smileMuscles({...c,...sampleSmile(c,t)}).left
  assert.ok(track(.2).surface<track(.2).muscle)
  assert.ok(track(.2).pad<track(.2).deepPad)
  assert.ok(track(.79).surface>track(.79).muscle)
  assert.ok(track(.79).pad>track(.79).deepPad)
  for(const t of [0,.45,1])assert.deepEqual(pose(c,t),pose({...c,skinViscosity:0},t))
  const p=pose(c,.2)
  pose(c,.9)
  assert.deepEqual(p,pose(c,.2))
  assert.notDeepEqual(p,pose({...c,skinViscosity:0},.2))
})
test('chaque attache modifie la pose active et laisse intact le repos',()=>{
  const rest=pose(profiles.Nova),active=pose(base)
  for(const key of tissue.filter(k=>k!=='skinViscosity')){
    assert.deepEqual(pose({...profiles.Nova,[key]:0}),rest,key)
    assert.notDeepEqual(pose({...base,[key]:0}),active,key)
  }
})
test('le sourire fermé tire davantage le coin que le centre et conserve le recouvrement projeté',()=>{
  for(const c of Object.values(profiles)){
    const rest=pose(c)
    for(const goal of [microSmile,{smile:.74},{smile:1}]){
      const p=pose({...c,...goal})
      assert.ok(p[corner+1]-rest[corner+1]>2*(p[3*520+1]-rest[3*520+1]))
      assert.ok(p[3*520+1]<p[3*523+1])
      assert.ok(p[3*520+2]<p[3*523+2])
    }
    const p=pose({...c,...frankSmile})
    assert.ok(p[3*520+1]>p[3*523+1]+2)
  }
})
test('les microexpressions mobilisent le pli progressivement et le côté au repos reste calme',()=>{
  const small=smileMuscles({...base,...microSmile,smileRight:0})
  assert.equal(small.right.pull,0)
  assert.ok(small.left.compression<.06)
  const full=smileMuscles(base)
  assert.ok(full.left.compression>.8)
})
