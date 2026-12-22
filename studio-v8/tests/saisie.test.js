import test from 'node:test'
import assert from 'node:assert/strict'
import {tabs,readSettings,readCharacter} from '../src/panel.js'
import {benchControls} from '../src/bench.js'

const rows=Object.values(tabs).flat().filter(Array.isArray)
const roundTrip=values=>readCharacter(JSON.parse(JSON.stringify(readCharacter(values))))
test('les champs du personnage conservent leur précision et dépassent les curseurs',()=>{
  const values={}
  for(const [key,,min=-1,max=1] of rows){
    if(typeof min!=='number')continue
    values[key]=max+.123456
  }
  assert.deepEqual(roundTrip(values),values)
  const custom={earFlare:-3.56,zygoLeft:-1.234567,smileDelay:937.5,smileRelease:-512,
    pupilX:8.61,iris:.7123456,lipBalance:-1.4,fatViscosity:725.5,lowerSpread:2.17}
  assert.deepEqual(roundTrip(custom),custom)
  assert.deepEqual(readSettings({earFlare:-3.56,iris:.7123456}),{earFlare:-1,iris:.7123456})
})
test('un fichier étendu reste filtré et ignore les nombres illisibles',()=>{
  const invalid={jaw:NaN,blink:Infinity,smile:-Infinity,part:null,earSize:'25',
    skinTone:'blanc',subject:'constructor',junk:1,fatClock:{phase:.2},motion:true}
  assert.throws(()=>readCharacter(invalid))
  assert.deepEqual(readCharacter({...invalid,iris:2.17655,skinTone:'#b89074',subject:'face'}),
    {iris:2.17655,skinTone:'#b89074',subject:'face'})
})
test('les limites de course EyeMech restent actives après une saisie hors plage',()=>{
  for(const [key,,min,max] of benchControls){
    if(typeof min!=='number')continue
    assert.deepEqual(roundTrip({[key]:max+1}),{[key]:max})
    assert.deepEqual(roundTrip({[key]:min-1}),{[key]:min})
  }
})
test('les durées ne permettent ni inversion de l’horloge ni allocation sans limite',()=>{
  assert.deepEqual(roundTrip({speed:-3,smileRelease:-1e99,smileDelay:1e99,focal:180}),
    {speed:.001,smileRelease:-30000,smileDelay:30000,focal:179.99})
})
