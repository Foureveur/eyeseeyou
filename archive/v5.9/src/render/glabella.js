// Shared material grid in face space. Distances and displacements in mm.
// One chart across the nose, sampled at 4 points/mm rather than the 1 mm
// pitch of the orbital projection. RGBA = relief, inverse XY, concavity.
import {crest,row,layer,nx,nz} from './solid.js'
import {headX} from './brow.js'
export const pitch=.25,cols=129,rows=89
const half=(cols-1)/2,y0=2
const sat=x=>Math.max(0,Math.min(1,x))
const ramp=x=>{const t=sat(x);return t*t*(3-2*t)}
const exp=x=>Math.exp(-x*x)
const lerp=(a,b,t)=>a+(b-a)*t

// Track a MATERIAL point on the superficial crest. Using the bones, the
// slider or screen pixels here would confuse changing shape with movement.
function insertion(lid){
  const p=lid.positions,m=lid.material
  let i=(nz-1)*layer+crest*row
  const stop=i+(nx-2)*3
  while(i<stop&&m[i+3]<headX)i+=3
  const t=sat((headX-m[i])/(m[i+3]-m[i]))
  const at=(a,k)=>lerp(a[i+k],a[i+3+k],t)
  return {x:at(m,0),inward:at(m,0)-at(p,0),drop:at(m,1)-at(p,1)}
}
export function compression(lids,distance){
  const l=insertion(lids[0]),r=insertion(lids[2])
  const width=distance+l.x+r.x
  const shortening=width>1?Math.max(0,l.inward+r.inward):0
  return {width,shortening,strain:shortening/Math.max(1,width),
    drift:(l.inward-r.inward)*.5,dropL:l.drop,dropR:r.drop}
}

// One folding mode consists of a narrow valley between two displaced banks.
// Small-slope arc surplus ≈ integral(z'²)/2 = height² * energy / width.
// Invert it so the depth follows the excess length rather than a pigment mask.
function section(t){
  if(Math.abs(t)>6)return 0
  return .37*exp((t-1.6)/1.34)+.27*exp((t+1.58)/1.56)-.93*exp(t)
}
const energy=(()=>{
  let sum=0
  for(let i=-600;i<600;i++){
    const d=section(.01*i+.01)-section(.01*i)
    sum+=d*d/.02
  }
  return sum
})()

function mode(y,s,load,drift,down){
  const z=y-11.65+down*.62
  const lean=s<0?.108:.153
  const path=(s<0?3.08:3.81)+lean*z+.018*z*z+.14*Math.sin(.82*z+s)+.06*Math.sin(1.46*z+.7)
  const span=s<0?5.45:4.8
  const shape=exp((z-.4*s)/span)*(1+.058*Math.sin(1.13*z+.9*s))
  // Each side yields progressively. Redistribute part of the load through
  // the bridge, even when only one head moves. The rest stays in-plane.
  const bias=1-s*.54*drift/Math.max(.05,load*.5)
  const local=Math.max(0,load*bias*shape)
  const excess=Math.max(0,local-(s<0?.32:.41))
  const slack=.102*excess*ramp(excess/.76)*(.86+.24*excess)
  const width=(s<0?.70:.63)+.06*Math.cos(.58*z+s)-.185*sat(excess/2)
  const depth=Math.sqrt(slack*width/energy)
  // A minor branching fold yields later, at the edge facing the brow.
  const branch=depth*.38*ramp((excess-.93)/1.18)*exp((z-1.6*s)/3.35)
  return {center:s*path,depth,width,branch,offset:2.4+.21*z+.085*Math.sin(1.3*z)}
}

export function createGlabella(){
  const data=new Float32Array(cols*rows*4)
  const grid={data,update,active:false,depth:0,shortening:0,strain:0}
  let last=''
  function update(lids,distance){
    const c=compression(lids,distance)
    const {strain,shortening,drift,dropL,dropR}=c
    const signature=strain>1e-6?[strain,shortening,drift,dropL,dropR].join('/'):'rest'
    if(signature===last)return false
    last=signature
    grid.shortening=shortening
    grid.strain=strain
    grid.active=signature!=='rest'
    grid.depth=0
    data.fill(0)
    if(!grid.active)return true
    const drop=(dropL+dropR)*.5
    const load=Math.min(3.2,29*strain)
    for(let j=1;j<rows-1;j++){
      const y=y0+j*pitch
      const v=ramp((y-y0)/4)*ramp((y0+(rows-1)*pitch-y)/5)
      const band=v*exp((y-11.8+.6*drop)/6.7)
      const a=mode(y,-1,load,drift,dropL),b=mode(y,1,load,drift,dropR)
      const shear=drift*band
      const gather=Math.min(.18,strain*band)
      for(let i=1;i<cols-1;i++){
        const d=(j*cols+i)*4,x=(i-half)*pitch
        const edge=1-ramp((Math.abs(x)-8)/7.6)
        const u=(x-shear)/(1-gather)
        const bank=.053*load*band*(exp((u+5.9)/3.8)+exp((u-6.2)/4.2))
        const za=a.depth*section((-u+a.center)/a.width)
        const zb=b.depth*section((u-b.center)/b.width)
        const minor=(a.branch?a.branch*section((-u+a.center-a.offset)/.40):0)+
          (b.branch?b.branch*section((u-b.center-b.offset)/.45):0)
        data[d]=edge*(bank+v*(za+zb+minor))
        data[d+1]=edge*(u-x)
        data[d+2]=edge*band*ramp(load/.72)*lerp(dropL,dropR,sat(.5+x/19))
        grid.depth=Math.max(grid.depth,-data[d])
      }
      // A local horizon estimate. Only concave troughs lose skylight.
      for(let i=6;i<cols-6;i++){
        const d=4*(j*cols+i)
        data[d+3]=Math.max(0,.5*(data[d-24]+data[d+24])-data[d])
      }
    }
    return true
  }
  return grid
}
