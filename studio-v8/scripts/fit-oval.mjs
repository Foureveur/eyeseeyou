// Offline only. Compare the subdivided shells in polar sections centred
// 58 mm behind the eyes. Fold both halves together and take the outer
// envelope at each angle to derive one symmetric shape adjustment.
import {readFileSync,writeFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {loadReference,spacing} from './oval-reference.mjs'
import {crownDrop} from '../src/temples.js'
const data=JSON.parse(readFileSync(new URL('../assets/head.json',import.meta.url)))
const rig=createRig(data),c={...defaults,orbitalWall:0,canthusWrap:0,canthusTilt:0,faceOval:0}
const p=rig.pose(c,new Presence().snapshot(c)).positions.slice()
const [left,right]=rig.eyes.map(e=>e.center)
const reference=loadReference()
for(let i=0;i<reference.pos.length;i++){
  const k=i%3
  reference.pos[i]=reference.pos[i]*(right[0]-left[0])/spacing+(left[k]+right[k])/2
}
const rad=Math.PI/180
const sin=Array.from({length:123},(_,a)=>Math.sin(rad*a)),cos=sin.map((_,a)=>Math.cos(rad*a))
function radii(p,t,y){
  const row=sin.map(()=>0)
  for(let n=0;n<t.length;n+=3){
    const i=3*t[n],j=3*t[n+1],k=3*t[n+2]
    const b=p[i+1]>y
    if(b===(p[j+1]>y)&&b===(p[k+1]>y))continue
    const ends=[]
    for(let edge=0;edge<3;edge++){
      const a=3*t[n+edge],b=3*t[n+(edge+1)%3]
      if((p[a+1]>y)===(p[b+1]>y))continue
      const f=(y-p[a+1])/(p[b+1]-p[a+1])
      const x=Math.abs(p[a]+(p[b]-p[a])*f),z=58+p[a+2]+(p[b+2]-p[a+2])*f
      ends.push({x,z,theta:Math.atan2(x,z)/rad})
    }
    const [a,d]=ends.sort((a,b)=>a.theta-b.theta)
    const dx=d.x-a.x,dz=d.z-a.z
    for(let i=Math.ceil(a.theta);i<=d.theta&&i<row.length;i++){
      const r=(a.z*dx-a.x*dz)/(cos[i]*dx-sin[i]*dz)
      if(Number.isFinite(r))row[i]=Math.max(row[i],r)
    }
  }
  return row
}
// The angular sampling is dense enough to estimate a smooth residual.
// These are sculpting choices after rigid alignment. Keep Nova narrower
// at the temples and let the large eyes carry more volume than the guide.
const samples=[]
for(let y=-84;y<=90;y+=2){
  const before=radii(p,data.tri,y)
  const target=radii(reference.pos,reference.tri,y-crownDrop(y))
  for(let a=0;a<before.length;a++){
    if(!before[a]||!target[a]||(y<9&&a>79))continue
    const side=sin[a]**2
    const bias=-side*(3.25+1.05*Math.exp(-((y-10)**2)/400))
    const orbit=3.0*Math.exp(-((y+1)**2)/340-((a-24)**2)/520)
    const delta=target[a]+bias+orbit-before[a]
    samples.push({a,y,delta:Math.max(-10,Math.min(7,delta))})
  }
}
const rows=[]
for(let y=-84;y<=96;y+=6){
  const row=[]
  for(let a=0;a<=120;a+=5){
    let w=0,q=0
    for(const s of samples){
      if(Math.abs(y-s.y)>16||Math.abs(a-s.a)>15)continue
      const t=Math.exp(-((y-s.y)**2+(a-s.a)**2)/28)
      w+=t
      q+=t*s.delta
    }
    row.push(Math.round(100*q/Math.max(.01,w)))
  }
  rows.push('  ['+row.join(',')+']')
}
writeFileSync(new URL('../src/oval-data.js',import.meta.url),
  '// Derived from the Blender CC0 reference by scripts/fit-oval.mjs. Units 0.01 mm.\nexport const oval=[\n'+rows.join(',\n')+'\n]\n')
