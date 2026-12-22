import {crest,row,layer,nx,ny,nz} from './solid.js'
import {headX} from './brow.js'
import {elasticSheet,N,M,H} from './sheet.js'

export const pitch=.25,cols=129,rows=89
const lerp=(a,b,t)=>a+(b-a)*t
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const ramp=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
function anchor(lid,relax=false){
  const m=lid.material
  let i=0
  while(i<(nx-2)*3&&m[i+3]<headX)i+=3
  const t=clamp((headX-m[i])/(m[i+3]-m[i]),0,1)
  const at=(a,k)=>lerp(a[i+k],a[i+3+k],t)
  const d=(nz-1)*layer+crest*row
  const source=relax&&lid.bridgeSlip
  const motion=k=>source?at(source,k):at(lid.positions,k)-at(k%3===1?(lid.beforeBrow??m):m,k)
  return {x:at(m,d),inward:-motion(d),drop:-motion(d+1),at,motion}
}
function separation(l,r,distance){
  const width=distance+l.x+r.x
  const shortening=width>1?Math.max(0,l.inward+r.inward):0
  return {width,shortening,strain:shortening/Math.max(1,width),
    drift:(l.inward-r.inward)*.5,dropL:l.drop,dropR:r.drop}
}
export function compression(lids,distance){
  return separation(anchor(lids[0]),anchor(lids[2]),distance)
}

// Track the superficial and middle fibres along the entire insertion.
// Measure vertical slip relative to the moving lid, so a blink is not a frown.
function attachment(lid,side,a,edges,scale){
  const {at,motion}=a,m=lid.material
  const cy=11.7-m[crest*row+1]
  let j=0
  for(let y=0;y<M;y++){
    const Y=2+y*H-cy
    while(j<ny-2&&at(m,(j+1)*row+1)<Y)j++
    const low=at(m,j*row+1)
    const t=clamp((Y-low)/(at(m,(j+1)*row+1)-low),0,1)
    const weight=ramp(y/3)*ramp((M-1-y)/3)
    const k=8*y+(side>0?4:0)
    for(let i=0;i<2;i++){
      const n=(nz-1-i)*layer+j*row
      const dx=lerp(motion(n),motion(n+row),t)
      const dy=lerp(motion(n+1),motion(n+row+1),t)
      edges[k+2*i]=side*weight*clamp(dx*scale,-2.1,2.1)
      edges[k+2*i+1]=weight*clamp(dy,-2.3,2.3)
    }
  }
}

function cubic(a,b,c,d,t){
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
// Invert the deformed chart in two passes. First intersect all material
// rows with a given face X, then interpolate those intersections in Y.
function project(sheet,width,data,tmp){
  const {u,v,w}=sheet,half=width*.5,h=width/(N-1)
  let depth=0,peak=0
  data.fill(0)
  for(let i=1;i<cols-1;i++){
    const X=i*pitch-16
    for(let j=0;j<M;j++){
      const start=j*N
      let k=0
      while(k<N-2&&(k+1)*h+u[start+k+1]<X+half)k++
      const n=start+k
      const t=clamp((X+half-k*h-u[n])/(h+u[n+1]-u[n]),0,1)
      const a=k?n-1:n,b=k<N-2?n+2:n+1
      tmp[j]=j*H+lerp(v[n],v[n+1],t)
      tmp[M+j]=-lerp(u[n],u[n+1],t)
      tmp[2*M+j]=cubic(w[a],w[n],w[n+1],w[b],t)
    }
    let j=0
    const fade=ramp((16-Math.abs(X))/3.5)
    for(let y=1;y<rows-1;y++){
      const Y=y*pitch
      while(j<M-2&&tmp[j+1]<Y)j++
      const t=clamp((Y-tmp[j])/Math.max(.05,tmp[j+1]-tmp[j]),0,1)
      const q=2*M+j,d=4*(cols*y+i)
      const weight=fade*ramp(Y/2)*ramp((22-Y)/2)
      const z=weight*cubic(tmp[j?q-1:q],tmp[q],tmp[q+1],tmp[j<M-2?q+2:q+1],t)
      data[d]=z
      data[d+1]=weight*lerp(tmp[M+j],tmp[M+j+1],t)
      data[d+2]=weight*((j+t)*H-Y)
      depth=Math.max(depth,-z);peak=Math.max(peak,z)
    }
  }
  // A crease loses skylight where the deformed patch rises on BOTH
  // sides. Single slopes and convex pads keep receiving the sky.
  for(let y=1;y<rows-1;y++)for(let i=10;i<cols-10;i++){
    const d=4*(cols*y+i),z=data[d]
    let left=0,right=0
    for(let k=2;k<=10;k+=2){
      left=Math.max(left,(data[d-4*k]-z)/(k*pitch))
      right=Math.max(right,(data[d+4*k]-z)/(k*pitch))
    }
    data[d+3]=Math.min(left,right)
  }
  return {depth,peak}
}

export function createGlabella(){
  const data=new Float32Array(cols*rows*4)
  const sheet=elasticSheet(),edges=new Float64Array(8*M),tmp=new Float64Array(M*3)
  const previous=new Float64Array(edges.length)
  const grid={data,update,active:false,depth:0,peak:0,shortening:0,strain:0,sheet}
  let last=''
  function update(lids,distance,settings={}){
    const l=anchor(lids[0],true),r=anchor(lids[2],true)
    const c=separation(l,r,distance)
    grid.shortening=c.shortening;grid.strain=c.strain
    grid.width=clamp(c.width,21,32)
    // The crest is kinematic. A sub-crest row can shorten slightly on
    // its own as the lid solver relaxes, even during a pure blink.
    const active=c.strain>1e-6
    if(!active){
      if(!grid.active)return false
      grid.active=false
      sheet.clear();data.fill(0);grid.depth=grid.peak=0
      last=''
      return true
    }
    const width=grid.width
    const scale=clamp(width/c.width,.12,1.15)
    attachment(lids[0],-1,l,edges,scale)
    attachment(lids[2],1,r,edges,scale)
    const tension=settings.skinTension??.72,depth=clamp(settings.tissueDepth??1,.55,1.6)
    const signature=[width,tension,depth].join('/')
    if(last===signature&&edges.every((x,i)=>x===previous[i]))return false
    previous.set(edges)
    last=signature
    grid.active=true
    sheet.solve(edges,width,tension,depth)
    Object.assign(grid,project(sheet,width,data,tmp))
    return true
  }
  return grid
}
