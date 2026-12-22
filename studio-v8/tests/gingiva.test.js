import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createGingiva} from '../src/gingiva.js'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {jawPose,moveJaw} from '../src/jaw.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
attachAtlas(THREE,new THREE.Group(),rig.groups,data,
  raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const material=new THREE.MeshStandardMaterial()
const gum=createGingiva(THREE,rig.groups,material)

function sample(c){
  const {changed}=rig.pose(c,motor.snapshot(c))
  gum.update(c,changed)
  return [gum.upper,gum.lower].map(m=>m.geometry.attributes.position.array.slice())
}

test('les gencives sont deux surfaces fermées, orientées et sans couture aux molaires',()=>{
  sample(profiles.Nova)
  for(const mesh of [gum.upper,gum.lower]){
    assert.equal(mesh.material,material)
    const {index,attributes:{position,normal,uv}}=mesh.geometry
    assert.equal(position.count,normal.count)
    assert.equal(position.count,uv.count)
    assert.ok(uv.array.every(v=>v>=0&&v<=1))
    const edges=new Map()
    const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),n=a.clone()
    let volume=0
    for(let i=0;i<index.count;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)]
      a.fromBufferAttribute(position,ids[0])
      b.fromBufferAttribute(position,ids[1]).sub(a)
      c.fromBufferAttribute(position,ids[2]).sub(a)
      n.crossVectors(b,c)
      assert.ok(n.lengthSq()>1e-10)
      volume+=n.dot(a)
      for(let j=0;j<3;j++){
        const start=ids[j],end=ids[(j+1)%3]
        const key=Math.min(start,end)*position.count+Math.max(start,end)
        const edge=edges.get(key)??{count:0,sum:0}
        edge.count++
        edge.sum+=Math.sign(end-start)
        edges.set(key,edge)
      }
    }
    assert.ok(volume>0)
    assert.ok([...edges.values()].every(e=>e.count===2&&e.sum===0))
    assert.equal(position.count-edges.size+index.count/3,2)
  }
})

test('la bande inférieure accompagne rigidement la mandibule, sans dérive au retour',()=>{
  for(const base of Object.values(profiles)){
    const [maxilla,mandible]=sample(base)
    const expected=mandible.slice()
    const c={...base,jawOpen:.78,mouthOpen:.65,jawSlide:.87}
    const jaw=jawPose(c)
    for(let i=0;i<expected.length;i+=3)moveJaw(expected,i,1,jaw)
    const [top,bottom]=sample(c)
    assert.deepEqual(top,maxilla)
    assert.deepEqual(bottom,expected)
    assert.notDeepEqual(bottom,mandible)
    assert.deepEqual(sample(base),[maxilla,mandible])
  }
})

test('hauteur et épaisseur se règlent sans modifier les dents ni réécrire les géométries immobiles',()=>{
  const base={...profiles.Eliott,gumHeight:0,gumFullness:0}
  const rest=sample(base)
  const tooth=rig.groups.find(g=>g.mesh.name==='Upper medial incisor.l').rest
  const saved=tooth.slice()
  const buffers=[gum.upper,gum.lower].map(m=>m.geometry.attributes.position)
  const versions=buffers.map(b=>b.version)
  sample({...base,blink:1})
  assert.deepEqual(buffers.map(b=>b.version),versions)
  const higher=sample({...base,gumHeight:1})
  const thicker=sample({...base,gumFullness:1})
  assert.deepEqual(tooth,saved)
  const shorter=sample({...base,toothLength:-1,toothVariation:1})
  for(const [i,p] of rest.entries()){
    assert.ok(p.every(Number.isFinite))
    assert.notDeepEqual(shorter[i],p)
    assert.ok(higher[i].some((v,j)=>j%3===1&&(p[j]-v)*(i?-1:1)>1))
    assert.ok(thicker[i].some((v,j)=>j%3!==1&&Math.abs(p[j]-v)>.2))
  }
  assert.deepEqual(sample(base),rest)
})
