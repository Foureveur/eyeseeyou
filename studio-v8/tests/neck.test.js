import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Vector3} from 'three'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {bindNeck} from '../src/neck.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8'))
const rig=createRig(data),frame=new Presence().snapshot(defaults)
const pose=values=>rig.pose({...defaults,...values},frame).positions.slice()
const reference=pose(),neck=bindNeck(reference)
const collar=rig.sub.refine(data.neck)
const pivot=new Vector3(0,-14,-44)
function headAt(yaw=0,pitch=0,roll=0,tx=0,ty=0,tz=0){
  const head=new Group()
  head.rotation.set(-pitch,yaw,roll,'YXZ')
  head.position.copy(pivot).applyQuaternion(head.quaternion).negate().add(pivot).add(new Vector3(tx,ty,tz))
  head.updateMatrix()
  return head
}
const at=(p,i)=>new Vector3().fromArray(p,i*3)

test('Cou · aucun effet au repos ou désactivé, ancrage progressif en translation',()=>{
  assert.equal(collar.length,200)
  assert.deepEqual(neck(reference.slice(),headAt()),reference)
  assert.deepEqual(neck(reference.slice(),headAt(.6,.15,-.1,10,2,-3),0),reference)
  const head=headAt(0,0,0,20)
  const halfway=neck(reference.slice(),head,.5)
  for(const i of collar)assert.ok(Math.abs(at(halfway,i).x+10-at(reference,i).x)<1e-5)
  const back=Float32Array.from([-51,-72,-89,-107,-124].flatMap(y=>[0,y,-112]))
  bindNeck(back)(back,head)
  const dx=[0,3,6,9,12].map(i=>-back[i])
  assert.ok(dx.every((v,i)=>!i||v>dx[i-1]))
  assert.ok(dx[0]<.05&&dx.at(-1)===20)
})

test('Cou · le bord inférieur reste en place sans toucher au visage, aux oreilles ou à la mâchoire',()=>{
  const head=headAt(.68,.21,-.12,8,-2,7)
  const matrix=head.matrix.clone()
  for(const original of [reference,pose({masculine:1,smile:.85,jawOpen:.45,blink:1})]){
    const p=neck(original.slice(),head)
    for(const i of collar){
      const world=at(p,i).applyMatrix4(head.matrix)
      assert.ok(world.distanceTo(at(original,i))<.00003)
    }
    let changed=0
    for(let i=0;i<p.length;i+=3){
      if(p[i]===original[i]&&p[i+1]===original[i+1]&&p[i+2]===original[i+2])continue
      changed++
      assert.ok(reference[i+1]<-50&&reference[i+2]<-24&&Math.abs(reference[i])<50)
    }
    assert.ok(changed>collar.length*5)
  }
  assert.deepEqual(head.matrix,matrix)
  // The atlas omits deep cervical structures. Check the real vertices
  // so a future, longer atlas cannot silently cross the skin binding.
  for(const {rest,mesh} of rig.groups){
    assert.deepEqual(bindNeck(rest)(rest.slice(),head),rest,mesh.name)
  }
})

test('Cou · continuité des triangles et conservation du rayon en rotation',()=>{
  const band=new Float32Array([-40,-90,-88,40,-90,-88])
  const p=bindNeck(band)(band.slice(),headAt(1))
  assert.ok(Math.abs(at(p,0).distanceTo(at(p,1))-80)<1e-5)
  const a=new Vector3(),u=new Vector3(),v=new Vector3()
  function area(points,i,j,k){
    a.fromArray(points,3*i)
    u.fromArray(points,3*j).sub(a)
    v.fromArray(points,3*k).sub(a)
    return u.cross(v).length()
  }
  const {tri}=data
  for(const head of [headAt(.8),headAt(-.8),headAt(0,.28),headAt(0,-.28),headAt(.4,-.14,.08,4,-3,3)]){
    const p=neck(reference.slice(),head)
    for(let t=0;t<tri.length;t+=3){
      const i=tri[t],j=tri[t+1],k=tri[t+2]
      if(reference[3*i+1]>-45||reference[3*i+2]>-18)continue
      const ratio=area(p,i,j,k)/area(reference,i,j,k)
      assert.ok(ratio>.28&&ratio<3,'Triangle '+t/3+' · rapport '+ratio)
    }
  }
})
