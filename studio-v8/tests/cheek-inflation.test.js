import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {createRig,defaults,neutral} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {createFaceTracking} from '../src/face-tracking.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,
  raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const frame=new Presence().snapshot(defaults)
const still=createFaceTracking().sample(null,0)
// Reproduce a legacy mirror packet with no per-side channels.
delete still.puffL
delete still.puffR

function pose(values={}){
  const c={...defaults,...values,mode:'split'}
  const {positions,changed}=rig.pose(c,frame)
  update(c,changed,frame,rig.eyes,positions,rig.tissue.fat)
  return positions.slice()
}

// HM08 anatomical right (.r) is screen left (−X).
function layers(){
  const snapshot={}
  for(const [side,suffix] of [['L','.r'],['R','.l']]){
    for(const name of ['Bucinator','Superficial medial cheek fat']){
      const g=rig.groups.find(g=>g.mesh.name===name+suffix)
      snapshot[name+side]=g.attr.array.slice()
    }
  }
  return snapshot
}

function expansion(a,b,s){
  let outward=0,forward=0,peak=0
  for(let i=0;i<a.length;i+=3){
    const u=s*a[i],y=a[i+1],z=a[i+2]
    if(u<26||u>60||y< -76||y> -25||z< -25)continue
    const dx=s*(b[i]-a[i]),dy=b[i+1]-y,dz=b[i+2]-z
    outward=Math.max(outward,dx)
    forward=Math.max(forward,dz)
    peak=Math.max(peak,Math.hypot(dx,dy,dz))
  }
  return {outward,forward,peak}
}

test('Gonflement · une joue à la fois, sans déplacer les globes ni les paupières',()=>{
  for(const key of ['puffL','puffR']){
    assert.equal(defaults[key],0)
    assert.equal(neutral[key],0)
  }
  const rest=pose(),centers=rig.eyes.map(e=>e.center.slice())
  for(const [key,s] of [['puffL',-1],['puffR',1]]){
    const p=pose({[key]:1})
    const {outward,forward}=expansion(rest,p,s)
    assert.ok(outward>1&&forward>1,key+' · volume insuffisant')
    assert.ok(expansion(rest,p,-s).peak<.05,key+' · joue opposée')
    assert.deepEqual(rig.eyes.map(e=>e.center),centers)
    for(const e of rig.eyes)for(const id of [...e.upper,...e.lower]){
      for(let i=3*id;i<3*id+3;i++)assert.equal(p[i],rest[i])
    }
  }
  assert.deepEqual(pose(),rest)
})

test('Gonflement · muscle et graisse changent de côté sans déplacer les os ni les dents',()=>{
  pose()
  const rest=layers()
  const fixed=rig.groups.filter(g=>g.layer==='bone'||g.layer==='teeth')
  assert.ok(fixed.some(g=>g.mesh.name==='Mandible'))
  const bones=fixed.map(g=>g.attr.array.slice())
  for(const [side,s] of [['L',-1],['R',1]]){
    pose({['puff'+side]:1})
    const current=layers()
    for(const [key,a] of Object.entries(rest)){
      const active=key.endsWith(side)
      const {peak}=expansion(a,current[key],active?s:-s)
      assert.ok(active?peak>.1:peak<.05,side+' · '+key+' · '+peak+' mm')
    }
    fixed.forEach((g,i)=>assert.deepEqual(g.attr.array,bones[i],g.mesh.name))
  }
  pose()
  assert.deepEqual(layers(),rest)
})

test('Gonflement · le miroir prioritaire respecte le zéro et le signal global historique',()=>{
  const cases=[
    [.62,.62,{puff:.62}],
    [0,.83,{puff:.62,puffL:0,puffR:.83}],
    [.83,0,{puff:.62,puffL:.83,puffR:0}]
  ]
  // Changing sides without changing the global pressure must invalidate
  // the atlas cache even when no identity control changed between frames.
  const expected=cases.map(([puffL,puffR])=>({skin:pose({puffL,puffR}),tissue:layers()}))
  for(const [i,[,,packet]] of cases.entries()){
    const mirrored=pose({puffL:1,puffR:1,mimic:{...still,...packet}})
    assert.deepEqual(mirrored,expected[i].skin)
    assert.deepEqual(layers(),expected[i].tissue)
  }
})

test('Gonflement · pression progressive sans retournement des triangles des joues',()=>{
  const t=data.tri,a=new THREE.Vector3(),b=new THREE.Vector3()
  const n0=new THREE.Vector3(),n1=new THREE.Vector3()
  function normal(p,i,j,k,n){
    a.fromArray(p,i)
    return n.fromArray(p,j).sub(a).cross(b.fromArray(p,k).sub(a))
  }
  const rest=pose()
  let previous=0
  for(const pressure of [.05,.25,.5,.75,1]){
    const p=pose({puffL:pressure,puffR:pressure})
    const peak=expansion(rest,p,1).peak
    assert.ok(peak>previous,'Pression '+pressure)
    previous=peak
    let checked=0
    for(let q=0;q<t.length;q+=3){
      const i=3*t[q],j=3*t[q+1],k=3*t[q+2]
      const u=Math.abs(rest[i]),y=rest[i+1],z=rest[i+2]
      if(u<26||u>60||y< -76||y> -25||z< -25)continue
      normal(rest,i,j,k,n0)
      if(n0.lengthSq()<1e-12)continue
      normal(p,i,j,k,n1)
      assert.ok(n0.dot(n1)>0,'Triangle '+q/3+' à '+pressure)
      checked++
    }
    assert.ok(checked>100)
  }
  assert.deepEqual(pose(),rest)
})
