// node scripts/mesure-crane.mjs [--detail] [--only=Ronde] [--stress]
// Radial distances in mm, normally from (0,16,-68). Positive = contained.
import {readFileSync} from "node:fs"
import {Vector3} from "three"
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {vaultLooks,vaultDefaults,vaultControls} from '../src/vault.js'

const d=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(d)
const buf=readFileSync('assets/atlas.bin')
let j=buf.byteOffset
const groups=d.groups.map(([name,kind,n,t])=>{
 const src=Float32Array.from(new Int16Array(buf.buffer,j,n*3),x=>x/128)
 j+=(n+t)*6
 return {name,kind,src}
})
const extra=process.argv.slice(2).find(a=>a.startsWith('{'))
const looks={...vaultLooks,...JSON.parse(extra||'{}')}
if(process.argv.includes('--stress')){
 let seed=17
 const controls=vaultControls.filter(Array.isArray)
 // First test all controls at each stop and 50x the excursion. Then
 // combine positive and negative excursions, with a reproducible seed.
 for(let i=0;i<32;i++){
   const scale=i<4?(i<2?1:50):(i%2?40:1)
   looks['stress'+i]=Object.fromEntries(controls.map(([key,,lo=-1,hi=1])=>{
     const side=i<4?i%2:(seed=seed*16807%2147483647)>1073741824
     const v=vaultDefaults[key]
     return [key,v+scale*((side?hi:lo)-v)]
   }))
 }
}
const detail=process.argv.includes('--detail')
const active=process.argv.find(a=>a.startsWith('--only='))?.slice(7)
const round=x=>+x.toFixed(3)
const t=d.tri,material=rig.sub.apply(d.positions).slice(),region=[]
const relevant=(p,i)=>p[i+1]>=20||(p[i+2]<-85&&p[i+1]>-60)
for(let q=0;q<t.length;q+=3)if(relevant(material,t[q]*3)||relevant(material,t[q+1]*3)||relevant(material,t[q+2]*3))region.push(q)
for(const {name,kind,src} of groups){
 if(!/^(Frontal bone|Parietal bone|Occipital bone|Temporal bone|Sphenoid bone|Frontalis muscle)/.test(name))continue
 rig.groups.push({mesh:{name},layer:kind,base:src,rest:src.slice()})
}
const N=96
function build(p,o){
 // Six perspective depth grids centred inside the head. Triangle coordinates are
 // projected per face. Interpolating reciprocal depths gives exact ray hits.
 const bins=new Array(6*N*N)
 for(let q=0;q<t.length;q+=3){
   const i=t[q]*3,j=t[q+1]*3,k=t[q+2]*3
   for(let z=0;z<3;z++){
     const x=(z+1)%3,y=(z+2)%3
     const sign=p[i+z]<o[z]?-1:1,base=N*N*(z*2+(sign<0))
     const zi=sign*(p[i+z]-o[z]),zj=sign*(p[j+z]-o[z]),zk=sign*(p[k+z]-o[z])
     if(zi<=0||zj<=0||zk<=0)continue
     const xi=(p[i+x]-o[x])/zi,xj=(p[j+x]-o[x])/zj,xk=(p[k+x]-o[x])/zk
     const yi=(p[i+y]-o[y])/zi,yj=(p[j+y]-o[y])/zj,yk=(p[k+y]-o[y])/zk
     const x0=Math.max(0,Math.floor((Math.min(xi,xj,xk)+1)*N*.5)),x1=Math.min(N-1,Math.floor((Math.max(xi,xj,xk)+1)*N*.5))
     const y0=Math.max(0,Math.floor((Math.min(yi,yj,yk)+1)*N*.5)),y1=Math.min(N-1,Math.floor((Math.max(yi,yj,yk)+1)*N*.5))
     if(x1<x0||y1<y0)continue
     const a=xj-xi,b=yj-yi,c=xk-xi,e=yk-yi,det=a*e-b*c
     if(Math.abs(det)<1e-14)continue
     const f={xi,yi,a,b,c,e,det,w:1/zi,u:1/zj-1/zi,v:1/zk-1/zi}
     for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++)
       (bins[base+row*N+col]??=[]).push(f)
   }
 }
 return (p,i)=>{
   let z=Math.abs(p[i])>Math.abs(p[i+1]-o[1])?0:1
   if(Math.abs(p[i+2]-o[2])>Math.abs(p[i+z]-o[z]))z=2
   const x=(z+1)%3,y=(z+2)%3,w=Math.abs(p[i+z]-o[z])
   const px=(p[i+x]-o[x])/w,py=(p[i+y]-o[y])/w,base=N*N*(z*2+(p[i+z]<o[z]))
   const row=Math.min(N-1,Math.floor((py+1)*N*.5)),col=Math.min(N-1,Math.floor((px+1)*N*.5))
   let max=-Infinity
   for(const f of bins[base+row*N+col]||[]){
     const a=((px-f.xi)*f.e-(py-f.yi)*f.c)/f.det
     const b=(f.a*(py-f.yi)-f.b*(px-f.xi))/f.det
     if(a<0||b<0||a+b>1)continue
     max=Math.max(max,1/(f.w+a*f.u+b*f.v))
   }
   return (max-w)*Math.sqrt(1+px*px+py*py)
 }
}
// A downward ray can escape through the cut neck. Retry only missing
// intersections from a lower origin inside the neck.
function envelope(p){
 const main=build(p,[0,16,-68])
 let lower
 return (a,i)=>{
   const gap=main(a,i)
   if(Number.isFinite(gap))return gap
   lower??=build(p,[0,-26,-68])
   return lower(a,i)
 }
}
function margins(query,layer){
 let min=Infinity,at=null,out=0,miss=0,count=0
 for(const g of rig.groups){
   if(g.layer!==layer)continue
   const p=g.rest
   for(let i=0;i<p.length;i+=3){
     if(!relevant(g.base,i))continue
     count++
     const gap=query(p,i)
     if(!Number.isFinite(gap)){if(detail&&miss===0)console.log('Manque',g.mesh.name,Array.from(g.base.slice(i,i+3)),Array.from(p.slice(i,i+3)));miss++;continue}
     if(gap<0)out++
     if(gap<min){min=gap;at={name:g.mesh.name,raw:Array.from(g.base.slice(i,i+3),round),posed:Array.from(p.slice(i,i+3),round)}}
   }
 }
 return {min:round(min),out,miss,count,at}
}
function ratio(base,p){
 const a=new Vector3(),b=new Vector3(),n0=new Vector3(),n1=new Vector3()
 function area(p,q,n){
   a.fromArray(p,3*t[q])
   return n.fromArray(p,3*t[q+1]).sub(a).cross(b.fromArray(p,3*t[q+2]).sub(a)).length()
 }
 let dot=1,min=1,max=1,where={}
 for(const q of region){
    const src=area(base,q,n0)
    if(src<1e-6)continue
    const dst=area(p,q,n1),r=dst/src,n=n0.dot(n1)/(src*dst)
    if(!Number.isFinite(r+n))throw Error('Dégénérescence '+q)
    const raw=()=>Array.from(material.slice(3*t[q],3*t[q]+3),round)
    if(n<dot){dot=n;where.dot=raw()}
    if(r<min){min=r;where.min=raw()}
    if(r>max){max=r;where.max=raw()}
 }
 return {dot:round(dot),areaMin:round(min),areaMax:round(max),where}
}
console.log(region.length+' triangles dans la zone, angles mesurés face à la pose neutre de chaque identité')
const rows=[]
for(const name of Object.keys(profiles)){
 const c={...profiles[name],...vaultDefaults}
 const frame=new Presence().snapshot(c)
 const pose=look=>rig.pose({...c,...look},frame).positions
 const neutral=pose({}).slice()
 for(const [preset,look] of Object.entries(looks)){
   if(active&&!preset.includes(active))continue
   const p=pose(look),depth=envelope(p)
   const {where,...measure}=ratio(neutral,p)
   const bone=margins(depth,'bone'),front=margins(depth,'muscle')
   const dimensions=Object.fromEntries(Object.entries(rig.dimensions).map(([k,v])=>[k,round(v)]))
   const row={name,preset,...dimensions,os:bone.min,osHors:bone.out,frontal:front.min,frontHors:front.out,manques:bone.miss+front.miss,...measure}
   rows.push(row)
   if(detail)console.log(JSON.stringify({name,preset,bone,front,where}))
 }
}
console.table(rows)
if(rows.some(r=>r.manques||r.dot<=0||r.osHors||r.frontHors||r.areaMin<=0))process.exitCode=1
