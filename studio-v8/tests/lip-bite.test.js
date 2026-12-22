import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {profiles} from '../src/panel.js'
import {biteAmount} from '../src/lip-bite.js'

test('Morsure · relâchement progressif avec la langue ou l’ouverture',()=>{
  assert.equal(biteAmount({}),0)
  assert.equal(biteAmount({lipBite:3}),1)
  for(const key of ['jawOpen','part','mouthOpen','tongueOut']){
    const values=[0,.18,.31,.48,.65].map(x=>biteAmount({lipBite:.83,[key]:x}))
    assert.equal(values[0],.83)
    assert.equal(values.at(-1),0)
    assert.ok(values.every((v,i)=>!i||v<values[i-1]))
  }
})
test('Morsure · pas de pénétration des deux incisives médianes dans la lèvre inférieure et sa muqueuse',()=>{
  const rows=JSON.parse(execFileSync(process.execPath,['scripts/mesure-morsure.mjs','--no-plate','--json'],{encoding:'utf8'}))
  assert.equal(rows.length,6*Object.keys(profiles).length)
  for(const name of Object.keys(profiles))assert.equal(rows.filter(r=>r.profile===name).length,6)
  for(const r of rows){
    const key=[r.profile,r.side,r.lipBite].join(' ')
    assert.equal(r.liningPairs+r.skinPairs,0,key)
    assert.ok(r.skin>0&&r.lining>0,key)
    if(r.lipBite===1)assert.ok(r.skin<.3&&r.lining<.3,key)
  }
})
