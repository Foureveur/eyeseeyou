// Poils : cils, sourcils, duvet, barbe, cheveux ras. Chaque racine est ancrée à un
// triangle de peau et exprimée dans son repère, elle suit donc toutes les déformations.
import {stream} from '../../src/presence/math.js'

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const mad=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],lerp=(a,b,t)=>a+(b-a)*t

export const STRIDE=15 // ids(3) w1 w2 len width | dir(3) bend(3) rnd weight

class Set_{
  constructor(face){this.face=face;this.ids=[];this.f=[]}
  at(v){const d=this.face.data,o=v*4;return [d[o],d[o+1],d[o+2]]}
  add(tri,w1,w2,len,width,dir,bend,rnd){
    const [a,b,c]=tri.map(v=>this.at(v)),T=norm(sub(b,a)),N=norm(cross(T,sub(c,a))),B=cross(N,T)
    const local=v=>[dot(v,T),dot(v,B),dot(v,N)]
    this.ids.push(...tri);this.f.push(w1,w2,len,width,...local(dir),...local(bend),rnd,this.face.masks[tri[0]*16+12]/255)
  }
  done(segments,kind){return {ids:Uint32Array.from(this.ids),data:Float32Array.from(this.f),count:this.ids.length/3,segments,kind}}
}

export function grow(face,seed=9){
  const r=stream(seed),{quads,data,masks,partFace}=face
  const F=quads.length/4,P=v=>[data[v*4],data[v*4+1],data[v*4+2]],M=(v,k)=>masks[v*16+k]/255
  // Tirage proportionnel à l'aire et à la densité.
  function scatter(count,density,make){
    const cum=new Float64Array(F);let sum=0
    for(let f=0;f<F;f++){
      if(!partFace[f]){
        const q=f*4,a=P(quads[q]),c=P(quads[q+2]),d=density(quads[q],a)
        if(d>0){const n=cross(sub(c,a),sub(P(quads[q+3]),P(quads[q+1])));sum+=d*Math.hypot(...n)}
      }
      cum[f]=sum
    }
    const set=new Set_(face)
    for(let i=0;i<count;i++){
      const t=r()*sum;let lo=0,hi=F-1
      while(lo<hi){const m=lo+hi>>1;cum[m]<t?lo=m+1:hi=m}
      const q=lo*4,tri=r()<.5?[quads[q],quads[q+1],quads[q+2]]:[quads[q],quads[q+2],quads[q+3]]
      let u=r(),v=r();if(u+v>1){u=1-u;v=1-v}
      const p=P(tri[0]),n=norm(cross(sub(P(tri[1]),p),sub(P(tri[2]),p)))
      make(set,tri,u,v,p,n)
    }
    return set
  }
  const flat=(d,n)=>norm(mad(d,n,-dot(d,n)))

  const crown=[.012,.4,-.035]
  const scalp=scatter(46000,v=>{const m=M(v,7);return m*m},(s,tri,u,v,p,n)=>{
    const away=flat(norm(sub(p,crown)),n),swirl=cross(n,away)
    const d=norm(mad(mad(away,swirl,.35+r(-.25,.25)),n,.75+r(-.15,.3)))
    s.add(tri,u,v,lerp(.0025,.0062,M(tri[0],7))*r(.7,1.15),r(.00008,.00012),d,mad([0,0,0],n,-.45),r())
  }).done(2,0)
  const beard=scatter(9000,v=>M(v,8)**1.5,(s,tri,u,v,p,n)=>{
    const d=norm(mad(flat([p[0]*3,-1,.1],n),n,.8+r(-.2,.2)))
    s.add(tri,u,v,r(.0006,.0019),r(.00006,.0001),mad(d,[r(-.3,.3),r(-.3,.3),0],1),[0,0,0],r())
  }).done(2,1)
  const vellus=scatter(12000,(v,p)=>p[2]>.02&&p[1]>.18?(1-M(v,3))*(1-M(v,4))*(1-M(v,9)*.9)*(1-M(v,7))*(1-M(v,11)):0,(s,tri,u,v,p,n)=>{
    const d=norm(mad(flat([p[0]*8,-1,-.2],n),n,.55+r(-.2,.4)))
    s.add(tri,u,v,r(.0009,.0026),r(.000014,.000024),mad(d,[r(-.3,.3),r(-.3,.3),0],1),mad([0,0,0],n,-.4),r())
  }).done(3,2)

  // Projection frontale pour planter les sourcils sur leur tracé.
  const cell=.004,grid=new Map()
  for(let f=0;f<F;f++){
    const a=P(quads[f*4]);if(partFace[f]||a[2]<.06||a[1]<.305||a[1]>.345)continue
    const c=quads.subarray(f*4,f*4+4),xs=[...c].map(v=>P(v)[0]),ys=[...c].map(v=>P(v)[1])
    for(let i=Math.floor(Math.min(...xs)/cell);i<=Math.floor(Math.max(...xs)/cell);i++)for(let j=Math.floor(Math.min(...ys)/cell);j<=Math.floor(Math.max(...ys)/cell);j++){
      const k=i*1000+j;(grid.get(k)??grid.set(k,[]).get(k)).push(f)
    }
  }
  function locate(x,y){
    for(const f of grid.get(Math.floor(x/cell)*1000+Math.floor(y/cell))??[])for(const o of [[0,1,2],[0,2,3]]){
      const tri=o.map(k=>quads[f*4+k]),[a,b,c]=tri.map(P),d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
      const u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/d,v=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/d
      if(d>0&&u>=0&&v>=0&&u+v<=1)return {tri,u,v,n:norm(cross(sub(b,a),sub(c,a)))}
    }
  }
  const brow=new Set_(face),path=[[10.5,317.5],[20,320],[31,322.2],[40,321.8],[50,317]],half=[4.3,4.6,4.1,3.3,2.0]
  const curve=(a,t)=>{const s=t*4,i=Math.min(3,Math.floor(s)),k=s-i,g=j=>a[Math.max(0,Math.min(4,j))];return .5*(2*g(i)+(g(i+1)-g(i-1))*k+(2*g(i-1)-5*g(i)+4*g(i+1)-g(i+2))*k*k+(3*g(i)-g(i-1)-3*g(i+1)+g(i+2))*k**3)}
  for(const sx of [-1,1])for(let i=0;i<1050;i++){
    const t=r()**.92,h=(r()+r()+r()-1.5)/1.15,w=curve(half,t)
    if(t<.09&&r()<.55)continue
    const x=curve(path.map(p=>p[0]),t)+r(-.6,.6),y=curve(path.map(p=>p[1]),t)+h*w
    if(r()>w/4.4-.08)continue
    const hit=locate(sx*x/1e3,y/1e3);if(!hit)continue
    // À la tête les poils montent, au corps ils convergent vers la ligne, puis filent vers la tempe.
    const up=t<.16?lerp(1.6,.62,t/.16):lerp(.5,-.42,(t-.16)/.84)-h*.42
    const d=norm(mad(flat([sx*(t<.16?lerp(.12,1,t/.16):1),up+r(-.13,.13),0],hit.n),hit.n,.24+r(-.06,.12)))
    brow.add(hit.tri,hit.u,hit.v,lerp(.0079,.0047,t)*r(.62,1.12)*(t<.1?.75:1),r(.000045,.000085),d,mad([sx*.12,-.22,0],hit.n,-.22),r())
  }

  const lash=new Set_(face),near=new Map()
  const c1=face.one.quads
  const ringSet=new Set([...face.rings.L,...face.rings.R])
  for(let f=0;f<c1.length/4;f++)for(let k=0;k<4;k++)for(const o of [1,3]){
    const a=c1[f*4+k],b=c1[f*4+(k+o)%4]
    if(ringSet.has(a)&&!ringSet.has(b))(near.get(a)??near.set(a,new Set()).get(a)).add(b)
  }
  for(const [name,side] of [['L',2],['R',3]]){
    const ring=face.rings[name],j=face.joints[side],sx=side===2?1:-1,n=ring.length
    const far=ring.map(v=>[...near.get(v)??[v]].sort((a,b)=>Math.hypot(...sub(P(b),j))-Math.hypot(...sub(P(a),j)))[0])
    const xs=ring.map(v=>(P(v)[0]-j[0])*sx),x0=Math.min(...xs),x1=Math.max(...xs)
    const inner=xs.indexOf(x0),outer=xs.indexOf(x1)
    const walk=dir=>{const l=[];for(let i=inner;;i=(i+dir+n)%n){l.push(i);if(i===outer)break}return l}
    let A=walk(1),B=walk(-1);const my=l=>l.reduce((t,i)=>t+P(ring[i])[1],0)/l.length
    if(my(A)<my(B))[A,B]=[B,A]
    for(const [list,upper] of [[A,true],[B,false]]){
      const count=upper?170:70
      let clump=0,lean=0
      for(let i=0;i<count;i++){
        const t=lerp(upper?.15:.24,.975,(i+r(-.6,.6))/count),s=Math.max(0,Math.min(list.length-1.001,t*(list.length-1))),k=Math.floor(s),w=s-k
        if(--clump<0){clump=Math.floor(r(1,upper?6:4));lean=r(-.24,.24)}
        const a=list[k],b=list[k+1],tri=[far[a],far[b],ring[a]]
        if(tri[0]===tri[1])continue
        const p=P(tri[0]),out=norm(sub(p,j)),side_=sx*lerp(-.62,.95,t)+lean+r(-.07,.07)
        const d=norm(upper?[side_*.80,-.07+out[1]*.4+r(-.12,.12),.92]:[side_*.62,-.62+r(-.12,.12),.8])
        const L=(upper?lerp(.0040,.0080,Math.sin(Math.PI*Math.min(1,.12+t*.72))):lerp(.0019,.0036,t))*r(.55,1.1)
        lash.add(tri,w*.9,r(0,.08),L,upper?r(.00007,.00011):r(.000045,.000065),d,upper?[side_*.16-lean*.5,r(.42,.74),-.16]:[side_*.1,.12,-.1],r())
      }
    }
  }
  return {scalp,beard,vellus,brow:brow.done(6,3),lash:lash.done(9,4)}
}
