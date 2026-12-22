import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Matrix4,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {createFaceTracking} from '../src/face-tracking.js'

const raw={aspect:16/9,progress:1,smoothing:0}
const zero=createFaceTracking().sample(null,0)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)
const rotation=({yaw=0,pitch=0,roll=0}={})=>
  new Matrix4().makeRotationFromEuler(new Euler(-pitch,yaw,roll,'YXZ'))

// Project a small rigid head with a protruding nose into raw camera
// coordinates. Test the mirrored angles against actual screen directions.
function face({rx=0,ry=0,rz=0,x=0,y=0,z=-54,aspect=raw.aspect,scale=1,
  initial,withMatrix=true,nose,liftL=0,liftR=0,pinchL=0,pinchR=0,bloat=0,gap=0,stretch=0,scores={}}={}){
  const m=new Matrix4().makeRotationFromEuler(new Euler(rx,ry,rz,'YXZ'))
  if(initial)m.multiply(initial)
  m.scale(new Vector3(scale,scale,scale)).setPosition(x,y,z)
  const marks=[]
  function mark(i,x,y,z=0){
    const p=new Vector3(x,y,z).applyMatrix4(m)
    marks[i]={x:.5+p.x/44,y:.5-aspect*p.y/44,z:-p.z/44}
  }
  if(nose){
    const {tip=0,left=0,right=0}=nose
    mark(6,0,-.4,1.8)
    mark(1,0,-3.3+tip,3.8);mark(4,0,-2.8+tip,4);mark(19,0,-3.55+tip,3.4)
    for(const [i,j,k,sign,h] of [[98,48,235,-1,right],[327,278,455,1,left]]){
      mark(i,1.42*sign,-3.6+h,1.6)
      mark(j,1.6*sign,-3.1+h,2.1)
      mark(k,1.48*sign,-3.4+h,1.9)
    }
  }else mark(1,0,0,4)
  mark(33,-4.5,0);mark(263,4.5,0)
  mark(10,0,8);mark(152,0,-12)
  mark(362,1.8,0);mark(133,-1.8,0)
  mark(285,1.8-pinchL,1.6+liftL);mark(336,1.8-pinchL,2+liftL)
  mark(55,-1.8+pinchR,1.6+liftR);mark(107,-1.8+pinchR,2+liftR)
  mark(13,0,-6,2);mark(14,0,-6-gap,2)
  mark(61,-2.5-stretch,-6);mark(291,2.5+stretch,-6)
  mark(234,-6.5,-1,-4);mark(454,6.5,-1,-4)
  for(const [i,j,x] of [[132,361,6.1],[58,288,5.7],[147,376,5.8],[213,433,5.4],[192,416,5],[187,411,5]]){
    mark(i,-x*(1+bloat),-5)
    mark(j,x*(1+bloat),-5)
  }
  return {
    faceLandmarks:[marks],
    facialTransformationMatrixes:withMatrix?[{rows:4,columns:4,data:m.elements}]:[],
    faceBlendshapes:[{categories:Object.entries(scores).map(([categoryName,score])=>({categoryName,score}))}]
  }
}
function calibrated(input=face(),options=raw){
  const f=createFaceTracking()
  for(let i=0;i<16;i++){
    const pose=f.sample(input,i*50,{...options,progress:i/15})
    assert.deepEqual(pose,zero)
  }
  return f
}

test('Miroir · le nez et la ligne des yeux tournent comme dans un reflet, avec ou sans matrice',()=>{
  for(const withMatrix of [true,false]){
    const f=calibrated(face({withMatrix}))
    const frame=face({rx:-.22,ry:-.34,rz:-.28,withMatrix,scale:1.07})
    const rawPoints=frame.faceLandmarks[0],p=f.sample(frame,800,raw)
    assert.ok(rawPoints[1].x<.5&&rawPoints[1].y<.5)
    assert.ok(rawPoints[33].y<rawPoints[263].y)
    close(p.yaw,.34)
    close(p.pitch,.22)
    close(p.roll,.28)
    const nose=new Vector3(0,0,1).applyMatrix4(rotation(p))
    assert.ok(nose.x>0&&nose.y>0)
  }
})

test('Miroir · le neutre de travers est soustrait en 3D avant les trois rotations',()=>{
  const initial=rotation({yaw:.24,pitch:-.08,roll:.32})
  const base={initial,x:1,y:-.7,z:-42}
  const f=calibrated(face(base))
  const p=f.sample(face({...base,rx:-.05,ry:.2,rz:-.03,x:0,y:.3,z:-40}),800,raw)
  close(p.yaw,-.2);close(p.pitch,.05);close(p.roll,.03)
  close(p.tx,3);close(p.ty,3);close(p.tz,4)
  assert.deepEqual(f.sample(face({...base,scale:1.3}),850,raw),zero)
  assert.deepEqual(f.sample(face({...base,rx:.4,y:33}),900,{...raw,gain:0}),zero)
})

test('Miroir · les deux sourcils restent distincts en rotation, le nez et les joues suivent',()=>{
  const f=calibrated()
  const signals={browInnerUp:.45,browOuterUpLeft:.8,browDownRight:.7,noseSneerLeft:.52,cheekPuff:.42}
  const live={scores:signals,liftL:.52}
  const p=f.sample(face(live),800,raw)
  assert.ok(p.browInnerL>.7&&p.browInnerR<.2)
  assert.ok(p.browOuterL>.79&&p.browDownR>.69)
  assert.equal(p.browOuterR+p.browDownL+p.sneerR,0)
  assert.ok(p.sneerL>.5&&p.puff>.4)
  const aspect=.56
  const q=f.sample(face({...live,rx:.22,ry:-.55,rz:-.35,aspect,scale:.82}),850,{...raw,aspect})
  for(const k of ['browInnerL','browInnerR','browOuterL','browDownR','sneerL','puff'])close(q[k],p[k])
})

test('Miroir · lissage, perte, réétalonnage et absence de résidu',()=>{
  const base=face(),f=calibrated(base)
  const turned=face({ry:.36,scores:{noseSneerRight:.54}})
  const p=f.sample(turned,780,{...raw,smoothing:55})
  assert.ok(p.yaw<0&&p.yaw>-.36&&p.sneerR>.1)
  assert.deepEqual(f.sample(null,875,raw),p)
  const degenerate=face()
  degenerate.facialTransformationMatrixes[0].data.fill(NaN)
  const q=f.sample(degenerate,1050,raw)
  assert.ok(q.yaw>p.yaw&&q.yaw<0)
  assert.deepEqual(f.sample(null,1430,raw),zero)
  assert.deepEqual(f.sample(turned,1480,{...raw,progress:0}),zero)
  assert.deepEqual(f.sample(turned,1530,raw),zero)
  f.reset()
  assert.deepEqual(f.sample(turned,1580,raw),zero)
})

test('Miroir · le froncement garde ses deux côtés même quand browDown vaut zéro',()=>{
  const f=calibrated()
  const read=options=>f.sample(face(options),800,raw)
  const light=read({liftL:-.07,pinchL:.04})
  assert.ok(light.browDownL>.2&&light.browDownL<.4)
  assert.equal(light.browDownR,0)
  const inward=read({pinchL:.16,pinchR:.16})
  assert.ok(inward.browDownL>.4&&inward.browDownR>.4)
  const turned={rx:-.15,ry:.26,rz:.35,scale:.82}
  assert.equal(read(turned).browDownL,0)
  const full=read({...turned,liftR:-.32,pinchR:.15})
  assert.ok(full.browDownR>.8&&full.browDownL===0)
})

test('Miroir · clignement et regard baissé ne déclenchent pas le froncement',()=>{
  const f=calibrated()
  for(const key of ['eyeBlinkLeft','eyeLookDownLeft']){
    const scores={[key]:.8,browDownLeft:.06}
    const p=f.sample(face({liftL:-.27,pinchL:.1,scores}),800,raw)
    assert.equal(p.browDownL,0)
    assert.equal(p.browDownR,0)
  }
})

test('Miroir · un étalonnage agité garde une réponse au froncement léger',()=>{
  const f=createFaceTracking()
  for(let i=0;i<16;i++){
    const frame=face({liftL:i%2?.13:-.13,pinchR:i%2?.1:-.1})
    f.sample(frame,i*50,{...raw,progress:i/16})
  }
  const p=f.sample(face({liftL:-.1,pinchR:.11}),800,raw)
  assert.ok(p.browDownL>.2&&p.browDownR>.2)
})

test('Miroir · un petit geste volontaire dépasse le bruit de repos du même canal',()=>{
  const f=createFaceTracking()
  for(let i=0;i<15;i++)f.sample(face({scores:{browOuterUpLeft:i%2?.103:.097}}),i*50,{...raw,progress:i/15})
  const signal=(x,finesse)=>f.sample(face({scores:{browOuterUpLeft:x}}),800,{...raw,finesse}).browOuterL
  assert.ok(signal(.103,1)<.002)
  assert.ok(signal(.115,1)>.014)
  assert.ok(signal(.115,2)>signal(.115,0))
  assert.equal(signal(1,2),signal(1,0))
})

test('Miroir · les joues se gonflent même si le score reste nul, sans confondre sourire, parole et rotation',()=>{
  const f=calibrated()
  const puff=(options={},gain=1)=>f.sample(face({bloat:.045,...options}),800,{...raw,gain}).puff
  assert.equal(puff(),1)
  assert.ok(puff({bloat:.02})>.50&&puff({bloat:.02})<.54)
  assert.equal(puff({rz:.32,scale:.7}),1)
  assert.equal(puff({gap:1}),0)
  assert.equal(puff({stretch:.5}),0)
  assert.equal(puff({scores:{mouthSmileRight:.8}}),0)
  assert.equal(puff({rx:-.3}),0)
  assert.equal(puff({ry:.5,bloat:.025}),0)
  assert.equal(puff({},0),0)
  const noisy=calibrated(face({bloat:.04}))
  assert.equal(noisy.sample(face({bloat:.04}),800,raw).puff,0)
})

test('Miroir · la réponse au gonflement est progressive, avec une pente limitée après le seuil de bruit',()=>{
  const f=calibrated()
  const puff=u=>f.sample(face({bloat:.005+.036*u}),800,raw).puff
  assert.equal(puff(-.01),0)
  const slope=(puff(.0001)-puff(0))/.0001
  assert.ok(slope>5&&slope<6)
  let prev=puff(0)
  for(let i=1;i<=100;i++){
    const p=puff(i/100)
    assert.ok(p>prev&&p<=1)
    prev=p
  }
  close(prev,1)
  const noisy=createFaceTracking()
  for(let i=0;i<16;i++)noisy.sample(face({bloat:i%2?.006:-.006}),i*50,{...raw,progress:i/16})
  assert.equal(noisy.sample(face({bloat:.011}),800,raw).puff,0)
})

test('Miroir · la pointe et les ailes montent séparément même sans score de retroussement',()=>{
  const turned={rx:-.12,ry:.27,rz:.35,scale:.82,x:.7,y:-.5}
  for(const withMatrix of [true,false]){
    const f=calibrated(face({withMatrix,nose:{}}))
    const sample=(nose,params={},options=raw)=>f.sample(face({withMatrix,nose,...params}),800,options)
    const rigid=sample({},turned)
    assert.equal(rigid.noseLift+rigid.sneerL+rigid.sneerR,0)
    const tip=sample({tip:.24},turned)
    assert.ok(tip.noseLift>.55)
    assert.equal(tip.sneerL+tip.sneerR,0)
    const ala=sample({left:.28},turned)
    assert.ok(ala.sneerL>.62&&ala.sneerR===0&&ala.noseLift<.25)
    const still=sample({tip:.01})
    assert.equal(still.noseLift,0)
    assert.equal(sample({tip:.5,left:.5},turned,{...raw,gain:0}).noseLift,0)
    assert.equal(sample({},{gap:2,stretch:.6,liftL:.2}).noseLift,0)
    assert.ok(sample({},{scores:{noseSneerLeft:.85,noseSneerRight:.75}}).noseLift>.5)
    assert.deepEqual(f.sample(null,1500,raw),zero)
  }
})

test('Miroir · le maillage nasal remonte sans déplacer le centre de la lèvre ni la racine du nez',()=>{
  const rig=createRig(JSON.parse(readFileSync('assets/head.json','utf8')))
  const frame=new Presence().snapshot(defaults)
  const rest=rig.pose(defaults,frame).positions.slice()
  const f=calibrated(face({nose:{}}))
  const measure=nose=>{
    const mimic=f.sample(face({nose}),800,raw)
    const p=rig.pose({...defaults,mimic},frame).positions
    assert.ok(p.every(Number.isFinite))
    return id=>p[3*id+1]-rest[3*id+1]
  }
  const tip=measure({tip:.32})
  assert.ok(tip(35796)>2.8&&tip(302)>2.7&&tip(323)<.4)
  assert.ok(Math.abs(tip(134))<.01)
  for(const k of [520,523,36629])close(tip(k),0)
  const wing=measure({left:.38})
  assert.ok(wing(323)>2.4&&wing(2483)<.15)
  assert.deepEqual(rig.pose(defaults,frame).positions,rest)
})
