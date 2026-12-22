import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {profiles,readCharacter,readSettings} from '../src/panel.js'
import {opticalDefaults} from '../src/optics/aperture.js'
import {groomDefaults} from '../src/scalp.js'
import {createHumanGenerator} from '../src/random-human.js'
import {createRig} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'

function setup(){
  let seed=13949
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const c={...profiles.Naturel,...opticalDefaults,...groomDefaults,skinTone:'#b07d69',
    originEye:true,mode:'skin',subject:'face',referenceLight:26,sculpt515:{tilt:1},
    headYaw:-4,smile:.3,x:.2,blink:.1,motion:true,focal:23}
  const lab={c,refresh:values=>Object.assign(c,values),identityPanel:{style:'Naturel',sync(name){this.style=name}},
    quickViews:{current:'eye',reframe(){this.framed=true}}}
  return {lab,c,generator:createHumanGenerator(lab,next)}
}

test('la série reste éditable, préserve le regard et restitue le personnage initial',()=>{
  const {lab,c,generator}=setup()
  const original=structuredClone(c)
  assert.equal(generator.canRestore,false)
  for(let i=0;i<80;i++){
    const {irisTint,melanin,skinTone}=c
    generator.generate()
    assert.ok(generator.canRestore)
    assert.equal(lab.identityPanel.style,'')
    assert.notEqual(c.skinTone,skinTone)
    assert.ok(Math.abs(c.irisTint-irisTint)+Math.abs(c.melanin-melanin)>.3)
    const changes=Object.fromEntries(Object.entries(c).filter(([k,v])=>v!==original[k]&&k!=='sculpt515'))
    assert.deepEqual(readCharacter(changes),changes)
    assert.deepEqual(readSettings(changes),changes)
    for(const k of ['originEye','referenceLight','headYaw','smile','x','blink','motion','focal','pupil','sculpt515']){
      assert.deepEqual(c[k],original[k])
    }
  }
  assert.ok(lab.quickViews.framed)
  generator.restore()
  assert.equal(lab.identityPanel.style,'Naturel')
  assert.equal(generator.canRestore,false)
  assert.deepEqual(c,original)
})

test('une identité retouchée dans l’atelier devient la nouvelle base, la pose reste libre',()=>{
  const {generator,c}=setup()
  generator.generate()
  c.noseWidth=.9
  assert.equal(generator.canRestore,false)
  generator.restore()
  assert.equal(c.noseWidth,.9)
  generator.generate()
  c.smile=.8
  assert.ok(generator.canRestore)
  generator.restore()
  assert.equal(c.noseWidth,.9)
  assert.equal(c.smile,.8)
})

test('les tirages déforment le maillage V8 et permettent le retour exact',()=>{
  const {generator,c}=setup()
  const rig=createRig(JSON.parse(readFileSync('assets/head.json')))
  const motor=new Presence()
  const geometry=()=>rig.pose(c,motor.snapshot(c)).positions.slice()
  const start=geometry()
  for(let i=0;i<4;i++){
    generator.generate()
    const sample=geometry()
    assert.ok(sample.every(Number.isFinite))
    assert.ok(sample.some((x,j)=>Math.abs(x-start[j])>1))
  }
  generator.restore()
  assert.ok(geometry().every((x,j)=>Math.abs(x-start[j])<.0001))
})
