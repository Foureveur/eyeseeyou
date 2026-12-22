import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {profiles,readCharacter} from '../src/panel.js'
import {vaultControls,vaultLooks,vaultDefaults,vault16,sculptVault} from '../src/vault.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const atlas=readFileSync('assets/atlas.bin')
let j=atlas.byteOffset
for(const [name,layer,n,t] of data.groups){
  if(/^(Frontal|Parietal|Occipital|Temporal) bone|^Mandible|^Frontalis muscle/.test(name)){
    const base=Float32Array.from(new Int16Array(atlas.buffer,j,3*n),x=>x/128)
    rig.groups.push({mesh:{name},layer,base,rest:base.slice()})
  }
  j+=6*(n+t)
}
const frame=new Presence().snapshot(defaults)
const sample=c=>rig.pose({...defaults,...c},frame).positions.slice()
const controls=vaultControls.filter(Array.isArray)

test('15 commandes indépendantes enregistrables au-delà des glissières',()=>{
  assert.equal(controls.length,15)
  assert.equal(sculptVault(vault16),null)
  for(const [k,,,max=1] of controls){
    const c={[k]:3.52*max}
    assert.deepEqual(readCharacter(c),c)
    const base=k==='vaultLink'?{vaultWidth:20}:{}
    const p=sample(base),a=sample({...base,...c})
    assert.ok(a.every(Number.isFinite)&&a.some((x,i)=>Math.abs(x-p[i])>.5),k)
  }
  const extreme=Object.fromEntries(controls.map(([k],i)=>[k,i%2?Number.MAX_VALUE:-Number.MAX_VALUE]))
  assert.ok(sample(extreme).every(Number.isFinite))
  assert.deepEqual(readCharacter(extreme),extreme)
})

test('mesures à partir des os et déformation commune avec le cuir chevelu',()=>{
  const base=sample({}),d=rig.dimensions
  const maxY=p=>p.reduce((m,v,i)=>i%3===1?Math.max(m,v):m,-Infinity)
  assert.ok(d.width>100&&d.height>85&&d.length>145)
  for(const [k,axis] of [['vaultWidth','width'],['vaultHeight','height'],['vaultLength','length']]){
    sample({[k]:12})
    assert.ok(rig.dimensions[axis]>d[axis]+2,k)
    sample({[k]:-12})
    assert.ok(rig.dimensions[axis]<d[axis]-.5,k)
  }
  const up=sample({vaultSize:115})
  for(const k of ['width','height','length'])assert.ok(rig.dimensions[k]>d[k]+3,k)
  assert.ok(maxY(up)>maxY(base)+10)
  assert.equal(rig.shape({...defaults,vaultSize:115}),false)
  assert.deepEqual(sample({}),base)
  assert.deepEqual(rig.dimensions,d)
})

test('couplage désactivé, le crâne ne déplace ni les globes, ni les bords palpébraux, ni les pavillons, ni la mandibule',()=>{
  const jaw=rig.groups.find(g=>g.mesh.name==='Mandible')
  const ears=[]
  for(const side of [-1,1])for(const [start,end] of [[69,200],[221,401]]){
    for(let i=start;i<=end;i++)ears.push(3*(3800+i-(side<0?(i<221?2074:2072):0)))
  }
  for(const profile of Object.values(profiles)){
    const c={...profile,vaultLink:0,blink:.88,smile:.64,cheek:.3}
    const p=sample(c),original=rig.rest.slice(),mandible=jaw.rest.slice()
    const eyes=rig.eyes.map(e=>e.center.slice())
    for(const look of Object.values(vaultLooks)){
      const q=sample({...c,...look,vaultLink:0})
      assert.deepEqual(jaw.rest,mandible)
      for(const [index,eye] of rig.eyes.entries()){
        assert.deepEqual(eye.center,eyes[index])
        for(const v of [...eye.upper,...eye.lower]){
          for(let k=v*3;k<3*v+3;k++)assert.equal(q[k],p[k])
        }
      }
      for(const i of ears)for(let k=i;k<i+3;k++)assert.equal(rig.rest[k],original[k])
    }
  }
})

test('La base est réversible et le cyclope ignore la boîte crânienne',()=>{
  const c={subject:'cyclops'}
  assert.equal(sculptVault({...c,...vaultLooks.Haute}),null)
  const before=sample(c)
  sample(vaultLooks.Allongée)
  assert.deepEqual(sample({...c,...vaultLooks.Ample}),before)
  assert.deepEqual(vaultLooks.Base,vaultDefaults)
})
