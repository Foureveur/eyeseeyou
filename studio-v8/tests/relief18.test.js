import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {profiles,readCharacter} from '../src/panel.js'
import {frankSmile} from '../src/smile-cycle.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const frame=new Presence().snapshot(profiles.Nova)
const sample=(c={})=>rig.pose({...profiles.Nova,...c},frame).positions.slice()
const halfSmile=Object.fromEntries(Object.entries(frankSmile).map(([k,v])=>[k,v/2]))
const rim=oralBorder(data.tri)
const delta=(a,b,id,d)=>a[3*id+d]-b[3*id+d]

// Rotate the actual triangles into a 45° frame, then keep the frontmost
// depth at integer millimetres. t follows the temple, z faces the viewer.
// Each row has 10 one-mm chords, hence 9 changes in slope.
function templeGrid(p,sign){
  const grid=new Float64Array(11*21).fill(-Infinity)
  const {tri}=data,h=Math.SQRT1_2
  for(let i=0;i<tri.length;i+=3){
    const a=3*tri[i],b=3*tri[i+1],c=3*tri[i+2]
    const ya=p[a+1],yb=p[b+1],yc=p[c+1]
    const bottom=Math.max(-12,Math.ceil(Math.min(ya,yb,yc)))
    const top=Math.min(8,Math.floor(Math.max(ya,yb,yc)))
    if(bottom>top)continue
    const ta=h*(sign*p[a]-p[a+2]),tb=h*(sign*p[b]-p[b+2]),tc=h*(sign*p[c]-p[c+2])
    const left=Math.max(36,Math.ceil(Math.min(ta,tb,tc)))
    const right=Math.min(46,Math.floor(Math.max(ta,tb,tc)))
    if(left>right)continue
    const det=(tb-ta)*(yc-ya)-(tc-ta)*(yb-ya)
    if(Math.abs(det)<1e-10)continue
    const za=h*(sign*p[a]+p[a+2]),zb=h*(sign*p[b]+p[b+2]),zc=h*(sign*p[c]+p[c+2])
    for(let y=bottom;y<=top;y++)for(let t=left;t<=right;t++){
      const u=((t-ta)*(yc-ya)-(y-ya)*(tc-ta))/det
      const v=((y-ya)*(tb-ta)-(t-ta)*(yb-ya))/det
      if(u< -1e-8||v< -1e-8||u+v>1+1e-8)continue
      const k=(y+12)*11+(t-36)
      grid[k]=Math.max(grid[k],za+u*(zb-za)+v*(zc-za))
    }
  }
  assert.ok(grid.every(Number.isFinite))
  return grid
}
function changes(grid,vertical=false){
  const angles=[]
  const n=vertical?11:21,m=vertical?21:11,step=vertical?11:1
  for(let r=0;r<n;r++){
    let last
    for(let j=1;j<m;j++){
      const k=r*(vertical?1:11)+j*step
      const slope=Math.atan(grid[k]-grid[k-step])*180/Math.PI
      if(j>1)angles.push(Math.abs(slope-last))
      last=slope
    }
  }
  return angles
}
test('Tempes · à 45° les pics de variation de pente diminuent sur la peau de Nova en mouvement',t=>{
  for(const [name,pose] of Object.entries({repos:{},demi:halfSmile,franc:frankSmile})){
    const before=sample({...pose,templeBlend:0}),after=sample({...pose,templeBlend:1})
    const readings=[]
    for(const p of [before,after]){
      const grids=[-1,1].map(s=>templeGrid(p,s))
      const x=grids.flatMap(g=>changes(g)),y=grids.flatMap(g=>changes(g,true))
      assert.equal(x.length,378)
      readings.push([Math.max(...x),Math.hypot(...x)/Math.sqrt(x.length),
        y.reduce((a,b)=>a+b)/y.length])
    }
    t.diagnostic(name+' · pic horizontal, moyenne quadratique horizontale, moyenne absolue verticale en degrés · '+
      readings.map(r=>r.map(v=>v.toFixed(3)).join(' / ')).join(' → '))
    assert.ok(readings[1][0]<.8*readings[0][0])
    assert.ok(readings[1][1]<.95*readings[0][1])
    assert.ok(readings[1][2]<.75*readings[0][2])
    for(const eye of rig.eyes)for(const id of [...eye.upper,...eye.lower]){
      assert.deepEqual(after.slice(3*id,3*id+3),before.slice(3*id,3*id+3))
    }
    assert.deepEqual(sample({...pose,templeBlend:0}),before)
  }
})

test('Glabelle · profil de la racine et hauteur du front indépendants, cache réversible',()=>{
  const base=sample({glabellaProjection:0,radixDepth:0})
  const crest=sample({radixDepth:0}),root=sample({glabellaProjection:0})
  const high=sample({radixDepth:0,glabellaHeight:6})
  // Central points on Nova at heights 4.9, 17.7 and 23.4 mm.
  assert.ok(delta(root,base,34666,2)<-1.6)
  assert.ok(delta(crest,base,35184,2)>3.4)
  assert.ok(delta(high,crest,35228,2)>.65)
  assert.ok(delta(high,crest,35184,2)<-.65)
  for(const eye of rig.eyes)for(const id of [...eye.upper,...eye.lower]){
    assert.deepEqual(crest.slice(3*id,3*id+3),base.slice(3*id,3*id+3))
  }
  assert.deepEqual(sample({radixDepth:0}),crest)
  const controls={glabellaProjection:8,glabellaHeight:7,radixDepth:4.5,templeBlend:1.55,perioralMobility:2}
  assert.deepEqual(readCharacter(controls),controls)
})

test('Contour des lèvres · traction par côté, avancée et retour au repos sans entraîner la couture',()=>{
  const off={perioralMobility:0}
  const rest=sample()
  assert.deepEqual(sample(off),rest)
  for(const [pose,id,other,sign] of [[{lipUpperL:2.5},46014,62819,1],[{lipLowerR:-2.5},61733,44897,-1]]){
    const p=sample(pose),q=sample({...pose,...off})
    assert.ok(delta(p,q,id,1)*sign>.5)
    assert.equal(delta(p,q,other,1),0)
    for(const i of rim)assert.deepEqual(p.slice(3*i,3*i+3),q.slice(3*i,3*i+3))
  }
  const front=sample({lipAdvance:4}),plain=sample({lipAdvance:4,...off})
  assert.ok(delta(front,plain,45186,0)>.7&&delta(front,plain,62013,0)<-.7)
  assert.ok(delta(front,plain,45186,2)>.4&&delta(front,plain,62013,2)>.4)
  assert.deepEqual(sample({lipAdvance:4}),front)
  assert.deepEqual(sample(),rest)
})
