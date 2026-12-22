import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {profiles,readCharacter} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {upperLipControls,upperLipDefaults} from '../src/upper-lip.js'
import {lipIds} from '../src/lip-pose.js'
import {studies} from '../src/mirror-studies.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(defaults)
const sample=c=>rig.pose({...defaults,...c},frame).positions.slice()
const plain=Object.fromEntries(upperLipControls.map(([k])=>[k,0]))
const max=Object.fromEntries(upperLipControls.map(([k,,,v])=>[k,v]))
const centre=lipIds.lipUpper,columns=[23390,31792],border=36709
const delta=(p,q,id,d=1)=>p[3*id+d]-q[3*id+d]
const rest=sample({}),rim=oralBorder(data.tri)

test('Lèvre supérieure · le liseré, le tubercule et la hauteur d’implantation se règlent séparément',()=>{
  assert.deepEqual(readCharacter(upperLipDefaults),upperLipDefaults)
  assert.deepEqual(readCharacter(max),max)
  const smooth=sample(plain)
  const body=sample({...plain,upperTubercle:1}),edge=sample({...plain,upperBorder:.4})
  const raise=sample({...plain,upperSeat:1})
  assert.ok(delta(body,smooth,centre,2)>.93)
  assert.ok(delta(body,smooth,lipIds.lipUpperL,2)<.03)
  assert.ok(delta(edge,smooth,border,2)>.36)
  assert.ok(delta(edge,smooth,centre,2)<.02)
  assert.ok(delta(raise,smooth,border)>.98)
  assert.deepEqual(sample({}),rest)
})

test('Lèvre supérieure · rotation du tubercule et raccourcissement des colonnes à la levée',()=>{
  const pose=studies.haut[1],raised=sample(pose),flat=sample({...pose,...plain})
  const without=sample({...pose,upperTransfer:0})
  assert.ok(delta(raised,rest,centre)>3.7)
  assert.ok(delta(raised,rest,centre,2)>.4)
  assert.ok(delta(raised,rest,9338,2)>delta(raised,rest,border,2)+.32)
  for(const id of columns){
    assert.ok(delta(raised,without,id)>.55)
    assert.ok(delta(raised,without,id,2)>.28)
    assert.ok(delta(raised,rest,id)<delta(raised,rest,border))
    assert.ok(raised[3*id+2]>raised[3*1725+2]+.5)
  }
  for(const id of [...rim,317,35882,588,571,9454,lipIds.lipLower]){
    assert.deepEqual(raised.slice(3*id,3*id+3),flat.slice(3*id,3*id+3))
  }
})

test('Lèvre supérieure · flancs indépendants, pression et projection sur la lèvre blanche',()=>{
  for(const side of ['L','R']){
    const pose={['lipUpper'+side]:2.5}
    const moved=sample(pose),off=sample({...pose,upperMobility:0})
    const id=lipIds['lipUpper'+side],other=lipIds[side==='L'?'lipUpperR':'lipUpperL']
    assert.ok(delta(moved,off,id)>.37)
    assert.equal(delta(moved,off,other),0)
  }
  const front=sample(studies.avance[1]),press=sample({lipSeal:1})
  assert.ok(delta(front,rest,centre,2)>5.5)
  assert.ok(delta(front,rest,1725,2)>2.35)
  assert.ok(delta(press,rest,1725,2)>.08)
  const open=sample({mouthOpen:.9,lipSeal:1})
  assert.equal(delta(open,sample({mouthOpen:.9,lipSeal:1,upperTransfer:0}),1725,2),0)
})

function normal(p,k){
  const a=3*data.tri[k],b=3*data.tri[k+1],c=3*data.tri[k+2]
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
  return [y*w-z*v,z*u-x*w,x*v-y*u]
}
test('Lèvre supérieure · les triangles de la lèvre blanche et du vermillon restent orientés à forte levée',()=>{
  for(const profile of Object.values(profiles)){
    const base=sample({...profile,...plain})
    const q=sample({...profile,...max,lipUpperY:4,lipUpperL:2.5,lipUpperR:2.5})
    let count=0
    for(let k=0;k<data.tri.length;k+=3){
      const i=3*data.tri[k],x=base[i],y=base[i+1],z=base[i+2]+.024*x*x
      if(Math.abs(x)>19||y>=-43||y<=-58.5||z<=28)continue
      const a=normal(base,k),b=normal(q,k)
      assert.ok(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]>0,'triangle '+k/3)
      assert.ok(Math.hypot(...b)>.18*Math.hypot(...a),'aire '+k/3)
      count++
    }
    assert.ok(count>1000)
  }
})
