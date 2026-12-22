import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {attachAtlas} from '../src/atlas.js'
import {createTongue} from '../src/tongue.js'
import {upperEdge,lowerEdge} from '../src/mouth.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const atlas=attachAtlas(T,new T.Group(),rig.groups,data,readFileSync('assets/atlas.bin').buffer)
const tongue=createTongue(T,new T.MeshStandardMaterial(),rig.groups)
const {position}=tongue.mesh.geometry.attributes
const open={jawOpen:.8,mouthOpen:.8,part:.5}
function prepare(profile){
  const c={...profile,...open,mode:'clay'}
  const frame=motor.snapshot(c),{positions,oralPositions}=rig.pose(c,frame)
  atlas(c,true,frame,rig.eyes,positions,rig.tissue.fat)
  tongue.update(c,true,oralPositions)
  return [c,oralPositions]
}
function pose(c,skin){
  tongue.update(c,false,skin)
  assert.ok(position.array.every(Number.isFinite)&&tongue.mesh.geometry.attributes.normal.array.every(Number.isFinite))
  return position.array.slice()
}

test('la pointe sort progressivement, tourne après les lèvres et laisse la racine en place',()=>{
  const [c,skin]=prepare(profiles.Nova)
  const rest=pose(c,skin)
  let depth=rest[2]
  for(let n=1;n<=20;n++){
    const p=pose({...c,tongueOut:n/20},skin)
    assert.ok(p[2]>depth&&p[2]-depth<2.1)
    assert.deepEqual(p.slice(-600),rest.slice(-600))
    depth=p[2]
  }
  const up=pose({...c,tongueOut:1,tongueSide:1,tongueUp:1},skin)
  const down=pose({...c,tongueOut:1,tongueSide:-1,tongueUp:-1},skin)
  assert.ok(up[0]>8&&down[0]<-8&&up[1]-down[1]>16)
  for(let i=0;i<up.length;i+=3)if(up[i+2]<skin[3*upperEdge+2]){
    assert.equal(up[i],down[i])
    assert.equal(up[i+1],down[i+1])
  }
  assert.deepEqual(pose({...c,tongueSide:1,tongueUp:1},skin),rest)
})

test('la fermeture des lèvres ou de la mâchoire annule la sortie et conserve Lift et Reach',()=>{
  const [base,skin]=prepare(profiles.Eliott)
  const c={...base,tongueLift:-.5,tongueReach:.7}
  const rest=pose(c,skin)
  const active={...c,tongueOut:1}
  assert.ok(pose(active,skin)[2]>40)
  const version=position.version
  pose(active,skin)
  assert.equal(position.version,version)
  const sealed=skin.slice()
  sealed[3*lowerEdge+1]=sealed[3*upperEdge+1]
  assert.deepEqual(pose(active,sealed),rest)
  const shut={...c,jawOpen:0,jawFollow:0}
  assert.deepEqual(pose({...shut,tongueOut:1},skin),pose(shut,skin))
})

test('sur chaque profil, la langue traverse le couloir des incisives et le bord labial',()=>{
  const ring=oralBorder(data.tri)
  for(const [name,profile] of Object.entries(profiles)){
    const [c,skin]=prepare(profile)
    let top=Infinity,bottom=-Infinity
    for(const g of rig.groups.filter(g=>g.mesh.name.includes('incisor'))){
      const teeth=g.attr.array
      for(let i=0;i<teeth.length;i+=3){
        if(Math.abs(teeth[i])>10)continue
        if(g.mesh.name.startsWith('Upper'))top=Math.min(top,teeth[i+1])
        else bottom=Math.max(bottom,teeth[i+1])
      }
    }
    const p=pose({...c,tongueOut:1},skin)
    const exit=skin[3*upperEdge+2]
    assert.ok(p[2]>exit+16,name)
    // Interpolate the lower boundary against the actual HM08 commissure arc.
    let samples=0
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      if(z<10||z>exit)continue
      assert.ok(y>bottom+1&&y<top-1,name)
      if(z<18)continue
      let k=84
      while(x>skin[3*ring[k]])k--
      while(x<skin[3*ring[k+1]])k++
      const a=3*ring[k],b=3*ring[k+1],t=(x-skin[a])/(skin[b]-skin[a])
      const lip=skin[a+1]+t*(skin[b+1]-skin[a+1])
      assert.ok(y>lip,name+' : '+[x,y,z,lip])
      samples++
    }
    assert.ok(samples>64,name)
  }
})
