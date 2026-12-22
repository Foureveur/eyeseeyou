import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {makeHair} from '../src/hair.js'
import {groomDefaults} from '../src/scalp.js'
import {lashes} from '../src/ref515/src/render/follicles.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const group=new T.Group(),engine=new Presence()
const c={...defaults,...groomDefaults,originEye:true,ridgeProjection:1,ridgeHeight:.3,
  spacing:56,canthusWrap:0,canthusTilt:0,opening:0,iris:5.54/15.7468,pupil:.385,limbus:.52}
const rest=rig.pose(c,engine.snapshot(c)).positions.slice()
const cook=makeHair(T,group,data,rest,rig.eyes)
const count=lashes().length/8

// Garder exactement la même peau pour les deux gains, y compris en visée dissociée.
function pose(y,{left=y,right=y,blink=0}={}){
  const cfg={...c,y,blink},frame=engine.snapshot(cfg)
  frame.left=engine.snapshot({...cfg,y:left}).left
  frame.right=engine.snapshot({...cfg,y:right}).right
  const p=rig.pose(cfg,frame).positions
  function sample(lashFollow){
    cook(p,{...cfg,lashFollow},true,frame)
    const {position,normal}=group.getObjectByName('Cils').geometry.attributes
    return {xyz:position.array.slice(),normal:normal.array.slice()}
  }
  return [sample(0),sample(1)]
}

// Les deux bords du ruban partagent le même point 3D avant projection.
function length(xyz,start,end){
  let total=0
  for(let k=start+6;k<=end;k+=6)
    total+=Math.hypot(xyz[k]-xyz[k-6],xyz[k+1]-xyz[k-5],xyz[k+2]-xyz[k-4])
  return total
}

function checkFollow([off,on],left,right){
  const a=off.xyz,b=on.xyz,stride=a.length/count
  for(let i=0;i<count;i++){
    const start=i*stride,end=start+stride-6
    // Le premier groupe (+X) reçoit frame.right, le second frame.left.
    const direction=i<count/2?right:left
    assert.deepEqual(b.subarray(start,start+6),a.subarray(start,start+6),'Racine du cil '+i)
    assert.ok(Math.abs(length(b,start,end)-length(a,start,end))<1e-5,'Longueur du cil '+i)
    if(direction===0)assert.deepEqual(b.subarray(start,end+6),a.subarray(start,end+6))
    else assert.ok(direction*(b[end+1]-a[end+1])>0,'Sens de la pointe du cil '+i)
  }
}

test('Cils V8 · les pointes suivent le regard en bas et en haut puis retrouvent le neutre',()=>{
  const [off,neutral]=pose(0)
  assert.deepEqual(neutral,off)
  for(const y of [-1,1]){
    checkFollow(pose(y),y,y)
    assert.deepEqual(pose(0)[1],neutral)
  }
})

test('Cils V8 · chaque œil suit sa propre visée verticale',()=>{
  checkFollow(pose(0,{left:-1}),-1,0)
  checkFollow(pose(0,{right:1}),0,1)
})

test('Cils V8 · le suivi disparaît à la fermeture complète',()=>{
  for(const y of [-1,1]){
    const [off,on]=pose(y,{blink:1})
    assert.deepEqual(on,off)
  }
})
