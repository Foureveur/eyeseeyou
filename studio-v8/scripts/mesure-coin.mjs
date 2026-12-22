// node scripts/mesure-coin.mjs
// Measure the projected band between the last visible point on the far
// globe and the silhouette at that height. Orthographic, in model mm.
import {readFileSync} from 'node:fs'
import {loadReference,spacing} from './oval-reference.mjs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync(new URL('../assets/head.json',import.meta.url)))
const rig=createRig(data),frame=new Presence().snapshot(defaults)
const sample=c=>{
  const pos=rig.pose({...defaults,...c},frame).positions.slice()
  const {center,radius}=rig.eyes[1]
  return {pos,tri:data.tri,center:Array.from(center),radius}
}
const old=sample({orbitalWall:0,canthusWrap:0,canthusTilt:0})
const current=sample({})
const ref={...loadReference(),center:[spacing/2,0,0]}
const ratio=current.center[0]*2/spacing

function margin({pos,tri,center,radius},degrees){
  const a=-degrees*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a)
  const scale=25,w=40*scale,h=24*scale
  const depth=new Float32Array(w*h).fill(-Infinity),eye=new Uint8Array(w*h)
  const p=new Float64Array(pos.length)
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i]-center[0],y=pos[i+1]-center[1],z=pos[i+2]-center[2]
    p[i]=(x*cos-z*sin)*scale
    p[i+1]=(y+12)*scale
    p[i+2]=x*sin+z*cos
  }
  for(let q=0;q<tri.length;q+=3){
    const i=tri[q]*3,j=tri[q+1]*3,k=tri[q+2]*3
    const x=p[i],y=p[i+1],z=p[i+2]
    const lo=Math.max(0,Math.ceil(Math.min(x,p[j],p[k])))
    const hi=Math.min(w-1,Math.floor(Math.max(x,p[j],p[k])))
    if(lo>hi)continue
    const bottom=Math.max(0,Math.ceil(Math.min(y,p[j+1],p[k+1])))
    const top=Math.min(h-1,Math.floor(Math.max(y,p[j+1],p[k+1])))
    const ax=p[j]-x,ay=p[j+1]-y,bx=p[k]-x,by=p[k+1]-y,det=ax*by-bx*ay
    if(Math.abs(det)<1e-10)continue
    for(let v=bottom;v<=top;v++)for(let u=lo;u<=hi;u++){
      const s=((u-x)*by-(v-y)*bx)/det,t=((v-y)*ax-(u-x)*ay)/det
      if(s<0||t<0||s+t>1)continue
      const d=z+s*(p[j+2]-z)+t*(p[k+2]-z),index=v*w+u
      if(d>depth[index]){
        depth[index]=d
        // The two globe components follow the skin in the pinned OBJ.
        eye[index]=!radius&&tri[q]>=60475?1:0
      }
    }
  }
  // The face rig renders the spherical sclera separately from the skin.
  if(radius)for(let y=0;y<h;y++)for(let x=0;x<=radius*scale;x++){
    const d2=radius*radius-(x/scale)**2-(y/scale-12)**2
    if(d2>=0&&Math.sqrt(d2)>depth[y*w+x])eye[y*w+x]=1
  }
  for(let x=w-1;x>=0;x--)for(let y=0;y<h;y++){
    if(!eye[y*w+x])continue
    let edge=x
    while(edge+1<w&&depth[y*w+edge+1]>-Infinity)edge++
    if(edge===w-1)throw Error('Profil tronqué')
    return (edge-x)/scale
  }
  throw Error('Globe masqué')
}
const rows=[18,24,34,43].map(angle=>({
  angle,study15:margin(old,angle),reference:margin(ref,angle)*ratio,study16:margin(current,angle)
}))
console.log(JSON.stringify({profile:'Nova',scale:ratio,pitchMm:.04,rows},(_,v)=>typeof v==='number'?+v.toFixed(3):v,2))
