import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {createRig} from '../src/rig.js'
import {oralBorder} from '../src/lining.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {broadSmile,microSmile,sampleSmile} from '../src/smile-cycle.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence(),ring=oralBorder(data.tri)
const pose=c=>rig.pose(c,motor.snapshot(c)).positions.slice()
const off={cornerRiseLeft:0,cornerRiseRight:0}
const high={cornerRiseLeft:2,cornerRiseRight:2}

// Fixed material chord on HM08. Approximate the midline of the aperture
// from one upper and one lower sample, 7.27 mm inboard of the tip on Nova.
function angle(p,left){
  const at=i=>3*ring[left?ring.length-i:i]
  const a=at(28),b=at(70),tip=at(52)
  const dx=p[tip]-.5*(p[a]+p[b]),dy=p[tip+1]-.5*(p[a+1]+p[b+1])
  return Math.atan2(dy,Math.abs(dx))*180/Math.PI
}

test('Sourire · angle et hauteur des deux pointes sans ouverture ni étirement supplémentaire au centre',()=>{
  for(const profile of Object.values(profiles)){
    const c={...profile,...broadSmile}
    const a=pose({...c,...off}),b=pose(c),d=pose({...c,...high})
    for(const left of [true,false]){
      const k=3*ring[left?116:52]
      assert.ok(b[k+1]-a[k+1]>1.6&&b[k+1]-a[k+1]<2)
      assert.ok(d[k+1]-a[k+1]>3.5&&d[k+1]-a[k+1]<4)
      assert.ok(angle(b,left)>angle(a,left)+10)
      assert.ok(angle(d,left)>angle(b,left)+8)
      assert.equal(a[k],d[k])
    }
    for(const vertex of [520,523]){
      const i=vertex*3
      assert.deepEqual(a.slice(i,i+3),d.slice(i,i+3))
    }
  }
})

test('Sourire · les deux réglages respectent le repos, le micro-sourire et le délai de chaque côté',()=>{
  const base=profiles.Nova
  for(const state of [{},microSmile,{smile:.28},{smile:1,zygoLeft:0,zygoRight:0}]){
    const c={...base,...state}
    assert.deepEqual(pose({...c,...off}),pose({...c,...high}))
  }
  const c={...base,...broadSmile,...off}
  const a=pose(c),fat={...rig.tissue.fat.stats}
  const b=pose({...c,cornerRiseLeft:2})
  assert.equal(b[3*ring[52]+1],a[3*ring[52]+1])
  assert.ok(b[3*ring[116]+1]-a[3*ring[116]+1]>3.5)
  assert.ok(b[3*5710+1]-a[3*5710+1]>1) // cheek above the corner
  assert.ok(rig.tissue.fat.stats.left>fat.left)
  assert.equal(rig.tissue.fat.stats.right,fat.right)
  assert.deepEqual(pose(c),a)
  const timed={...c,...high,smileDelay:390}
  const snapshot=t=>pose({...timed,...sampleSmile(timed,t)})
  const early=snapshot(.28)
  snapshot(.73)
  assert.deepEqual(snapshot(.28),early)
  assert.deepEqual(snapshot(0),snapshot(1))
})

test('Sourire · pas de retournement de triangle en redressant les commissures',()=>{
  const a=new Vector3(),b=new Vector3(),before=new Vector3(),after=new Vector3()
  function normal(p,i,j,k,n){
    a.fromArray(p,i)
    n.fromArray(p,j).sub(a).cross(b.fromArray(p,k).sub(a))
  }
  const tri=data.tri
  for(const profile of Object.values(profiles)){
    const c={...profile,...broadSmile}
    const old=pose({...c,...off}),current=pose({...c,...high})
    for(let n=0;n<tri.length;n+=3){
      const i=3*tri[n],j=3*tri[n+1],k=3*tri[n+2]
      normal(old,i,j,k,before)
      if(before.lengthSq()<1e-10)continue
      normal(current,i,j,k,after)
      assert.ok(before.dot(after)>.45*before.lengthSq(),'triangle '+n/3)
    }
  }
})
