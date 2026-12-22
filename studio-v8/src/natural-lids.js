import {cornerDrive} from './ref515/src/render/volume.js'
import {lidLift} from './optics/cornea.js'
import {defaults,bySide} from './ref515/src/config.js'
import {volumeRows,volumeColumns} from './ref515/src/render/project.js'
import {shellZ} from './ref515/src/render/membrane.js'
import {outline} from './ref515/src/render/contour.js'

// Material correspondence on HM08. Index 22 is the nasal attachment,
// 7 the temporal one. More samples sit near the canthi than at the apex.
// Coordinates are fractions of the width, independent of eye size or pose.
const knots=[.478,.622,.751,.854,.921,.96,.985,1,.985,.96,.923,.873,.797,.716,.613,.482,.343,.223,.139,.088,.048,.017,0,.03,.075,.137,.216,.338]
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const lift=[.18,.53,.85,.98,1,.96,.48]
const clearance=[1.9,1.9,1.64,1.13,.46,-.17,-1.03]

export function naturalLids(p,eye,c,frame,squint){
  const {s,center:[cx,cy,cz],radius:r,loops}=eye
  const side=s<0?frame.left:frame.right
  const blink=Math.max(c.blink||0,side.blink)
  const shape={...defaults,...c.sculpt515,opening:clamp(1+.36*c.opening,.12,1.68)}
  const curve=eye.curve=outline(shape,frame,s)
  const temporalLift=cornerDrive({y:side.y??0,lower:side.lower??0,blink},bySide(shape,s).canthus[1])[1]
  const size=clamp(1+.103*(c.size-.89),.70,1.16)
  const closed=smooth((blink-.65)/.35)
  const wide=side.wide??0
  eye.drive=[(1-blink)*(-1.42*squint+2.45*wide),(1-blink)*(2.1*squint-.64*wide)]
  for(let j=0;j<28;j++){
    const u=knots[j],q=u*2-1,up=j<7||j>=22
    const a=curve.at(q),x=(a.x-curve.cx)*size
    const w=1-q*q,edge=3*loops[4][j]
    const press=eye.drive[up?0:1]
    const targetY=(up?a.up:a.low)*size+w*press+(up?-1:1)*.52*w*closed
      +temporalLift*smooth((q-.54)/.46)
    // The visible edge at the medial attachment is row 3, not 4.
    const tip=smooth((-q-.68)/.31)
    // Subdivision shortens the last segment of the shared temporal tip.
    // Compensate there without pulling both margins away from the globe.
    const temporal=(.115+.24*smooth((q-.945)/.055))*smooth((q-.63)/.37)
    const dx=clamp(cx+x-p[edge]+s*(.87*tip+temporal),-4.5,4.5)
    // Allow for the finite radius of the rolled margin. At the inner
    // attachment the upper row curves into the lacrimal lake.
    const lining=up?.082*w+.57*bell((q+.86)/.13):-.185*w
    const dy=clamp(cy+targetY-p[edge+1]+.045*w*(up?1:-1)+(1-blink)*lining,-6,6)
    const fold=up?curve.section(q)[3]-outlineFold(q,s):-(curve.lowerGap(q)-defaults.lowerGap)*.08
    for(let row=0;row<7;row++){
      const i=3*loops[row][j]
      const x0=p[i]-cx,y0=p[i+1]-cy
      const extra=(row<3?1-row/3:0)*w*fold
      const xx=x0+lift[row]*dx,yy=y0+lift[row]*dy+extra
      const R=r+clearance[row]
      const z0=Math.sqrt(Math.max(0,R*R-x0*x0-y0*y0))
      const z1=Math.sqrt(Math.max(0,R*R-xx*xx-yy*yy))
      // Preserve the tear lake and the corner's depth where the skin
      // leaves the spherical contact, instead of flattening it into a disc.
      const k=smooth((r-1.1-Math.abs(x0))/4)
      const z=p[i+2]+k*(z1-z0)
      p[i]=cx+xx
      p[i+1]=cy+yy
      p[i+2]=row<5?Math.max(z,cz+z1):z
    }
  }
}
const foldCache=new Map()
function outlineFold(q,s){
  if(!foldCache.has(s))foldCache.set(s,outline(defaults,{left:{},right:{},breath:0},s))
  return foldCache.get(s).section(q)[3]
}

// A small dynamic anatomical chart per eye. These are millimetres on the
// moving surface, including tilts and independent blink. No camera dependence.
// Sample the two creases from the Bezier control cage.
const N=96
const bell=x=>Math.exp(-x*x)
export function orbitalSurface(material){
  const verts=[[],[]], table=new Float32Array(4*(N+1))
  for(let i=0;i<material.length;i+=3){
    const x=Math.abs(material[i]),y=material[i+1],z=material[i+2]
    if(x>3&&x<62&&y>-27&&y<29&&z>-20)verts[material[i]>0?1:0].push(i)
  }
  // Sample the thickness above the reference globe rather than copying
  // its absolute radius onto the face's larger collision volume.
  function thickness(volume,x,y,side){
    const u=clamp(x+(volumeColumns-1)/2,0,volumeColumns-1.001)
    const v=clamp(y+11,0,volumeRows-1.001)
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
    const k=4*((side*volumeRows+j)*volumeColumns+i),h=k+4*volumeColumns
    const d=volume.data
    const height=(1-b)*(d[k]*(1-a)+a*d[k+4])+b*(d[h]*(1-a)+a*d[h+4])
    return height-shellZ(x*x+y*y,volume.config.globeRadius)
  }
  function fit(eyes,p,c,frame,volume){
    for(const [index,e] of eyes.entries()){
      const {s,center:[cx,cy,cz]}=e
      const pose=s<0?frame.left:frame.right
      const blink=clamp(Math.max(c.blink||0,pose.blink||0),0,1)
      const curve=e.curve
      const {mid,half}=curve
      const a=s*clamp(c[index?'eyeTiltR':'eyeTiltL']||0,-19,19)*Math.PI/180
      const cos=Math.cos(a),sin=Math.sin(a)
      // Read the two actual post-subdivision margins, even during a wink.
      for(const [k,line] of [e.upper,e.lower].entries()){
        const next=k===0?1:0
        let j=0
        const point=n=>3*line[s<0?line.length-1-n:n]
        const localX=i=>s*((p[i]-cx)*cos+(p[i+1]-cy)*sin)
        const localY=i=>(p[i+1]-cy)*cos-(p[i]-cx)*sin
        for(let l=0;l<=N;l++){
          const q=l*2/N-1,x=mid+half*q
          while(j<line.length-2&&localX(point(j+1))<x)j++
          const i=point(j),b=point(j+1),f=clamp((x-localX(i))/Math.max(.0001,localX(b)-localX(i)),0,1)
          const y=localY(i)*(1-f)+localY(b)*f
          table[4*l+k]=y
          if(next){
            const sec=curve.section(q)
            const travel=y-curve.cy-sec[0]-.88*sec[1]
            table[4*l+2]=curve.cy+sec[3]+(1-smooth((Math.abs(q)-.27)/.71))*
              ((.54-.25*blink)*travel-.22*pose.y+.18*blink+.45*(c.lift||0)-.62*(c.frown||0))
          }else table[4*l+3]=y-curve.lowerGap(q)
        }
      }
      for(const i of verts[index]){
        const x=s*((p[i]-cx)*cos+(p[i+1]-cy)*sin)
        const y=(p[i+1]-cy)*cos-(p[i]-cx)*sin
        const t=(x-mid)/half,u=Math.abs(t)
        if(u>1.95||y>24||y< -24||p[i+2]<cz-9)continue
        const col=clamp(.5*(1+t)*N,0,N),j=Math.min(N-1,Math.floor(col)),f=col-j
        const mix=n=>table[4*j+n]*(1-f)+table[4*j+4+n]*f
        const up=mix(0),low=mix(1),fold=y-mix(2),bag=y-mix(3)
        const w=(1-smooth((u-.61)/.50))*smooth((p[i+2]-cz-1)/5)
        if(w===0)continue
        const flex=1-.86*blink
        const upper=bell((fold+2.35)/2.12)*smooth((y-up)/2.1)
        const roll=.66*upper+.36*bell((fold-2.6)/3.2)-.29*bell(fold/1.26)
        const lower=.37*bell((y-low+2)/2.51)-.15*bell(bag/1.73)
        const dome=bell((x-pose.x*4)/7.65)*bell((y-pose.y*3)/5.7)
        const mantle=thickness(volume,x*s,y-.1*s,index)
        const contact=smooth((Math.max(y-up,low-y)-.28)/1.86)
        const relief=clamp(mantle-.64,-.22,1.9)
        const free=contact*bell(x/9.3)*bell((y-1.5)/8.2)
        p[i+2]+=w*(flex*roll+lower+blink*dome*(1.24-.45*free)+.3*free*relief)
        p[i+2]+=lidLift(e.cap,p[i]-cx,p[i+1]-cy,p[i+2]-cz)
      }
    }
  }
  return {fit}
}
