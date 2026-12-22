// Bake rest-pose accessibility. Each Fibonacci direction is depth rasterised
// in the orthogonal light frame. Accumulation uses cosine solid-angle weights.
import {readFileSync,writeFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data), engine=new Presence()
const {positions:p}=rig.pose(defaults,engine.snapshot(defaults))
const tri=data.tri, n=p.length/3, dirs=144, size=1060, scale=size/294
const normal=new Float32Array(p.length),P=new Float32Array(p.length)
const aw=new Float32Array(n), total=new Float32Array(n)
for(let i=0;i<tri.length;i+=3){
  const a=3*tri[i],b=3*tri[i+1],c=3*tri[i+2]
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
  for(const k of [a,b,c]){
    normal[k]+=y*w-z*v;normal[k+1]+=z*u-x*w;normal[k+2]+=x*v-y*u
  }
}
const depth=new Float32Array(size*size)
function cast(d){
  const y=(d+.5)/dirs*2-1, r=Math.sqrt(1-y*y), t=d*2.39996323
  const s=Math.sin(t),c=Math.cos(t), x=s*r,z=c*r
  depth.fill(-300)
  for(let i=0;i<p.length;i+=3){
    const u=p[i],v=p[i+1],w=p[i+2]+48
    P[i]=scale*(c*u-s*w)+size*.5
    P[i+1]=scale*(-y*s*u+r*v-y*c*w)+size*.5
    P[i+2]=x*u+y*v+z*w
  }
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i]*3,b=tri[i+1]*3,e=tri[i+2]*3
    const px=P[a],py=P[a+1],pz=P[a+2],bx=P[b]-px,by=P[b+1]-py,bz=P[b+2]-pz
    const ex=P[e]-px,ey=P[e+1]-py,ez=P[e+2]-pz
    const det=bx*ey-by*ex
    if(det<=.0001)continue
    const ix=Math.ceil(Math.min(px,P[b],P[e])),jx=Math.floor(Math.max(px,P[b],P[e]))
    const iy=Math.ceil(Math.min(py,P[b+1],P[e+1])),jy=Math.floor(Math.max(py,P[b+1],P[e+1]))
    for(let yy=iy;yy<=jy;yy++)for(let xx=ix;xx<=jx;xx++){
      const u=(ey*(xx-px)-ex*(yy-py))/det
      const v=(bx*(yy-py)-by*(xx-px))/det
      if(u>=0&&v>=0&&u+v<=1){
        const id=yy*size+xx
        depth[id]=Math.max(depth[id],pz+u*bz+v*ez)
      }
    }
  }
  for(let i=0;i<n;i++){
    const a=i*3, weight=normal[a]*x+normal[a+1]*y+normal[a+2]*z
    if(weight<=0)continue
    const k=Math.round(P[a+1])*size+Math.round(P[a])
    const diff=depth[k]-P[a+2]
    total[i]+=weight
    if(diff>.37)aw[i]+=weight*Math.min(1,(diff-.37)/.6)
  }
}
for(let d=0;d<dirs;d++)cast(d)
const ao=aw.map((a,i)=>a/(total[i]||1))
for(let rep=0;rep<3;rep++){
  total.fill(0);aw.fill(0)
  for(let i=0;i<tri.length;i+=3){
    const x=tri[i],y=tri[i+1],z=tri[i+2]
    aw[x]+=ao[y]+ao[z];aw[y]+=ao[x]+ao[z];aw[z]+=ao[x]+ao[y]
    total[x]+=2;total[y]+=2;total[z]+=2
  }
  for(let i=0;i<n;i++)ao[i]=total[i]?.5*(ao[i]+aw[i]/total[i]):0
}
writeFileSync('assets/ao.bin',Uint8Array.from(ao,x=>Math.round(x*255)))
