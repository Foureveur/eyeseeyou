import test from 'node:test'
import assert from 'node:assert/strict'
import {createEyeTracking} from '../src/eye-tracking.js'

const options={progress:1,aspect:16/9,smoothing:0}
const zero={x:0,y:0,blink:0,wide:0,squint:0}
const near=(x,y,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,`${x} ≉ ${y}`)

// Synthetic raw, unmirrored MediaPipe frames. Eye offsets are in units of
// the intercanthal span of that eye, with positive X toward the mirror right.
function frame({left={},right={},aspect=16/9,roll=0,scale=.12,dx=0,dy=0,scores={}}={}){
  const marks=[]
  const point=(x,y)=>({
    x:.5+dx+scale*(x*Math.cos(roll)+y*Math.sin(roll)),
    y:.5+dy+aspect*scale*(x*Math.sin(roll)-y*Math.cos(roll))
  })
  function eye({x=0,y=0,gap=.3,iris=true},c,a,b,i,up,down){
    marks[a]=point(c-.5,0)
    marks[b]=point(c+.5,0)
    if(iris)marks[i]=point(c-x,y)
    up.forEach((v,j)=>{marks[v]=point(c+.2*(j-1),gap/2)})
    down.forEach((v,j)=>{marks[v]=point(c+.2*(j-1),-gap/2)})
  }
  eye(left,1,362,263,473,[385,386,387],[380,374,373])
  eye(right,-1,33,133,468,[160,159,158],[144,145,153])
  const categories=Object.entries(scores).map(([categoryName,score])=>({categoryName,score}))
  return {faceLandmarks:[marks],faceBlendshapes:[{categories}]}
}
function tracker(neutral={}){
  const t=createEyeTracking()
  for(let i=0;i<15;i++){
    const pose=t.sample(frame(typeof neutral==='function'?neutral(i):neutral),i*50,{...options,progress:i/15})
    assert.deepEqual(pose,{left:zero,right:zero})
  }
  t.sample(frame(),750,options)
  return t
}

test('Translation, échelle, roulis et format vidéo préservent les écarts au neutre',()=>{
  const left={x:.015,y:.018},right={x:-.022,y:.024}
  const t=tracker({left,right})
  assert.equal(t.unstable,false)
  const aspect=3/4,roll=.55
  const p=t.sample(frame({left,right,aspect,roll,dx:.1,dy:.05,scale:.07}),800,
    {...options,head:{roll},aspect})
  for(const eye of Object.values(p))for(const v of Object.values(eye))near(v,0)
})

test('Un décalage des iris en haut à droite du miroir produit le même regard local tête inclinée',()=>{
  const t=tracker()
  const left={x:.09,y:.065},right={...left}
  const p=t.sample(frame({left,right,roll:-.3}),800,options)
  for(const eye of Object.values(p)){
    near(eye.x,.5,.002)
    near(eye.y,.5,.002)
  }
  const q=t.sample(frame({left:{x:-.06,y:-.04},right:{x:-.06,y:-.04}}),850,options)
  assert.ok(q.left.x<-.3&&q.right.y<-.3)
})

test('Des points 3D projetés en lacet, tangage et roulis redonnent le regard local',()=>{
  const t=tracker(),head={yaw:.47,pitch:-.32,roll:.34}
  const rotate=(x,y,a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]
  for(const gaze of [{x:0,y:0},{x:.09,y:-.065}]){
    const sample=frame({left:gaze,right:gaze})
    const frontal=t.sample(sample,800,options)
    sample.faceLandmarks[0].forEach((p,i)=>{
      let x=.5-p.x,y=(.5-p.y)/options.aspect,z=(i===473||i===468)?.15*.12:0
      ;[x,y]=rotate(x,y,head.roll)
      ;[y,z]=rotate(y,z,-head.pitch)
      ;[z,x]=rotate(z,x,head.yaw)
      p.x=.5-x
      p.y=.5-y*options.aspect
    })
    const rotated=t.sample(sample,850,{...options,head})
    for(const side in rotated)for(const k in rotated[side])near(rotated[side][k],frontal[side][k])
  }
})

test('Un clin d’œil à gauche ferme à fond et masque la mesure erratique de cet iris',()=>{
  const t=tracker(),right={x:.055,y:-.04}
  const previous=t.sample(frame({left:right,right}),800,options)
  const p=t.sample(frame({left:{x:-.2,y:.12,gap:0},right}),833,{...options,smoothing:150})
  assert.equal(p.left.blink,1)
  near(p.right.blink,0)
  near(p.left.x,previous.right.x)
  near(p.left.y,previous.right.y)
  const q=t.sample(frame({left:{gap:0},right:{gap:0}}),866,options)
  assert.equal(q.right.blink,1)
  near(q.left.x,p.left.x)
  near(q.right.y,p.right.y)
  const r=t.sample(frame(),900,options)
  near(r.left.blink,0)
  near(r.right.x,0)
})

test('Les coefficients seuls conservent les signes et les commandes de paupières indépendantes',()=>{
  const t=tracker(),eye={iris:false}
  const scores={eyeLookInLeft:.36,eyeLookOutRight:.36,eyeLookUpLeft:.25,eyeLookUpRight:.25,
    eyeWideLeft:.45,eyeSquintRight:.36}
  const p=t.sample(frame({left:eye,right:eye,scores}),800,options)
  near(p.left.x,.5,.002)
  assert.ok(p.right.y>.33&&p.left.wide>.44&&p.right.squint>.35)
  near(p.left.squint,0)
  near(p.right.wide,0)
  const q=t.sample(frame({scores:{eyeBlinkRight:.91}}),820,options)
  assert.equal(q.right.blink,1)
  near(q.left.blink,0)
})

test('Amplitude bornée et disparité limitée même avec des iris opposés',()=>{
  const p=tracker().sample(frame({left:{x:.21,y:.17},right:{x:-.2,y:-.15}}),820,{...options,gain:2})
  assert.ok(Math.abs(p.left.x-p.right.x)<=.12&&Math.abs(p.left.y-p.right.y)<=.045)
  for(const eye of Object.values(p))for(const v of Object.values(eye))assert.ok(Number.isFinite(v)&&Math.abs(v)<=1)
})

test('Le bruit du neutre réduit les oscillations sans annuler les micro-mouvements',()=>{
  const jitter=i=>{const x=(i%3-1)*.008;return {left:{x},right:{x}}}
  const t=tracker(),noisy=tracker(jitter)
  const micro=frame({left:{x:.006},right:{x:.006}})
  const a=t.sample(micro,800,{...options,finesse:0})
  const b=t.sample(micro,850,{...options,finesse:2})
  const c=noisy.sample(micro,850,options)
  assert.ok(b.left.x>a.left.x&&a.left.x>c.left.x&&c.left.x>0)
})

test('La perte caméra maintient puis relâche le regard, une remise à zéro efface le neutre',()=>{
  const t=tracker({left:{gap:0}})
  assert.equal(t.unstable,true)
  const p=t.sample(frame({scores:{eyeBlinkRight:1}}),800,options)
  assert.deepEqual(t.sample(null,920,options),p)
  const q=t.sample(null,1030,options)
  near(q.right.blink,Math.exp(-1))
  assert.deepEqual(t.sample(null,1450,options),{left:zero,right:zero})
  assert.equal(p.right.blink,1)
  t.reset()
  assert.equal(t.unstable,false)
  assert.deepEqual(t.sample(frame(),1500,{progress:0}),{left:zero,right:zero})
})

test('Le suivi garde la même réponse à une fixation à 25 et 50 Hz',()=>{
  const move=frame({left:{x:.08,y:.03},right:{x:.08,y:.03},scores:{eyeSquintLeft:.18}})
  function sample(step){
    const t=tracker()
    let pose
    for(let i=step;i<=80;i+=step)pose=t.sample(move,750+i,{...options,smoothing:90})
    return pose
  }
  const a=sample(40),b=sample(20)
  for(const k in a.left)near(a.left[k],b.left[k])
  assert.ok(a.left.x>0&&a.left.x<.44)
})

test('Un nouvel étalonnage interrompu remplace bien les anciens repères',()=>{
  const t=tracker({right:{gap:0}})
  assert.equal(t.unstable,true)
  const closed=frame({left:{gap:0},right:{gap:0}})
  t.sample(closed,800,{progress:0})
  t.sample(closed,875,{progress:.1})
  t.sample(null,1180,{progress:0})
  const pose=frame({left:{x:.08},right:{x:.05}})
  for(let i=0;i<15;i++)t.sample(pose,1200+i*50,{...options,progress:i/15})
  assert.deepEqual(t.sample(pose,1950,options),{left:zero,right:zero})
  assert.equal(t.unstable,false)
})

test('Le gain nul relâche aussi une fixation maintenue pendant la fermeture',()=>{
  const t=tracker(),eye={x:.08}
  const p=t.sample(frame({left:eye,right:eye}),800,options)
  assert.ok(p.left.x>.4)
  const closed=frame({left:{gap:0},right:{gap:0}})
  assert.deepEqual(t.sample(closed,850,{...options,gain:0}),{left:zero,right:zero})
})
