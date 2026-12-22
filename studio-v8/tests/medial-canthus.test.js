import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {profiles} from '../src/panel.js'
import {singleSurface,podDefaults} from '../src/cyclops.js'
import {createRig} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const mask=rig.medialMask
const sample=(values,innerRim)=>{
  const c={...profiles.Nova,...values,innerRim}
  return rig.pose(c,new Presence().snapshot(c)).positions.slice()
}

test('Coin interne · relief sur le retour humide, sans déplacer l’ouverture ni le coin externe',()=>{
  const base=sample({},0),p=sample({},1)
  assert.equal(mask.length,p.length/3*2)
  for(const eye of rig.eyes){
    const row=rig.sub.refine(eye.loops[4])
    const nose=row[88],temple=row[28]
    assert.equal(mask[2*nose],4)
    assert.equal(mask[2*temple],0)
    assert.ok(p[3*nose+2]-base[3*nose+2]>1)
  }
  for(let i=0,k=0;i<p.length;i+=3,k+=2){
    assert.equal(p[i],base[i])
    assert.equal(p[i+1],base[i+1])
    if(mask[k]){
      assert.ok(Math.abs(base[i])<30)
      assert.ok(p[i+2]>=base[i+2])
    }else assert.equal(p[i+2],base[i+2])
  }
  for(const q of [{blink:1},{subject:'cyclops',blink:1}])assert.deepEqual(sample(q,0),sample(q,1))
  assert.deepEqual(sample({},1.35),sample({},90))
})

test('Coin interne · les triangles suivent le pli et gardent leur orientation à la fermeture',()=>{
  const t=rig.sub.tri,region=[]
  for(let i=0;i<t.length;i+=3){
    if(mask[2*t[i]]||mask[2*t[i+1]]||mask[2*t[i+2]])region.push(i)
  }
  assert.ok(region.length>100)
  const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3()
  function area(p,q,n){
    a.fromArray(p,3*t[q])
    return n.fromArray(p,3*t[q+1]).sub(a).cross(b.fromArray(p,3*t[q+2]).sub(a)).length()
  }
  for(const profile of Object.values(profiles))for(const blink of [0,.35,.55,.72,1]){
    for(const y of [-.6,0,.7]){
      const c={...profile,blink,y},base=sample(c,0),p=sample(c,1.35)
      for(const q of region){
        const src=area(base,q,n0)
        if(src<1e-6)continue
        const dst=area(p,q,n1)
        assert.ok(dst>.3*src&&dst<3*src&&n0.dot(n1)>0)
      }
    }
  }
})

test('Cyclope · les anneaux portent les coordonnées et le relief de la caroncule de Nova',()=>{
  const c={...podDefaults,subject:'cyclops',podSurface:'tissue'}
  const p=sample(c,1),base=sample(c,0)
  const shell=singleSurface(rig,p,readFileSync('assets/ao.bin'))
  const {n,medial}=shell
  const raised=shell.update(p,c).slice(),flat=shell.update(base,c)
  // Loop 4 is six subdivisions away from the aperture (loop 6).
  const lid=rig.sub.refine(rig.eyes[0].loops[4])
  for(let j=0;j<n;j++){
    const k=6*n+j
    assert.equal(medial[2*k],mask[2*lid[j]])
    assert.equal(medial[2*k+1],mask[2*lid[j]+1])
    assert.equal(raised[3*k+2],p[3*lid[j]+2])
  }
  const corner=6*n+88,temple=6*n+28
  assert.ok(raised[3*corner+2]-flat[3*corner+2]>1)
  assert.equal(raised[3*temple+2],flat[3*temple+2])
  assert.ok(medial.subarray(2*19*n).every(x=>x===0))
  assert.ok(medial.every(Number.isFinite))
  const half=shell.update(sample({...c,blink:.55},1),c)
  assert.ok(half.every(Number.isFinite))
  assert.ok(Math.abs(half[3*corner+1]-raised[3*corner+1])>.1)
})
