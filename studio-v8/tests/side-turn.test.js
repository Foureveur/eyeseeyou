import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {createRig,structure} from '../src/rig.js'
import {profiles,frankSmile} from '../src/panel.js'
import {oralBorder} from '../src/lining.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8'))
const rig=createRig(data),frame=new Presence().snapshot(profiles.Nova)
const lips=oralBorder(data.tri)
const smile={...frankSmile,blink:.45}
// Both buffers are reused by the next pose.
const sample=(c,sideTurn,turnStart=0)=>rig.pose({...c,sideTurn,turnStart},frame).positions.slice()

test('Virage latéral · déplacement symétrique juste après le canthus, départ réglable',()=>{
  const base=sample(profiles.Nova,0)
  const normal=sample(profiles.Nova,1)
  const early=sample(profiles.Nova,1,-4),late=sample(profiles.Nova,1,6)
  // HM08 pairs from the first exposed strips of skin to the temple. The
  // neutral face is asymmetric, so compare offsets rather than positions.
  for(const [a,b] of [[85,2267],[147,2323],[185,2359],[193,2367],[215,2388],[256,2423]]){
    for(let k=0;k<3;k++){
      const i=3*a+k,j=3*b+k
      const diff=(normal[i]-base[i])-(k===0?-1:1)*(normal[j]-base[j])
      assert.ok(Math.abs(diff)<.01,'Asymétrie au sommet '+a)
    }
  }
  const i=3*2323 // just outside the last protected lid loop
  const angle=p=>Math.atan2(p[3*2205+2]-p[i+2],p[i]-p[3*2205])
  assert.ok(angle(normal)>angle(base),'La pente doit augmenter près du coin')
  assert.ok(angle(early)>angle(late),'La pente doit suivre le réglage de départ')
  assert.deepEqual(sample(profiles.Nova,0,-4),base)
})

test('Virage latéral · cage palpébrale, yeux, pavillons et lèvres inchangés en expression',()=>{
  const c={...profiles.Eliott,...smile,earSize:.35,earFlare:.3}
  const before=sample(c,0),rest=rig.rest.slice(),centers=rig.eyes.map(e=>e.center.slice())
  const protectedIds=[...data.left.flat(),...data.right.flat()]
  for(const s of [-1,1])for(const [a,b] of [[69,200],[221,401]]){
    for(let id=a;id<=b;id++)protectedIds.push(3800+id-(s<0?(id<221?2074:2072):0))
  }
  for(const start of [-4,6]){
    const after=sample(c,1.5,start)
    assert.deepEqual(rig.eyes.map(e=>e.center),centers)
    for(const id of protectedIds)for(let k=3*id;k<3*id+3;k++)assert.equal(rig.rest[k],rest[k],'Cage '+id)
    for(const id of lips)for(let k=3*id;k<3*id+3;k++)assert.ok(Math.abs(after[k]-before[k])<.01,'Lèvre '+id)
  }
  assert.deepEqual(sample(c,0),before)
})

test('Courbure · les deux bords de chaque œil restent en place pendant la fermeture',()=>{
  for(const profile of Object.values(profiles))for(const blink of [0,.5,1]){
    const c={...profile,blink},before=sample(c,0),after=sample(c,1)
    for(const eye of rig.eyes)for(const id of [...eye.upper,...eye.lower]){
      const k=3*id
      for(let j=k;j<k+3;j++)assert.equal(after[j],before[j])
    }
  }
})

test('Courbure · la mandibule conserve sa forme au réglage maximal',()=>{
  const buf=readFileSync('assets/atlas.bin')
  let offset=buf.byteOffset
  for(const [name,,n,t] of data.groups){
    if(name==='Mandible'){
      const input=Float32Array.from(new Int16Array(buf.buffer,offset,3*n),v=>v/128)
      const before=input.slice(),after=input.slice()
      structure(data,{...profiles.Nova,sideTurn:0})(input,before)
      structure(data,{...profiles.Nova,sideTurn:1.5,turnStart:-4})(input,after)
      assert.deepEqual(after,before)
      return
    }
    offset+=6*(n+t)
  }
  assert.fail('Mandibule introuvable')
})

test('Virage latéral · triangles de la peau sur les quatre profils au repos et au sourire',()=>{
  const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3()
  function areaVector(p,i,j,k,out){
    a.fromArray(p,i)
    return out.fromArray(p,j).sub(a).cross(b.fromArray(p,k).sub(a))
  }
  const t=data.tri
  for(const [name,profile] of Object.entries(profiles))for(const action of [{},smile]){
    const c={...profile,...action},base=sample(c,0)
    for(const start of [-4,0,6]){
      const posed=sample(c,1.5,start)
      let minDot=1,minArea=1,maxArea=1
      for(let q=0;q<t.length;q+=3){
        const i=3*t[q],j=3*t[q+1],k=3*t[q+2]
        if(Math.abs(base[i])<30)continue
        const src=areaVector(base,i,j,k,n0).length()
        if(src<1e-6)continue
        const dst=areaVector(posed,i,j,k,n1).length()
        minDot=Math.min(minDot,n0.dot(n1)/(src*dst))
        minArea=Math.min(minArea,dst/src)
        maxArea=Math.max(maxArea,dst/src)
      }
      const info=name+' départ '+start+' · normale '+minDot+' · aire '+minArea+' à '+maxArea
      assert.ok(minDot>.75&&minArea>.45&&maxArea<2,info)
    }
  }
})
