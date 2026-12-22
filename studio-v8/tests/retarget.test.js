import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRetarget} from '../src/retarget.js'
import {createRig,identity} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {Euler,Matrix4,Vector3} from 'three'
import {vowelPoses,sampleFace,vowels} from './vowels.js'
import {upperEdge,lowerEdge} from '../src/mouth.js'
import {lipLimits,lipIds} from '../src/lip-pose.js'
import {cornerControls} from '../src/traction.js'

const raw={smoothing:0}
const neutral=createRetarget().sample(null,0).pose
function calibrated(face=sampleFace()){
  const m=createRetarget()
  for(let t=0;t<=750;t+=50){
    const sample=m.sample(face,t)
    assert.equal(sample.tracking,true)
    assert.deepEqual(sample.pose,neutral)
    if(t===750)assert.equal(sample.progress,1)
  }
  return m
}

test('Miroir · moyenne au repos, silence, bruit, réétalonnage et absence de visage',()=>{
  const m=createRetarget()
  assert.deepEqual(m.sample(null,0),{pose:neutral,tracking:false,progress:0})
  assert.equal(m.sample(sampleFace(),50).progress,0)
  assert.ok(m.sample(sampleFace(),150).progress>0)
  assert.equal(m.sample(null,450).progress,0)
  for(let t=500;t<=1250;t+=50){
    m.sample(sampleFace({jawOpen:.11,mouthSmileLeft:t%100?.2:.4},{gap:.012}),t)
  }
  const sample=m.sample(sampleFace({jawOpen:.11,mouthSmileLeft:.30},{gap:.012}),1300)
  assert.equal(sample.progress,1)
  assert.deepEqual(sample.pose,neutral)
  assert.equal(m.sample(sampleFace({mouthSmileLeft:.8}),1350).pose.smileTracks.right.smile,0)
  m.reset()
  assert.deepEqual(m.sample(null,0),{pose:neutral,tracking:false,progress:0})
})

test('Miroir · roulis, translation, échelle et proportions de la vidéo',()=>{
  const m=calibrated()
  for(const [i,aspect] of [16/9,9/16,1].entries()){
    const settings={...raw,aspect}
    const options={x:.41,y:.19,scale:.32,angle:-.46,aspect}
    const t=800+100*i
    assert.deepEqual(m.sample(sampleFace({},options),t,settings).pose,neutral)
    const p=m.sample(sampleFace({},{...options,riseRight:.06}),t+50,settings).pose
    assert.ok(p.smileTracks.right.smile>.15)
    assert.equal(p.smileTracks.left.smile,0)
  }
})

test('Miroir · les côtés pilotent séparément le maillage, la morphologie reste intacte',()=>{
  const m=calibrated()
  const data=JSON.parse(readFileSync('assets/head.json','utf8'))
  const rig=createRig(data),c=profiles.Nova,frame=new Presence().snapshot(c)
  const base=rig.pose(c,frame).positions.slice()
  for(const [i,side] of ['Left','Right'].entries()){
    const result=sampleFace({['mouthSmile'+side]:.85},{['rise'+side]:.045})
    const {pose}=m.sample(result,800+50*i,raw)
    for(const k in identity)assert.ok(!(k in pose))
    assert.ok(!('smileLeft' in pose)&&!('smileRight' in pose))
    const p=rig.pose({...c,...pose},frame).positions
    const dy=id=>p[3*id+1]-base[3*id+1]
    assert.ok(dy(rig.cornerIds[i])>5)
    assert.ok(Math.abs(dy(rig.cornerIds[1-i]))<.15)
    assert.deepEqual(rig.pose({...c,...neutral},frame).positions,base)
  }
})

test('Miroir · ouverture, pression, enroulement, projection et limites des commandes',()=>{
  const m=calibrated()
  const open=sampleFace({jawOpen:.76,mouthLowerDownRight:.7,mouthUpperUpLeft:.8},{gap:.13})
  const p=m.sample(open,800,raw).pose
  assert.ok(p.mouthOpen>.5&&p.jawOpen>.3&&p.lipLowerR<-.6&&p.lipUpperL>.8)
  const press=m.sample(sampleFace({mouthPressLeft:.8,mouthRollLower:.7}),850,raw).pose
  assert.ok(press.lipSeal>.7&&press.rollLower>.6&&press.mouthOpen===0)
  const round=sampleFace({mouthPucker:.85,mouthLeft:.82,jawLeft:.9,mouthFrownRight:.85},{width:.4})
  const push=m.sample(round,900,{...raw,gain:2}).pose
  assert.ok(push.lipAdvance>3&&push.lipUpperX<0&&push.cornerRTilt<0&&push.cornerRY<0)
  for(const [k,[min,max]] of Object.entries(lipLimits))assert.ok(push[k]>=min&&push[k]<=max,k)
  for(const [k,,min,max] of cornerControls)assert.ok(push[k]>=min&&push[k]<=max,k)
  assert.deepEqual(m.sample(round,950,{...raw,gain:0}).pose,neutral)
})

test('Miroir · lissage en millisecondes et décrochage sans claquement',()=>{
  const m=calibrated(),slow=calibrated()
  const face=sampleFace({mouthSmileRight:.8,mouthPucker:.2})
  const first=m.sample(face,800)
  const peak=m.sample(face,850)
  assert.ok(first.pose.smile>0&&first.pose.smile<peak.pose.smile)
  assert.ok(Math.abs(peak.pose.smile-slow.sample(face,850).pose.smile)<1e-10)
  const damaged=sampleFace()
  damaged.faceLandmarks[0][13].y=NaN
  const lost=m.sample(damaged,940)
  assert.equal(lost.tracking,false)
  assert.deepEqual(lost.pose,peak.pose)
  assert.ok(m.sample(null,1050).pose.smile<peak.pose.smile)
  assert.deepEqual(m.sample(null,1500),{pose:neutral,tracking:false,progress:1})
  assert.ok(m.sample(face,1550).pose.smile>0)
})

test('Miroir · le bruit est estimé par canal, une attaque de 1,2 % reste lisible',()=>{
  const results=[]
  for(const finesse of [0,1,2]){
    const m=createRetarget()
    for(let i=0;i<16;i++){
      const sign=i%2?1:-1
      m.sample(sampleFace({mouthSmileLeft:.2+.003*sign,mouthSmileRight:.2+.013*sign}),50*i)
    }
    const at=(d,time)=>m.sample(sampleFace({mouthSmileLeft:.2+d,mouthSmileRight:.2+d}),
      time,{...raw,finesse}).pose.smileTracks
    const noise=at(.003,800),tiny=at(.012,850),full=at(.8,900)
    assert.ok(tiny.left.smile>20*noise.left.smile)
    assert.ok(tiny.left.smile>9*tiny.right.smile)
    assert.equal(full.left.smile,.84)
    results.push(tiny.left.smile)
  }
  assert.ok(results[0]<results[1]&&results[1]<results[2]&&results[1]>.012)
})

test('Miroir · attaque rapide, amortissement du faible signal, pleine échelle inchangée',()=>{
  function step(score){
    const m=calibrated(),face=sampleFace({mouthSmileRight:score})
    return m.sample(face,770,{smoothing:55}).pose.smile/m.sample(face,790,raw).pose.smile
  }
  assert.ok(step(1)>.55&&step(.012)<.34)
  const open=calibrated().sample(sampleFace({jawOpen:.8},{gap:.15}),800,raw)
  assert.equal(open.pose.smile,0)
})

test('Miroir · une bouche mobile pendant la calibration déclenche la suggestion de recalibrer',()=>{
  const m=calibrated()
  assert.equal(m.unstable,false)
  m.reset()
  for(let i=0;i<16;i++)m.sample(sampleFace({},{gap:.055*(i%2)}),50*i)
  assert.equal(m.unstable,true)
  m.reset()
  assert.equal(m.unstable,false)
})

test('Miroir · une tête tournée ne transforme pas le O en une autre voyelle',()=>{
  const m=calibrated()
  const rotated=sampleFace(...vowels.O),aspect=16/9
  const transform=new Matrix4().makeRotationFromEuler(new Euler(.37,-.43,.27,'YXZ'))
  rotated.facialTransformationMatrixes=[{data:transform.elements}]
  rotated.faceLandmarks[0]=rotated.faceLandmarks[0].map(({x,y},id)=>{
    const v=new Vector3(x-.5,.3-y,id===13?.045:id===14?.031:0).applyMatrix4(transform)
    return {x:.49+v.x,y:.27-v.y*aspect,z:-v.z}
  })
  const a=m.sample(sampleFace(...vowels.O),800,raw).pose
  const b=m.sample(rotated,850,{aspect,...raw}).pose
  for(const key in a)if(typeof a[key]==='number')assert.ok(Math.abs(a[key]-b[key])<1e-8,key)
})

test('Miroir · A E I O U, grande ouverture et bisou restent distincts sur les lèvres',()=>{
  const poses=vowelPoses()
  const rig=createRig(JSON.parse(readFileSync('assets/head.json','utf8')))
  const [l,r]=rig.cornerIds
  for(const c of Object.values(profiles)){
    const frame=new Presence().snapshot(c)
    const base=rig.pose(c,frame).positions.slice()
    function inspect(pose){
      const p=rig.pose({...c,...pose},frame).positions
      assert.ok(p.every(Number.isFinite))
      const dy=id=>p[3*id+1]-base[3*id+1]
      return {width:p[3*r]-p[3*l],gap:p[3*upperEdge+1]-p[3*lowerEdge+1],
        left:dy(l),right:dy(r),upper:dy(upperEdge),lower:dy(lowerEdge),
        advance:p[3*lipIds.lipUpper+2]-base[3*lipIds.lipUpper+2]}
    }
    const {A,E,I,O,U,Grande:g,Bisou:k}=Object.fromEntries(
      Object.entries(poses).map(([name,value])=>[name,inspect(value)]))
    assert.ok(g.gap/g.width>.42&&g.left<-1&&g.right<-1)
    assert.ok(-g.lower>4*g.upper&&g.gap>A.gap+4)
    assert.ok(A.gap>O.gap&&O.gap>E.gap&&E.gap>I.gap)
    assert.ok(I.width>A.width+4&&A.width>E.width&&E.width>O.width+2)
    assert.ok(U.gap>1&&U.gap<O.gap*.5&&U.advance>4)
    assert.ok(k.gap<.15&&k.advance>4&&k.width<A.width-4)
    assert.deepEqual(rig.pose({...c,...neutral},frame).positions,base)
  }
})

test('Miroir · ouverture croissante sans faux sourire, un sourire ouvert reste possible',()=>{
  const m=calibrated()
  const rig=createRig(JSON.parse(readFileSync('assets/head.json','utf8')))
  const c=profiles.Nova,frame=new Presence().snapshot(c)
  let previous=-Infinity
  for(let i=0;i<16;i++){
    const face=sampleFace({jawOpen:i/15},{gap:i*.018})
    const {pose}=m.sample(face,800+i*50,raw)
    const p=rig.pose({...c,...pose},frame).positions
    const gap=p[3*upperEdge+1]-p[3*lowerEdge+1]
    assert.ok(gap>previous&&pose.smile===0)
    previous=gap
  }
  const scores={jawOpen:.67,mouthSmileLeft:.77,mouthSmileRight:.72}
  const a=m.sample(sampleFace(scores,{gap:.19}),1650,raw).pose
  const b=m.sample(sampleFace(scores,{gap:.19,width:.64,riseLeft:.045,riseRight:.025}),1700,raw).pose
  assert.ok(a.smile<.06&&b.smile>.6&&b.smileTracks.left.smile>b.smileTracks.right.smile)
  assert.deepEqual(m.sample(sampleFace({cheekPuff:1}),1750,raw).pose,neutral)
})
