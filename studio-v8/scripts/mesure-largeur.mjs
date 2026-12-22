// node scripts/mesure-largeur.mjs
// Horizontal perspective section through each canthus, in the portrait camera.
// Uses the same subdivided skin as the renderer, without a raster resolution limit.
import {readFileSync} from 'node:fs'
import {loadReference,spacing} from './oval-reference.mjs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync(new URL('../assets/head.json',import.meta.url)))
const rig=createRig(data), tri=data.tri
const reference=rig.sub.apply(data.positions).slice()

// Propagate the two blocks from shapeAuricles through both Catmull–Clark
// levels. The 50% line follows the insertion even when ear flare changes.
// On this row the posterior insertion lies behind z = −65 in HM08 space.
// Discard that second branch and the rear of the skull.
const mask=new Float32Array(data.positions.length)
for(const s of [-1,1])for(const [a,b] of [[69,200],[221,401]]){
  for(let id=a;id<=b;id++)mask[3*(3800+id-(s<0?(id<221?2074:2072):0))]=1
}
const ear=rig.sub.apply(mask).slice()

// src/app.js setView(0,'portrait') at vertical FOV 23°, aspect 16/9.
const camera={x:0,y:-22,z:479,fov:23,width:1920,height:1080}
const focalPx=camera.height/(2*Math.tan(camera.fov*Math.PI/360))
const lerp=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t)
const xyz=p=>p.slice(0,3)
function measure(p,eye){
  const s=eye.s
  const corner=3*(s>0?eye.upper.at(-1):eye.upper[0])
  const point=i=>[p[i],p[i+1],p[i+2],reference[i],reference[i+1],reference[i+2],ear[i]]
  const canthus=point(corner)
  const depth=camera.z-canthus[2]
  const row=(canthus[1]-camera.y)/depth
  const signed=i=>p[i+1]-camera.y-row*(camera.z-p[i+2])
  const projected=v=>s*v[0]/(camera.z-v[2])
  let edge
  for(let k=0;k<tri.length;k+=3){
    const cuts=[]
    for(let j=0;j<3;j++){
      const i=3*tri[k+j],l=3*tri[k+(j+1)%3]
      const a=signed(i),b=signed(l)
      if((a>0)!==(b>0))cuts.push(lerp(point(i),point(l),a/(a-b)))
    }
    if(!cuts.length)continue
    let [a,b]=cuts
    // Clip the segment in material space. Its projected horizontal
    // coordinate varies monotonically, so only endpoints can be extrema.
    for(const [index,bound,sign] of [[5,-65,1],[6,.5,-1]]){
      const u=(a[index]-bound)*sign,v=(b[index]-bound)*sign
      if(u<0&&v<0){a=null;break}
      if(u<0)a=lerp(a,b,u/(u-v))
      else if(v<0)b=lerp(a,b,u/(u-v))
    }
    if(!a)continue
    for(const v of [a,b])if(!edge||projected(v)>projected(edge))edge=v
  }
  if(!edge||projected(edge)<=projected(canthus))throw Error('Contour temporal absent')
  const span=projected(edge)-projected(canthus)
  return {
    gapPx:focalPx*span,gapAtCanthusMm:depth*span,
    canthusMm:xyz(canthus),templeMm:xyz(edge),templeMaterialMm:edge.slice(3,6),
    earWeight:edge[6]
  }
}

const legacy={orbitalWall:0,canthusWrap:0,canthusTilt:0}
const corner=process.argv.includes('--coin')
const rows=[]
for(const [name,profile] of Object.entries(profiles)){
  const frame=new Presence().snapshot(profile)
  const outputs=[0,1].map(templeInset=>{
    const shape=corner?(templeInset?profile:{...profile,...legacy}):{...profile,...legacy,templeInset,faceOval:templeInset}
    const p=rig.pose(shape,frame).positions
    return rig.eyes.map(eye=>measure(p,eye))
  })
  for(const [i,eye] of rig.eyes.entries()){
    const before=outputs[0][i],after=outputs[1][i]
    rows.push({name,side:eye.s<0?'gauche image':'droite image',before,after,
      reductionPercent:100*(1-after.gapPx/before.gapPx)})
  }
}
// Sample the front surface by ray/triangle intersection. These coordinates
// stay in the rig's world axes, independently of camera projection.
function surfaceAt({pos:p,tri:t},x,y){
  let depth=-Infinity
  for(let n=0;n<t.length;n+=3){
    const i=t[n]*3,j=t[n+1]*3,k=t[n+2]*3
    const a=p[j]-p[i],b=p[k]-p[i],c=p[j+1]-p[i+1],d=p[k+1]-p[i+1]
    const det=a*d-b*c
    if(Math.abs(det)<1e-10)continue
    const dx=x-p[i],dy=y-p[i+1]
    const u=(d*dx-b*dy)/det,v=(a*dy-c*dx)/det
    if(u<0||v<0||u+v>1)continue
    depth=Math.max(depth,p[i+2]+u*(p[j+2]-p[i+2])+v*(p[k+2]-p[i+2]))
  }
  if(!Number.isFinite(depth))throw Error('Rayon sans intersection')
  return depth
}
const nova=t=>({pos:rig.pose({...profiles.Nova,...legacy,templeInset:t,faceOval:t},new Presence().snapshot(profiles.Nova)).positions.slice(),tri})
const before=nova(0),after=nova(1),guide=loadReference()
const [left,right]=rig.eyes.map(e=>e.center)
const scale=(right[0]-left[0])/spacing
guide.pos=guide.pos.map((v,i)=>v*scale+(left[i%3]+right[i%3])/2)
const samples=[[0,40],[32,22],[46,12],[46,-22],[46,-48],[38,-62]]
const sections=samples.map(([x,y])=>{
  const z=m=>(surfaceAt(m,x,y)+surfaceAt(m,-x,y))/2
  return {x,y,study14:z(before),blender:z(guide),study15:z(after)}
})
const report={
  ...(corner?{comparison:'15 → 16'}:{sections,scale,sectionMethod:'Profondeur Z moyenne des côtés gauche et droit aux mêmes X et Y du repère Nova en mm. Référence Blender alignée sur les centres des yeux avec une échelle uniforme.'}),
  camera,
  method:'Au repos, coupe perspective de la peau à la hauteur projetée du coin externe. Le contour s’arrête à la jonction antérieure du pavillon, définie par 50 % de poids auriculaire subdivisé et Z de référence ≥ −65 mm. Les cheveux sont exclus.',
  units:'Les points sont fournis en millimètres XYZ. gapAtCanthusMm représente la largeur projetée ramenée à la profondeur du coin externe. gapPx suppose une image 1920 × 1080.',
  rows
}
console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?Number(v.toFixed(3)):v,2))
