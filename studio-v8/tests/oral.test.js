import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {profiles,readSettings} from '../src/panel.js'
import {broadSmile} from '../src/smile-cycle.js'
import {upperEdge,lowerEdge} from '../src/mouth.js'
import {oralBorder,createLining} from '../src/lining.js'
import {createTongue} from '../src/tongue.js'
import {jawPose} from '../src/jaw.js'
import {lipContact} from '../src/lip-contact.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const skin=c=>rig.pose(c,motor.snapshot(c)).positions.slice()

// Count directed half-edges independently of oralBorder. A closed surface
// uses each edge twice with opposite winding. Return the remaining boundary.
function boundary(tri){
  const edges=new Map()
  for(let i=0;i<tri.length;i+=3)for(let k=0;k<3;k++){
    const a=tri[i+k],b=tri[i+(k+1)%3]
    assert.notEqual(a,b)
    const key=Math.min(a,b)*1048576+Math.max(a,b)
    const prev=edges.get(key)
    if(!prev)edges.set(key,[a,b])
    else{
      assert.equal(prev[0],b)
      assert.equal(prev[1],a)
      edges.set(key,[])
    }
  }
  return new Map([...edges.values()].filter(e=>e.length))
}

test('la boucle des 168 sommets suit le bord orienté du maillage entre les deux lèvres',()=>{
  const ring=oralBorder(data.tri)
  assert.equal(ring.length,168)
  assert.equal(new Set(ring).size,168)
  assert.equal(ring[0],upperEdge)
  assert.equal(ring[84],lowerEdge)
  const next=boundary(data.tri)
  for(const [i,id] of ring.entries())assert.equal(next.get(id),ring[(i+1)%ring.length])
  assert.throws(()=>oralBorder(new Uint32Array([upperEdge,1,2])),/inférieure/)
})

test('le fond buccal ferme la cavité et sa seule ouverture suit exactement le bord des lèvres',()=>{
  const ring=oralBorder(data.tri),n=ring.length
  const lining=createLining(THREE,data.tri,skin(defaults))
  const {attributes:{position},index}=lining.mesh.geometry
  const free=boundary(index.array)
  assert.equal(free.size,n)
  for(let i=0;i<n;i++)assert.equal(free.get((i+1)%n),i)
  const pole=position.count-1
  assert.equal(index.array.filter(v=>v===pole).length,n)
  for(const profile of [profiles.Nova,profiles.Eliott]){
    for(const patch of [{},broadSmile,{jawOpen:.82,lipBalance:-1},{}]){
      const c={...profile,...patch},p=skin(c)
      lining.update(p,c,jawPose(c).angle)
      const live=position.array
      assert.ok(live.every(Number.isFinite))
      for(const [i,id] of ring.entries())for(let d=0;d<3;d++)
        assert.equal(live[3*i+d],p[3*id+d])
      assert.ok(live[3*pole+2]<-40)
      const version=position.version
      lining.update(p,c,jawPose(c).angle)
      assert.equal(position.version,version)
    }
  }
})

test('la langue est fermée et revient à sa position initiale après articulation et changement de profil',()=>{
  const tongue=createTongue(THREE,new THREE.MeshStandardMaterial())
  const {attributes:{position},index}=tongue.mesh.geometry
  assert.equal(boundary(index.array).size,0)
  assert.equal(position.count-index.count/2+index.count/3,2)
  function pose(c){
    tongue.update(c,false)
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(tongue.mesh.geometry.attributes.normal.array.every(Number.isFinite))
    return position.array.slice()
  }
  const rest=pose(defaults),version=position.version
  assert.deepEqual(pose(defaults),rest)
  assert.equal(position.version,version)
  assert.ok(pose({...defaults,tongueLift:1})[1]>rest[1])
  assert.ok(pose({...defaults,tongueReach:1})[2]>rest[2])
  assert.ok(pose({...defaults,jawOpen:1})[1]<rest[1])
  for(const c of Object.values(profiles)){
    pose({...c,...broadSmile,tongueLift:-1,tongueReach:1})
    assert.deepEqual(pose(defaults),rest)
  }
})

test('le contact corrige une pénétration réelle et respecte une séparation verticale ou en profondeur',()=>{
  // Two parallel triangles with common x,z coverage and a 1 mm overlap.
  const source=new Float32Array([-2,-60,20,2,-60,20,0,-60,23,-2,-59,20,2,-59,20,0,-59,23])
  const solve=lipContact(source,[0,1,2,3,4,5],[1,1,1,-1,-1,-1])
  const a=source.slice(),b=source.slice()
  solve(a,{lipBalance:-1})
  solve(b,{lipBalance:1})
  for(const i of [1,4,7]){
    assert.ok(a[i]>a[i+9]&&b[i]>b[i+9])
    assert.ok(b[i]>a[i]&&b[i+9]>a[i+9])
    assert.ok(Math.abs((a[i]-a[i+9])-(b[i]-b[i+9]))<.00002)
  }
  for(const [axis,delta] of [[1,-2],[2,5]]){
    const p=source.slice()
    for(let i=9+axis;i<p.length;i+=3)p[i]+=delta
    const before=p.slice()
    solve(p,{lipBalance:.75})
    assert.deepEqual(p,before)
  }
})

test('sur le visage, lipBalance répartit le contact au repos et laisse le centre ouvert libre',()=>{
  const top=3*upperEdge+1,bottom=3*lowerEdge+1
  const pose=(lipBalance,mouthOpen)=>skin({...defaults,lipBalance,mouthOpen})
  const left=pose(-1,0),right=pose(1,0)
  for(const i of [top,bottom])assert.ok(right[i]-left[i]>.05)
  const a=pose(-1,.9),b=pose(1,.9)
  assert.ok(a[top]>a[bottom]+4)
  for(const i of [top,bottom])assert.equal(a[i],b[i])
})

test('les neuf réglages oraux acceptent les fiches V6 et bornent les valeurs extrêmes',()=>{
  const limits={
    cornerRoll:[0,1.4],lipBalance:[-1,1],lipTexture:[0,1.6],
    tongueLift:[-1,1],tongueReach:[-1,1],gumHeight:[-1,1],gumFullness:[-1,1],
    oralWet:[0,1.5],oralBounce:[0,2.4]
  }
  for(const [key,[min,max]] of Object.entries(limits)){
    assert.ok(defaults[key]>=min&&defaults[key]<=max,key)
    for(const [value,expected] of [[-100,min],[100,max],[defaults[key],defaults[key]]])
      assert.deepEqual(readSettings({[key]:value}),{[key]:expected})
  }
  assert.deepEqual(readSettings({smile:.5,tongueLift:NaN,oralWet:'1',gumHeight:Infinity}),{smile:.5})
})
