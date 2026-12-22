import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Matrix4,Vector3} from 'three'
import {cheekTriangles,createCheekTracking} from '../src/cheek-tracking.js'
import {createMirrorMotion,composeMirror} from '../src/mirror-motion.js'

// Synthetic geometry in units of outer eye span. Positive raw camera X
// appears on the left of the mirrored preview. The marker lists are kept
// independent of the tracker's side assignment.
const right=[36,50,57,58,93,123,132,135,137,138,147,172,177,186,187,192,202,205,206,207,212,213,214,215,216]
const left=[266,280,287,288,323,352,361,364,366,367,376,397,401,410,411,416,422,425,426,427,432,433,434,435,436]
function frame({L=0,R=0,templeL=0,templeR=0,raw=0,smile=0,gap=0,yaw=0,roll=0,pitch=0,aspect=1,scale=.24}={}){
  const marks=[]
  const matrix=new Matrix4().makeRotationFromEuler(new Euler(pitch,yaw,roll,'YXZ'))
  function mark(id,x,y,z=0){
    const p=new Vector3(x,y,z).applyMatrix4(matrix).multiplyScalar(scale)
    marks[id]={x:.48+p.x,y:.32-p.y*aspect,z:-p.z}
  }
  mark(33,-.5,0);mark(263,.5,0)
  mark(234,-.74-templeR,-.08,-.28);mark(454,.74+templeL,-.08,-.28)
  mark(61,-.25-smile,-.67);mark(291,.25+smile,-.67)
  mark(13,0,-.67);mark(14,0,-.67-gap)
  for(const [ids,s,puff] of [[left,1,L],[right,-1,R]]){
    ids.forEach((id,i)=>{
      const x=.31+.076*(i%5)
      mark(id,s*(x+puff),-.19-.105*Math.floor(i/5),.12-.5*x*x)
    })
  }
  const categories=[{categoryName:'cheekPuff',score:raw}]
  return {faceLandmarks:[marks],facialTransformationMatrixes:[{data:matrix.elements}],faceBlendshapes:[{categories}]}
}
function calibrated(neutral={}){
  const motion=createMirrorMotion()
  let t=0
  const read=(f={},options={})=>motion.sample(f===null?null:frame(f),t+=40,
    {aspect:f?.aspect??1,smoothing:0,...options})
  for(let i=0;i<22;i++)read(neutral)
  return read
}

test('Joues · gauche et droite du reflet séparées, même avec un coefficient global nul',()=>{
  assert.equal(cheekTriangles.length,62)
  for(const [side,other] of [['L','R'],['R','L']]){
    const read=calibrated()
    const sample=read({[side]:.021})
    assert.ok(sample.head['puff'+side]>.7)
    assert.equal(sample.head['puff'+other],0)
    assert.equal(sample.head.puff,sample.head['puff'+side])
    for(const view of ['face','lips','eyes']){
      const {mimic}=composeMirror(sample,view,{gain:.5,puff:.8}).pose
      assert.equal(mimic.puff,sample.head.puff*.5*.8)
      assert.equal(mimic['puff'+side],mimic.puff)
      assert.equal(mimic['puff'+other],0)
    }
    const original={...sample.head}
    assert.equal(composeMirror(sample,'face',{puff:0}).pose.mimic.puffL,0)
    assert.deepEqual(sample.head,original)
  }
})

test('Joues · transfert, faible relief persistant et interruption courte du suivi',()=>{
  const read=calibrated()
  read({L:.023})
  for(let i=0;i<100;i++){
    const h=read({L:.0036}).head
    assert.ok(h.puffL>.85&&h.puffR===0)
  }
  for(let i=0;i<2;i++){
    const h=read(null).head
    assert.ok(h.puffL>.85&&h.puffR===0)
  }
  let h
  for(let i=0;i<6;i++)h=read({R:.023}).head
  assert.ok(h.puffR>.85&&h.puffL<.01)
  for(let i=0;i<6;i++)h=read({L:.023,R:.023}).head
  assert.ok(h.puffL>.85&&h.puffR>.85)
  h=read({L:.023,R:.023,gap:.11,raw:1}).head
  assert.equal(h.puffL+h.puffR,0)
})

test('Joues · identité asymétrique, rotation, glissement latéral et sourire restent au repos',()=>{
  const neutral={L:.025,R:-.012}
  const read=calibrated(neutral)
  for(const change of [{},{aspect:.7,scale:.32,roll:.38,yaw:-.29,pitch:.1},
    {L:.047,R:-.034},{L:.047,R:.013,smile:.075}]){
    for(let i=0;i<8;i++){
      const h=read({...neutral,...change}).head
      assert.equal(h.puffL+h.puffR,0)
    }
  }
  const h=read({...neutral,R:.010,aspect:1.55,roll:-.25}).head
  assert.ok(h.puffR>.7&&h.puffL===0)
})

test('Joues · perte durable, maintien désactivé et ancienne source uniquement scalaire',()=>{
  const read=calibrated()
  const sample=read({R:.029,raw:.9})
  assert.equal(read({}, {sustain:0}).head.puff,0)
  read({R:.029,raw:.9})
  for(let i=0;i<3;i++)read(null)
  const lost=read(null).head
  assert.equal(lost.puffL+lost.puffR,0)
  const {puffL,puffR,...head}=sample.head
  const old=composeMirror({...sample,head},'face',{puff:.7}).pose.mimic
  assert.equal(old.puffL,old.puff)
  assert.equal(old.puffR,old.puff)
  const tracker=createCheekTracking()
  tracker.update(frame(),0,{progress:0},{puff:0},{})
  tracker.update(frame({L:.023}),80,{},{puff:.8},{})
  tracker.reset()
  assert.equal(tracker.puffL+tracker.puffR,0)
})

test('Joues · un point aberrant ne déclenche ni ne verrouille la pression',()=>{
  const tracker=createCheekTracking()
  const at=(f,t,progress=1)=>tracker.update(f,t,{progress},{puff:progress===1 ? .7 : 0},{})
  const glitch=frame()
  glitch.faceLandmarks[0][288].x+=.056
  at(frame(),0,0)
  assert.equal(at(glitch,40),0)
  assert.ok(at(frame({R:.022}),80)>.7)
  assert.ok(at(glitch,120)>.7)
  assert.equal(tracker.puffL,0)
  at(glitch,160)
  assert.equal(at(glitch,200),0)
})

test('Joues · les tempes suivent en partie le contour, le centre reste entre les yeux',()=>{
  for(const [side,other] of [['L','R'],['R','L']]){
    const read=calibrated()
    // A fitted face can move both the outer contour and the temple
    // on one side. The projected opposite cheek hardly changes.
    for(const scale of [.19,.33]){
      const head=read({[side]:.028,[other]:.004,['temple'+side]:.019,scale,roll:.18}).head
      assert.ok(head['puff'+side]>.7)
      assert.ok(head['puff'+other]<.05)
    }
    const fading=read({[side]:.008,[other]:.002}).head
    assert.ok(fading['puff'+other]<.05)
  }
})

test('Joues · le délai de maintien de profil se résorbe au retour de face',()=>{
  const tracker=createCheekTracking()
  const at=(i,yaw,raw=0)=>tracker.update(frame({yaw}),i*40,{progress:i?1:0},{yaw,puff:raw},{})
  at(0,0)
  at(1,.29,.8)
  for(let i=2;i<=10;i++)assert.ok(at(i,.29)>.7)
  at(11,.12,.7)
  for(let i=12;i<22;i++)at(i,0)
  assert.equal(at(22,0),0)
})
