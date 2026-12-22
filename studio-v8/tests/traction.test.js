import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,identity} from '../src/rig.js'
import {profiles,readCharacter,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {cornerDefaults,pullCorners,tractionSide} from '../src/traction.js'
import {roundTemples} from '../src/temples.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const pose=c=>rig.pose(c,motor.snapshot(c)).positions.slice()
const left={cornerLX:-3,cornerLY:4.5}
const direct={...left,cornerRX:2,cornerRY:2.5}

test('Poignées · aucune contrainte manuelle dans la fiche ni dans la morphologie',()=>{
  const base={...profiles.Nova,templeRound:1.75,mouthX:3,mouthY:-4}
  const keys=Object.keys(cornerDefaults)
  for(const key of keys)assert.ok(!(key in identity)&&!(key in base))
  const saved=readCharacter({...base,...direct,cornerFollow:left})
  assert.deepEqual(saved,readCharacter(base))
  assert.equal(saved.templeRound,1.75)
})

test('Poignées · le retour restitue chaque sommet, même depuis une expression asymétrique',()=>{
  for(const profile of Object.values(profiles)){
    const c={...profile,...frankSmile,smileLeft:.52,smileRight:.8,mouthX:1,mouthY:-1}
    const base=pose(c),rest=rig.rest.slice(),eyes=rig.eyes.map(e=>e.center.slice())
    const moved=pose({...c,...direct})
    assert.notDeepEqual(moved,base)
    assert.deepEqual(rig.rest,rest)
    assert.deepEqual(rig.eyes.map(e=>e.center),eyes)
    assert.deepEqual(pose(c),base)
    assert.deepEqual(pose({...c,...cornerDefaults}),base)
  }
})

test('Traction unilatérale · repère matériel, joue et indépendance du côté opposé',()=>{
  const c=profiles.Nova,base=pose(c),moved=pose({...c,...left})
  const [a,b]=rig.cornerIds.map(v=>3*v)
  assert.ok(Math.abs(moved[a]-base[a]+3)<.03)
  assert.ok(Math.abs(moved[a+1]-base[a+1]-4.5)<.03)
  assert.deepEqual(moved.slice(b,b+3),base.slice(b,b+3))
  let count=0,rise=0,passive=0
  for(let i=0;i<base.length;i+=3){
    const u=Math.abs(base[i]),y=base[i+1]
    if(y>-10)assert.equal(moved[i+2],base[i+2])
    if(u<24||u>42||y<-46||y>-24||base[i+2]<4)continue
    if(base[i]<0){rise+=moved[i+1]-y;count++}
    else passive=Math.max(passive,Math.abs(moved[i+1]-y))
  }
  assert.ok(count>20&&rise/count>.65)
  assert.ok(passive<.01)
})

test('Viscosité · le retard de la joue laisse le point de contact sous le pointeur',()=>{
  const c={...left,cornerFollow:{cornerLX:-.75,cornerLY:1}}
  const {dx,dy,pull,lift}=tractionSide(c,-1)
  assert.deepEqual([dx,dy,pull,lift],[-3,4.5,.75,1])
  const p=Float32Array.of(-20.89,-59.46,15.175,-33,-34,11)
  const staticPose=p.slice(),moving=p.slice()
  pullCorners(staticPose,p,left)
  pullCorners(moving,p,c)
  assert.deepEqual(staticPose.slice(0,3),moving.slice(0,3))
  assert.ok(staticPose[4]>moving[4]&&moving[4]>p[4])
})

test('Galbe temporal · interpolation commune, orbites et pavillons préservés',()=>{
  const p=data.positions,untouched=new Set([...data.left.flat(),...data.right.flat()])
  for(const s of [-1,1])for(const [a,b] of [[69,200],[221,401]]){
    for(let i=a;i<=b;i++)untouched.add(3800+i-(s<0?(i<221?2074:2072):0))
  }
  const out=Float32Array.from(p),base=out.slice()
  const apply=k=>{
    out.set(base)
    for(let i=0;i<p.length;i+=3)roundTemples(p[i],p[i+1],p[i+2],out,i,k)
    return out.slice()
  }
  assert.deepEqual(apply(0),base)
  const half=apply(.5),full=apply(1)
  let peak=0
  for(let i=0;i<p.length;i++){
    if(untouched.has(Math.floor(i/3)))assert.equal(full[i],base[i])
    assert.ok(Math.abs(half[i]-(full[i]+base[i])/2)<.00001)
    peak=Math.max(peak,Math.abs(full[i]-base[i]))
  }
  assert.ok(peak>2.5&&peak<5)
})
