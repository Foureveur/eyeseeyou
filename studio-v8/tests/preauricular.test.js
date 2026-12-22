import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {createRig,structure,defaults} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8'))
const rig=createRig(data),frame=new Presence().snapshot(defaults)
const sample=(profile,earPlane)=>rig.pose({...profile,earPlane},frame).positions.slice()
const equal=(x,y)=>assert.ok(Math.abs(x-y)<.00003,x+' vs '+y)

test('Plan auriculaire · les deux pavillons se déplacent en bloc, même après sculpture',()=>{
  const profile={...profiles.Eliott,earFlare:.8,earSize:-.35,earLobe:.7}
  sample(profile,0)
  const base=rig.rest.slice()
  sample(profile,1)
  for(const s of [-1,1])for(const [a,b] of [[69,200],[221,401]]){
    for(let id=a;id<=b;id++){
      const i=3*(3800+id-(s<0?(id<221?2074:2072):0))
      equal(rig.rest[i]-base[i],-s*3.8)
      equal(rig.rest[i+1],base[i+1])
      equal(rig.rest[i+2]-base[i+2],-2.15)
    }
  }
  for(const id of [...data.left.flat(),...data.right.flat()]){
    const i=3*id
    assert.deepEqual(rig.rest.slice(i,i+3),base.slice(i,i+3))
  }
  for(let i=0;i<base.length;i+=3)if(data.positions[i+1]>=59||data.positions[i+2]<=-122){
    for(let k=i;k<i+3;k++)assert.equal(rig.rest[k],base[k])
  }
  sample(profile,0)
  assert.deepEqual(rig.rest,base)
})

test('Plan auriculaire · la course maximale ne tire aucun sommet de la mandibule',()=>{
  const buf=readFileSync('assets/atlas.bin')
  let offset=buf.byteOffset
  for(const [name,,n,t] of data.groups){
    if(name==='Mandible'){
      const input=Float32Array.from(new Int16Array(buf.buffer,offset,3*n),v=>v/128)
      const before=input.slice(),after=input.slice()
      structure(data,{...defaults,earPlane:0})(input,before)
      structure(data,{...defaults,earPlane:1.6})(input,after)
      assert.deepEqual(after,before)
      return
    }
    offset+=6*(n+t)
  }
  assert.fail('Mandibule introuvable')
})

test('Plan auriculaire · la tempe se resserre sans replier la surface des quatre profils',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),restNormal=new Vector3()
  const normal=(p,i,j,k)=>{
    a.fromArray(p,i)
    return b.fromArray(p,j).sub(a).cross(c.fromArray(p,k).sub(a)).normalize()
  }
  function temple(p){
    let x=0
    for(let i=0;i<p.length;i+=3)if(Math.abs(p[i+1]-10)<1)x=Math.max(x,p[i])
    return x
  }
  for(const profile of Object.values(profiles)){
    const base=sample(profile,0),posed=sample(profile,1.6)
    if(profile===profiles.Nova){
      const narrowing=temple(base)-temple(sample(profile,1))
      assert.ok(narrowing>3&&narrowing<4)
    }
    for(let q=0;q<data.tri.length;q+=3){
      const i=data.tri[q]*3,j=data.tri[q+1]*3,k=data.tri[q+2]*3
      if(Math.abs(base[i])<40)continue
      restNormal.copy(normal(base,i,j,k))
      assert.ok(restNormal.dot(normal(posed,i,j,k))>.85)
    }
  }
})
