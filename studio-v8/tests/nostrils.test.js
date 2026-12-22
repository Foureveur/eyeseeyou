import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createRig,defaults} from '../src/rig.js'
import {noses} from '../src/nose.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const {depth}=rig.nostrils,tri=data.tri
const nasal=[]
for(let j=0;j<tri.length;j+=3){
  if(depth[tri[j]]||depth[tri[j+1]]||depth[tri[j+2]])nasal.push(j)
}
function sample(params={}){
  const c={...defaults,...params,mode:'split'}
  const frame=motor.snapshot(c),{positions,changed}=rig.pose(c,frame)
  update(c,changed,frame,rig.eyes,positions)
  return positions.slice()
}

test('HM08 • chaque arête des deux vestibules appartient à deux faces opposées',()=>{
  const p=sample(),edges=new Set()
  assert.equal(depth.length,p.length/3)
  assert.ok(depth.every(x=>x>=0&&x<=1))
  assert.ok(depth[396]>.9&&depth[2554]>.9)
  for(const j of nasal)for(let k=0;k<3;k++){
    const a=tri[j+k],b=tri[j+(k+1)%3]
    if(!depth[a]&&!depth[b])continue
    assert.ok(p[3*a]*p[3*b]>0)
    const key=a*depth.length+b
    assert.ok(!edges.has(key))
    edges.add(key)
  }
  for(const key of edges){
    const a=Math.floor(key/depth.length),b=key%depth.length
    assert.ok(edges.has(b*depth.length+a))
  }
})

test('largeur, axe et profondeur modifient la géométrie des deux côtés sans dérive',()=>{
  const start=sample(),mask=depth.slice(),index=tri.slice()
  const narrow=sample({nostrilWidth:-1}),wide=sample({nostrilWidth:1})
  const down=sample({nostrilAngle:-1}),up=sample({nostrilAngle:1})
  const shallow=sample({nostrilDepth:0}),deep=sample({nostrilDepth:1.6})
  for(const [inner,outer,tip,base,cap] of [[330,324,327,332,396],[2490,2484,2487,2492,2554]]){
    const width=p=>Math.abs(p[3*outer]-p[3*inner])
    const pitch=p=>Math.atan2(p[3*tip+1]-p[3*base+1],p[3*tip+2]-p[3*base+2])
    assert.ok(width(wide)-width(narrow)>1.8)
    assert.ok(pitch(up)-pitch(down)>.22)
    assert.ok(deep[3*cap+1]>shallow[3*cap+1]+2)
    assert.ok(deep[3*cap+2]<shallow[3*cap+2]-4)
  }
  assert.deepEqual(sample(),start)
  assert.deepEqual(depth,mask)
  assert.deepEqual(data.tri,index)
})

// Broad phase on triangle bounds, then segment/triangle in both directions.
// A vertex-to-vertex distance alone misses a cartilage crossing a skin face.
function facet(p,index,j){
  const points=[0,1,2].map(k=>new THREE.Vector3().fromArray(p,3*index[j+k]))
  return {points,box:new THREE.Box3().setFromPoints(points)}
}
function crosses(a,b){
  const ray=new THREE.Ray(),hit=new THREE.Vector3()
  for(let i=0;i<3;i++){
    ray.origin.copy(a[i])
    ray.direction.subVectors(a[(i+1)%3],a[i])
    if(ray.intersectTriangle(...b,false,hit)&&hit.distanceToSquared(a[i])<=ray.direction.lengthSq())return true
  }
  return false
}
test('les parois restent distinctes du cartilage alaire au sourire',()=>{
  const wings=rig.groups.filter(g=>g.mesh.name.startsWith('Major alar cartilage'))
  assert.equal(wings.length,2)
  for(const [name,params] of Object.entries({...noses,
    joint:{...noses.Court,nostrilDepth:.5,part:0},
    maximal:{...noses.Court,nostrilDepth:1.6,nostrilWidth:1,nostrilAngle:1},
    oblique:{...profiles.Nacre,...noses.Aquilin,nostrilDepth:1.6,nostrilWidth:1,nostrilAngle:-1,part:0}
  })){
    const p=sample({part:1,...params,smile:1})
    const skin=nasal.map(j=>facet(p,tri,j))
    for(const f of skin)assert.ok(new THREE.Triangle(...f.points).getArea()>.001,name)
    for(const g of wings){
      const ids=g.mesh.geometry.index.array
      for(let j=0;j<ids.length;j+=3){
        const {points,box}=facet(g.attr.array,ids,j)
        for(const f of skin)if(box.intersectsBox(f.box)){
          assert.ok(!crosses(f.points,points)&&!crosses(points,f.points),name+' · '+g.mesh.name)
        }
      }
    }
  }
})
