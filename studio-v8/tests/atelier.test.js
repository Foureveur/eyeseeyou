import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tabs,readSettings,profiles,behaviour} from '../src/panel.js'
import {groomDefaults,follicles,interpolate} from '../src/scalp.js'
import {opticalDefaults} from '../src/optics/aperture.js'
import {axes,axisDefaults,mapOutput,sampleGaze} from '../src/presence/performance.js'
import {podDefaults,singleSurface} from '../src/cyclops.js'
import {skinLooks} from '../src/materials.js'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'

test('tous les réglages ont une valeur initiale valide et une clé cohérente',()=>{
  const keys=Object.values(tabs).flat().filter(Array.isArray).map(row=>row[0])
  assert.deepEqual(keys.filter((k,i)=>keys.indexOf(k)!==i),['azimuth'])
  const base={...defaults,...axisDefaults,...podDefaults,mouthWidth:0,mouthCurve:0,mouthOpen:0,mouthCorners:0,upperLip:0,lowerLip:0,skinTone:'#b07d69',...groomDefaults,...behaviour,...opticalDefaults,...skinLooks.Naturelle,azimuth:-33,focal:23,speed:1}
  const parsed=readSettings(base)
  for(const key of keys){
    assert.ok(Object.hasOwn(parsed,key),key)
    assert.equal(parsed[key],base[key],key)
  }
  assert.deepEqual(readSettings({hairColour:'#ff9300',masculine:3,pupilOther:'cat',iris:NaN,
    pupilX:3.75,personality:'unknown',earFlare:-9,hairLength:-12,unsafe:32}),
    {hairColour:'#ff9300',masculine:1,pupilOther:'cat',pupilX:3.75,earFlare:-1,hairLength:2})
  assert.throws(()=>readSettings({pupilShape:'toString',hairColour:'here'}))
})

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const sample=cfg=>rig.pose(cfg,motor.snapshot(cfg)).positions.slice()
test('courbe, commissures et ouverture centrale restent indépendantes',()=>{
  const top=520*3+1,bottom=523*3+1
  for(const profile of [profiles.Eliott,profiles.Nova]){
    const rest=sample(profile),open=sample({...profile,mouthOpen:1})
    const arc=sample({...profile,mouthCurve:1}),outer=sample({...profile,mouthCorners:1})
    assert.ok(open[top]-rest[top]>2&&open[bottom]-rest[bottom]<-2)
    for(const i of [top,bottom]){
      assert.ok(Math.abs(outer[i]-rest[i])<.1)
      assert.ok(arc[i]-rest[i]<-2)
    }
    assert.deepEqual(rest,sample(profile))
  }
})
test('le cyclope conserve un seul bord libre et suit la fermeture',()=>{
  const c={...defaults,...podDefaults,subject:'cyclops'}
  const p=sample(c),shell=singleSurface(rig,p,readFileSync('assets/ao.bin'))
  const a=shell.update(p,c).slice()
  const b=shell.update(sample({...c,blink:1}),c)
  assert.ok(a.every(Number.isFinite)&&b.every(Number.isFinite))
  assert.ok(a.some((x,i)=>Math.abs(x-b[i])>1))
  const edges=new Map(),idx=shell.indices
  for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++){
    const x=idx[i+k],y=idx[i+(k+1)%3]
    assert.ok(x>=0&&x<a.length/3&&x!==y)
    const key=Math.min(x,y)+','+Math.max(x,y)
    edges.set(key,(edges.get(key)??0)+1)
  }
  const free=[...edges].filter(([,n])=>n===1)
  assert.equal(free.length,shell.n)
  assert.ok(free.every(([key])=>key.split(',').every(i=>+i<shell.n)))
  assert.ok([...edges.values()].every(n=>n===1||n===2))
})
test('les six axes échantillonnent le moteur une fois et respectent les courses inversées',()=>{
  const engine=new Presence()
  const cfg={...defaults,...behaviour,...axisDefaults,motion:true}
  const {mech,output}=sampleGaze(engine,cfg,1/60)
  assert.equal(output.seq,mech.seq)
  assert.equal(output.time,mech.time)
  for(const key of axes)assert.equal(output.values[key],mech[key])
  const mapped=mapOutput(mech,{TRDrive:'manual',TRManual:.25,TRStart:.8,TREnd:.2,
    xDrive:'manual',xManual:-8,yDrive:'manual',yManual:Infinity})
  assert.equal(mapped.travel.TR,.65)
  assert.equal(mapped.travel.x,0)
  assert.equal(mapped.travel.y,.5)
  assert.equal(mapped.values.TL,mech.TL)
})
test('Eliott est une autre base, les pavillons restent locaux et les deux côtés suivent',()=>{
  const a=sample(defaults),b=sample({...defaults,masculine:1})
  assert.ok(a.some((x,i)=>Math.abs(x-b[i])>4))
  const original=sample(profiles.Eliott)
  for(const key of ['earFlare','earSize','earLobe']){
    const altered=sample({...profiles.Eliott,[key]:1})
    const sides=new Set()
    for(let i=0;i<original.length;i+=3){
      const diff=Math.hypot(...altered.subarray(i,i+3).map((v,j)=>v-original[i+j]))
      if(diff<.001)continue
      assert.ok(Math.abs(original[i])>52)
      if(diff>.5)sides.add(Math.sign(original[i]))
    }
    assert.equal(sides.size,2)
  }
  assert.deepEqual(sample(profiles.Eliott),original)
})
test('les racines restent sur la tête à travers le changement de morphologie',()=>{
  const a=sample(defaults),b=sample(profiles.Eliott)
  const roots=follicles(a,data.tri)
  const pa=new Float32Array(roots.ids.length),pb=pa.slice()
  interpolate(a,roots,pa)
  interpolate(b,roots,pb)
  assert.ok(pa.length>30000&&pa.length<300000)
  assert.ok(pb.every(Number.isFinite))
  assert.ok(pb.some((x,i)=>Math.abs(x-pa[i])>.5))
  for(let i=0;i<pa.length;i+=3){
    const w=roots.weights
    assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]-1)<1e-6)
  }
})
