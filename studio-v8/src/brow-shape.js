import {defaults as reference} from './ref515/src/config.js'
import {browProfile,headX,tailX} from './ref515/src/render/brow.js'

// L and R are screen sides in frontal view. X increases towards the ear.
// Handles describe the neutral brow in the same material frame as the groom.
const knots=[['Inner','Tête'],['Peak','Sommet'],['Tail','Queue']]
export const browControls=['L','R'].flatMap(side=>{
  const label=side==='L'?'G':'D'
  return [
    ['browTilt'+side,'Inclinaison '+label+' · °',-15,15,.25],
    ...knots.flatMap(([k,title])=>[
      ...['X','Y'].map(axis=>['brow'+k+axis+side,title+' '+label+' · '+axis,-5.5,5.5,.1]),
      ['brow'+k+'Angle'+side,title+' · angle Δ°',-40,40,.25],
      ['brow'+k+'Reach'+side,title+' · portée Δ%',-70,40,1]
    ])
  ]
})
export const browDefaults=Object.fromEntries(browControls.map(([k])=>[k,0]))
const bound=(a,v,b)=>Math.max(a,Math.min(v,b))
export const browLandmarks={
  1:[2381,2378,2377,2379,2380,2422,2428],
  [-1]:[208,205,204,206,207,255,261]
}

const deg=180/Math.PI
// Each segment has two cubic control vectors in the brow's outward frame.
// The peak shares an angle and a relative reach across both spans. The two
// arms may differ in length, but the slope is continuous through the knot.
function arm(index,dir,span,slope,value){
  const knot=knots[index][0]
  const baseAngle=Math.atan(slope)*deg
  const turn=value(knot+'Angle'),reach=value(knot+'Reach')
  const ratio=(1+bound(-80,reach,44)*.01)/3
  const angle=turn===0?baseAngle:bound(Math.min(-70,baseAngle),baseAngle+turn,Math.max(70,baseAngle))
  const dx=span*ratio,dy=dx*(angle===baseAngle?slope:Math.tan(angle/deg))
  return {index,knot,dir,span,baseAngle,dx,dy,ratio,delta:dy-span/3*slope,edited:!!(turn||reach)}
}

// Drag offsets are measured in head-local XY, not pixels. Moving the left
// arm of the peak rotates the right arm as well. X is monotone, even for
// out-of-range numeric entries, so follicles cannot double back.
export function browTangentPatch(handle,s,x,y){
  const {dir,knot,span,baseAngle}=handle
  const side=s<0?'L':'R',k='brow'+knot
  const dx=bound(span/15,handle.dx+s*dir*x,span*.48)
  const angle=Math.atan2(handle.dy+dir*y,dx)*deg
  return {
    [k+'Angle'+side]:bound(Math.min(-70,baseAngle),angle,Math.max(70,baseAngle))-baseAngle,
    [k+'Reach'+side]:300*dx/span-100
  }
}

// Invert just the monotone cubic abscissa. Preserve the calibrated V6
// profile as the residual relative to its endpoint-matched cubic. This
// keeps zero edits bit-exact and avoids a jump at the first tiny drag.
function segment(a,b,start,end,baseline){
  const span=end-start
  if(!a.edited&&!b.edited)return baseline
  const x1=a.ratio,x2=1-b.ratio
  return t=>{
    if(t===start||t===end)return baseline(t)
    if(t>end)return baseline(t)+(t-end)/span*(b.dy/b.ratio-Math.tan(b.baseAngle/deg)*b.span)
    const x=(t-start)/span
    let u=x
    for(let i=0;i<6;i++){
      const v=1-u
      const error=u*(3*v*v*x1+u*(3*v*x2+u))-x
      if(Math.abs(error)<1e-10)break
      u=bound(0,u-error/(3*(v*v*x1+2*u*v*(x2-x1)+u*u*(1-x2))),1)
    }
    return baseline(start+u*span)+3*u*(1-u)*((1-u)*a.delta-u*b.delta)
  }
}

// In the neutral Naturel mesh the globes sit at (+/-28, -.58). Place the
// three 5.15 knots there once. Spacing and expression are then carried by
// the surface itself. Retain the independent incoming/outgoing slopes of
// the original sculpture as well as the head editor's angle/reach offsets.
function naturalCurve(c,s,value){
  const arch=browProfile({...reference,...c.sculpt515},s)
  const [peak,,a]=arch.arc
  const origin=reference.distance/2
  const root=origin+headX,tail=origin+tailX,high=origin+peak
  const x0=bound(2.4,root+value('InnerX')-bound(-8,c.browInset??0,8),28)
  const x1=bound(39,tail+value('TailX'),56)
  const xp=bound(x0+3,high+value('PeakX'),x1-3)
  const slope=Math.tan(bound(-35,value('Tilt'),35)/deg)
  const level=(c.browHeight??0)-.58+.1*s
  const y=x=>level+arch.column(x).y+(x-.5*(headX+tailX))*slope
  const y0=bound(5,y(headX)+(c.browRoot??0)+value('InnerY'),31)
  const y1=bound(2,y(tailX)+value('TailY'),31)
  const yp=bound(8,y(peak)+(c.browArc??0)+value('PeakY'),34)
  const left=xp-x0,right=x1-xp,split=left/(x1-x0)
  const [i,m,n,o]=arch.slopes
  const handles=[
    arm(0,1,left,2*a*(peak-headX)+i+slope,value),
    arm(1,-1,left,m+slope,value),
    arm(1,1,right,n+slope,value),
    arm(2,-1,right,2*a*(peak-tailX)+o+slope,value)
  ]
  // The reference parabola plus its smoothstep endpoint corrections is a
  // cubic Hermite arc. Its equivalent Bezier form also accepts reach edits.
  function span(j,start,end,lo,hi){
    const h=handles[j],k=handles[j+1]
    return segment(h,k,start,end,t=>{
      const u=(t-start)/(end-start),v=1-u
      return lo+(hi-lo)*u*u*(3-2*u)+3*u*v*(v*(h.dy-h.delta)-u*(k.dy-k.delta))
    })
  }
  const before=span(0,0,split,y0,yp),after=span(2,split,1,yp,y1)
  function height(t){
    if(t<0||t>1){
      const h=handles[t<0?0:3],d=(t<0?t:t-1)*(x1-x0)
      return (t<0?y0:y1)+d/Math.hypot(1,d/4)*h.dy/h.dx
    }
    return t<split?before(t):after(t)
  }
  return {x0,x1,height,handles,split,anchors:[[s*x0,y0],[s*xp,yp],[s*x1,y1]]}
}

export function browCurve(p,c,s){
  const brow=browLandmarks[s],side=s<0?'L':'R'
  const value=name=>c['brow'+name+side]??0
  if(c.originEye)return naturalCurve(c,s,value)
  const root=s*p[3*brow[0]]-4.08-bound(-8,c.browInset??0,8)
  const tail=s*p[3*brow[6]]-2.1
  const high=root+.64*(tail-root)
  const x0=bound(2.4,root+value('InnerX'),28)
  const x1=bound(39,tail+value('TailX'),56)
  const xp=bound(x0+5,high+value('PeakX'),x1-5)
  // Rotate the basal chord about its midpoint. Add manual offsets afterwards
  // so dragging one knot never translates the other two, even at a tilt.
  const slope=Math.tan(bound(-35,value('Tilt'),35)*Math.PI/180)
  const offset=x=>(x-.5*(root+tail))*slope
  const h=c.browHeight??0
  const y0=bound(5,p[3*brow[0]+1]-3.78+h+(c.browRoot??0)+offset(root)+value('InnerY'),31)
  const y1=bound(2,p[3*brow[6]+1]+.4+h+offset(tail)+value('TailY'),31)
  const arch=bound(8,p[3*brow[3]+1]-.28+h+(c.browArc??0)+offset(high)+value('PeakY'),34)
  const split=(xp-x0)/(x1-x0)
  const baseline=t=>t<split ? y0+(arch-y0)*(1-(1-t/split)**1.68) :
    arch+(y1-arch)*Math.pow((t-split)/(1-split),1.70)
  const left=xp-x0,right=x1-xp
  const handles=[
    arm(0,1,left,1.68*(arch-y0)/left,value),arm(1,-1,left,0,value),
    arm(1,1,right,0,value),arm(2,-1,right,1.70*(y1-arch)/right,value)
  ]
  const before=segment(handles[0],handles[1],0,split,baseline)
  const after=segment(handles[2],handles[3],split,1,baseline)
  const height=t=>t<split?before(t):after(t)
  return {x0,x1,height,handles,split,anchors:[[s*x0,y0],[s*xp,arch],[s*x1,y1]]}
}

// Bind controls to the same triangles as their fibres. The rendered surface
// changes with each expression, while the barycentric weights stay constant.
const surfaces=new WeakMap()
export function registerBrowSurface(p,bindings){
  surfaces.set(p,bindings)
}
function position(p,hit){
  const {a,b,c,u,v,w}=hit
  return [0,1,2].map(d=>u*p[a+d]+v*p[b+d]+w*p[c+d])
}
export function browAnchors(p,c,s){
  const side=surfaces.get(p)?.[s]
  const points=side?.anchors??browCurve(p,c,s).anchors
  return points.map(([x,y],j)=>{
    const hit=side?.hits[j]
    if(hit)return position(p,hit)
    // A standalone rig may be inspected before the first hair pass.
    // Use the nearest visible vertex as a depth estimate in that case.
    let z=0,distance=Infinity
    for(let i=0;i<p.length;i+=3){
      if(p[i+2]<-40)continue
      const d=(p[i]-x)**2+(p[i+1]-y)**2
      if(d<distance){distance=d;z=p[i+2]}
    }
    return [x,y,z]
  })
}

// The guide follows the same facial triangles as the actual groom. Only
// the four tangent tips stay in the local editing plane of their knot.
export function browGuide(p,c,s){
  const side=surfaces.get(p)?.[s]
  const anchors=browAnchors(p,c,s)
  const {handles}=side??browCurve(p,c,s)
  const path=side?.trace.map(({hit,x,y})=>hit?position(p,hit):[x,y,anchors[1][2]])??anchors
  return {anchors,path,handles}
}
