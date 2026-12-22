import {bySide,keyFor,pointKeys} from '../config.js'

// Local coordinates are in millimetres, positive from tear duct to temple.
// A single construction is shared by the SVG editor, the lids and the lashes.
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
const mix=(a,b,t)=>a+(b-a)*t
export const samples=1025
export const names=['Coin interne','Coin externe','Paupière supérieure','Paupière inférieure','Pli supérieur','Pli inférieur']
const point=(x,y)=>({x,y})
const B=(a,b,c,d,t)=>a+(3*(b-a)+(3*(a-2*b+c)+(d-a+3*(b-c))*t)*t)*t

// Control polygons are monotone in X. Sampling once per edit keeps the
// inverse cubic out of the per-pixel shader and preserves subpixel control.
function height(curves,x){
  const [a,b,c,d]=curves[x<curves[0][3].x?0:1]
  if(x<=a.x)return a.y
  if(x>=d.x)return d.y
  let l=0,h=1
  for(let i=0;i<20;i++){
    const t=(l+h)*.5
    if(B(a.x,b.x,c.x,d.x,t)<x)l=t
    else h=t
  }
  return B(a.y,b.y,c.y,d.y,(l+h)*.5)
}

export function contour(c,s){
  const {shape,arch,join,fold,lowerGap:spacing}=bySide(c,s)
  const [w,opening,tilt,axis]=shape
  const [roof,floor,seam,peak]=arch
  const v=c.symmetry==='natural'?s*c.asymmetry:0
  const [nasal,temporal,level,notch]=join
  const read=(i,k)=>c[keyFor(c,'knot'+i+k,s)]
  const cy=level+.1*v, cx=s*c.distance/2
  const centerY=axis-seam+.16*v+.055*Math.sin(v)
  const top=centerY+.88*opening*Math.max(0,roof+.09*v+.025)
  const low=centerY-.92*opening*Math.max(0,.66*floor-.05*v+.06)
  const peakX=w*clamp(-peak*.037+.014*v,-.65,.65)
  const start=[[-1.084*w,axis-tilt-1.20-notch*.28],[.916*w,axis+tilt-.97],[peakX,top],
    [w*(-.001+.014*v),low],[peakX*.64,axis+5.74*opening+fold[1]+.20*v],[0,0]]
  const knots=start.map(([x,y],i)=>({x:x+read(i,'X'),y:y+read(i,'Y'),name:names[i],arms:[]}))
  const [n,t,u,l,f,r]=knots
  n.x=clamp(n.x,-Math.max(w,c.distance/2-.15),-.4)
  t.x=clamp(t.x,.4,w+18)
  for(const a of [u,l,f])a.x=clamp(a.x,n.x+.25,t.x-.25)
  const mid=(t.x+n.x)/2,half=(t.x-n.x)/2
  function arm(i,j,dx,dy){
    const a=knots[i],k=j?'B':'A'
    const handle=point(a.x+dx+read(i,k+'X'),a.y+dy+read(i,k+'Y'))
    a.arms[j]=handle
    return handle
  }
  function segment(a,b,c,d){
    const gap=Math.min(.025,(d.x-a.x)*.04)
    b.x=clamp(b.x,a.x+gap,d.x-2*gap)
    c.x=clamp(c.x,b.x+gap,d.x-gap)
    return [a,b,c,d]
  }
  // The medial tear lake has an oblique shelf. At the temple the two
  // curves meet at a fine point, with the upper tangent flatter than below.
  const inside=clamp(.236*(nasal/.59),.035,.64),outside=clamp(.231*temporal/.93,.045,.67)
  // À tangente horizontale, la courbure d’une cubique vaut 2 Δy / (3 dx²).
  // Les poignées du sommet ont donc des longueurs proportionnelles à
  // √Δy de chaque côté. Les corrections manuelles sont appliquées ensuite.
  const blend=c.upperSoftness
  function crown(i,start,end,lead,trail,span,leftBase,rightBase){
    const peak=knots[i]
    // Une poignée de commissure libre ne doit pas entraîner le sommet.
    const dl=Math.max(.01,peak.y-lead.y+(i===2?read(0,'AY'):0))
    const dr=Math.max(.01,peak.y-trail.y+(i===2?read(1,'AY'):0))
    const length=span*half*Math.sqrt(2/(dl+dr))
    const reach=(w,drop,base)=>mix(w*base,Math.min(.62*w,length*Math.sqrt(drop)),blend)
    const xA=reach(peak.x-start.x,dl,leftBase),xB=reach(end.x-peak.x,dr,rightBase)
    const dy=i===4?1-blend:0
    return [
      segment(start,lead,arm(i,0,-xA,.045*dy),peak),
      segment(peak,arm(i,1,xB,-.16*dy),trail,end)]
  }
  const U=crown(2,n,t,
    arm(0,0,(u.x-n.x)*inside*(1+.19*blend),(u.y-n.y)*mix(.378,.584,blend)-notch),
    arm(1,0,(u.x-t.x)*outside*(1+.13*blend),(u.y-t.y)*mix(.335,.493,blend)),
    .456,.544,.513)
  const L=[
    segment(n,arm(0,1,(l.x-n.x)*inside*.70,(l.y-n.y)*.205-notch),arm(3,0,(n.x-l.x)*.445,0),l),
    segment(l,arm(3,1,(t.x-l.x)*.491,0),arm(1,1,(l.x-t.x)*outside,(l.y-t.y)*.705),t)]
  const a=point(n.x,n.y+fold[1]*.67),b=point(t.x,t.y+fold[1]*1.17)
  const F=crown(4,a,b,
    point(mix(a.x,f.x,mix(.146,.205,blend)),mix(a.y,f.y,mix(.69,.592,blend))),
    point(mix(b.x,f.x,mix(.205,.252,blend)),mix(b.y,f.y,mix(.63,.52,blend))),
    .437,.475,.495)
  // The lower crease is a *distance from the mobile margin*. Its offset
  // curve has its own knot but inherits the arc, slope and both canthi.
  const neutralLow=x=>height(L,x)
  r.x=clamp(l.x+r.x,n.x+.25,t.x-.25)
  r.y=neutralLow(r.x)-clamp(spacing-r.y,.32,22)
  const slope=(neutralLow(r.x+.08)-neutralLow(r.x-.08))/.16
  const dxA=(n.x-r.x)*.465,dxB=(t.x-r.x)*.482
  const left=arm(5,0,dxA,slope*dxA),right=arm(5,1,dxB,slope*dxB)
  const offset=point(r.x,r.y-neutralLow(r.x))
  const relative=h=>point(h.x,offset.y+(h.y-r.y)-slope*(h.x-r.x))
  const G=[
    segment(point(n.x,-.43*spacing),point(mix(n.x,r.x,.24),-.87*spacing),relative(left),offset),
    segment(offset,relative(right),point(mix(t.x,r.x,.20),-.77*spacing),point(t.x,-.29*spacing))]
  left.x=G[0][2].x
  right.x=G[1][1].x
  const lowerGap=q=>clamp(-height(G,mid+half*q),.32,22)
  function section(q){
    if(q<=-1)return [n.y,0,0,a.y]
    if(q>=1)return [t.y,0,0,b.y]
    const x=mid+half*q
    // The tear lake is rounded over its last millimetre. At the opposite
    // corner only a tiny radius breaks the otherwise sharp almond tip.
    const dn=Math.max(0,x-n.x),dt=Math.max(0,t.x-x)
    const bulb=Math.sqrt(dn)*Math.exp(-dn*.81)*Math.min(1,dt)
    const tip=Math.sqrt(dt)*Math.exp(-dt*1.195)*Math.min(1,dn)
    const notchBand=dn<6?Math.exp(-(((dn-2.25)/.86)**2))*Math.min(1,dn,dt):0
    const scale=opening
    const up=height(U,x)+scale*(.38*bulb+.46*tip-notch*.42*notchBand)
    const lo=height(L,x)-scale*(.9*bulb+.78*tip-notch*.98*notchBand)
    const span=Math.max(0,1-q*q)
    const z=mix(n.y,t.y,(q+1)/2)+span*(1.08-seam-.56*q+.16*v+.055*Math.sin(7*q+v))
    const contact=up<lo?(up+lo)*.5:clamp(z,lo,up)
    const gate=Math.min(1,opening/.22)
    return [contact,gate*Math.max(0,up-contact)/.88,gate*Math.max(0,contact-lo)/.92,height(F,x)]
  }
  return {knots,curves:[U,L,F],cx,cy,mid,half,opening,section,lowerGap,axis:[mid,half,n.y,t.y]}
}

// Retain the public helper for the comparison and invariance tests.
export function outline(c,frame,s){
  const model=contour(c,s),g=s<0?frame.left:frame.right
  const cx=model.cx,cy=model.cy+.091*frame.breath
  const at=t=>{
    const [contact,U,L]=model.section(t)
    // Même course qu'en GLSL, limitée par l'espace sous la jonction.
    const aim=.99*c.closedDome,room=.82*Math.max(0,L)
    const reach=aim*room/Math.sqrt(aim*aim+room*room+.0001)
    const b=clamp(((g.blink??0)-.2)/.8,0,1)
    const seam=contact-reach*b*b*(3-2*b)*Math.max(0,1-t*t)**2
    const scale=model.opening*Math.max(0,1-t*t)
    const pull=g.x*s*.43*t*scale
    const low=cy+seam-Math.max(0,L-pull-.45*g.y*scale)*(1-g.lower)
    return {x:cx+s*(model.mid+t*model.half),
      up:cy+seam+Math.max(0,U+pull)*(1-g.upper),low,under:low-model.lowerGap(t)}
  }
  const screen=p=>point(cx+s*p.x,cy+p.y)
  return {...model,at,handles:model.knots.map(h=>({...h,...screen(h),arms:h.arms.map(screen)}))}
}

export function contourCache(){
  const data=new Float32Array(samples*3*4)
  let previous='',left,right
  return c=>{
    const config=[c.symmetry,c.asymmetry,c.distance,c.upperSoftness]
    for(const s of [-1,1]){
      const {shape,arch,join,fold,lowerGap:spacing}=bySide(c,s)
      config.push(...shape,...arch,...join,fold[1],spacing)
      for(const k of pointKeys)config.push(c[keyFor(c,k,s)])
    }
    const key=config.join('/')
    const changed=previous!==key
    if(changed){
      left=contour(c,-1)
      right=contour(c,1)
      for(let i=0;i<samples;i++){
        const q=2*i/(samples-1)-1
        data.set(left.section(q),4*i)
        data.set(right.section(q),4*(samples+i))
        const j=4*(samples*2+i)
        data[j]=left.lowerGap(q)
        data[j+1]=right.lowerGap(q)
      }
      previous=key
    }
    return {changed,data,left:left.axis,right:right.axis}
  }
}
