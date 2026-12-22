import {upperEdge,lowerEdge} from './mouth.js'
import {placeMouth} from './mouth-position.js'
import {jawPose,moveJaw} from './jaw.js'

// Closed cross-sections, running from the apex toward the root. The front
// is narrow enough to sit inside the incisor arch. Dimensions are local
// choices for the registered atlas, not measured anatomy.
const rings=60,sides=64
const bell=x=>Math.exp(-x*x)
const clamp=x=>Math.min(1,Math.max(-1,x??0))
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Use the fitted crowns in unplaced head space, just like the lip seam.
// The lower biting edge rotates around the jaw hinge before placement.
function passage(teeth,skin,jaw,m){
  let roof=Infinity,floor=-Infinity
  for(const {mesh,rest} of teeth){
    const lower=mesh.name.startsWith('Lower')
    for(let i=0;i<rest.length;i+=3){
      if(Math.abs(rest[i])>10)continue
      const y=rest[i+1]
      if(lower)floor=Math.max(floor,y+jaw.cos*(y-jaw.py)-jaw.sin*(rest[i+2]-jaw.pz)+jaw.dy)
      else roof=Math.min(roof,y)
    }
  }
  // Standalone mesh previews may not have the atlas attached.
  if(!Number.isFinite(roof))roof=-62-6*m
  if(!Number.isFinite(floor))floor=roof-82*jaw.angle
  let exit=26
  if(skin){
    roof=Math.min(roof,skin[3*upperEdge+1])
    floor=Math.max(floor,skin[3*lowerEdge+1])
    exit=Math.max(skin[3*upperEdge+2],skin[3*lowerEdge+2])
  }
  return {center:(roof+floor)*.5,gap:roof-floor,exit}
}

export function createTongue(T,material,groups=[]){
  const teeth=groups.filter(g=>g.layer==='teeth'&&g.mesh.name.includes('incisor'))
  const count=(rings-1)*sides+2,base=new Float32Array(3*count)
  const geo=new T.BufferGeometry(),indices=[],uv=new Float32Array(2*count)
  const live=new T.BufferAttribute(base.slice(),3)
  live.setUsage(T.DynamicDrawUsage)
  const at=(s,k)=>s===0?0:s===rings?count-1:1+(s-1)*sides+k%sides
  for(let s=0;s<rings;s++)for(let k=0;k<sides;k++){
    const a=at(s,k),b=at(s,k+1),c=at(s+1,k),d=at(s+1,k+1)
    if(s)indices.push(a,b,c)
    if(s<rings-1)indices.push(b,d,c)
  }
  geo.setIndex(indices)
  geo.setAttribute('position',live)
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  const mesh=new T.Mesh(geo,material)
  mesh.name='Langue'
  const follow=new Float32Array(count)
  let lastLift,lastAdvance,lastMorph,lastAngle,lastSlide,lastNarrow,lastBulk
  function shape(m,lift,advance,narrow,gumBulk){
    for(let s=0;s<=rings;s++){
      const t=.5-.5*Math.cos(Math.PI*s/rings),root=t*t
      const taper=Math.sqrt(Math.max(0,4*t*(1-t)))
      const tip=bell(t/.26)
      // Spread the front. Pull in the edges further back by the molars.
      const spread=1+.13*bell(t/.3)-.045*gumBulk*bell((t-.37)/.2)
      const width=(11.8+6*t-narrow)*spread*taper*(1+.04*m)
      const depth=10.4-55.4*t+advance*tip-1.6*m*t
      const center=-63.2-6.1*m-2.2*t-6.7*root+lift*(2.5*tip+.85*bell(t/.55))
      const bulk=(5.65+9.2*t)*taper
      for(let k=0;k<(s&&s<rings?sides:1);k++){
        const angle=2*Math.PI*k/sides,u=Math.sin(angle),v=Math.cos(angle)
        const i=at(s,k),x=u*width
        const dorsal=Math.max(0,v)
        const groove=1.35*bell(x/1.76)*bell((t-.34)/.34)*dorsal*taper
        // Flatten the dorsum while retaining a round underside.
        const top=bulk*v*(v>0 ? .88+.28*u*u : 1)+1.23*taper*dorsal*u*u-groove
        base[3*i]=x
        base[3*i+1]=center+top
        base[3*i+2]=depth-.9*taper*u*u+.34*taper*dorsal
        uv[2*i]=x*.028+.5
        uv[2*i+1]=t
        follow[i]=.77-.48*t+.1*(1-dorsal)
      }
    }
    geo.attributes.uv.needsUpdate=true
  }
  // Stretch the anterior rings only. Within the arches the cross-section
  // is constrained by the narrower of the tooth and lip apertures. The free
  // segment can steer sideways and curl once it has cleared the vermilion.
  function extend(out,side,up,{center,gap,exit}){
    const p=live.array,travel=out*(exit+20-p[2])
    for(let s=0;s<rings;s++){
      const t=.5-.5*Math.cos(Math.PI*s/rings)
      if(t>=.56)break
      const dz=travel*(1-ramp(0,.56,t))
      const q=Math.min(1,t/.13),round=Math.sqrt(q*(2-q))
      const width=round*(8.6+1.25*ramp(.07,.25,t))
      const height=round*Math.min(4.3,.31*gap)
      for(let k=0;k<(s?sides:1);k++){
        const i=at(s,k)*3,z=p[i+2]+dz
        p[i+2]=z
        const w=ramp(-10,9,z)*ramp(0,.16,out)
        if(!w)continue
        const a=2*Math.PI*k/sides,u=Math.sin(a),v=Math.cos(a)
        const free=ramp(exit,exit+24,z)
        const x=width*u
        const groove=.18*bell(x/1.65)*Math.max(0,v)
        p[i]+=w*(x+10*side*free-p[i])
        p[i+1]+=w*(center+height*(v-groove)+(10*up-3.4)*free-p[i+1])
      }
    }
  }
  let lastOut=0,lastSide,lastUp,lastPassage
  function update(c,changed,skin){
    const jaw=jawPose(c)
    const m=c.masculine??0,lift=clamp(c.tongueLift),reach=clamp(c.tongueReach)
    // Fit to the lower arch relative to Nova. A lowered tip has less
    // room to advance past the gum line. Retraction stays independent.
    const narrow=4.5*Math.max(0,-clamp(c.jaw)-.24)
    const gumBulk=Math.max(0,clamp(c.gumFullness))
    const setback=4*Math.max(0,-clamp(c.chin)-.28)+1.5*Math.max(0,clamp(c.gumHeight))*gumBulk
    const advance=2.35*reach-.8*(1+reach)*Math.max(0,-lift)-setback
    const request=Math.max(0,clamp(c.tongueOut))*ramp(.08,.145,jaw.angle)
    const port=request?passage(teeth,skin,jaw,m):null
    const out=port?request*ramp(7,12,port.gap):0
    const side=out?clamp(c.tongueSide):0,up=out?clamp(c.tongueUp):0
    if(changed||m!==lastMorph||lift!==lastLift||advance!==lastAdvance||
        narrow!==lastNarrow||gumBulk!==lastBulk){
      shape(m,lift,advance,narrow,gumBulk)
      lastLift=lift;lastAdvance=advance;lastMorph=m
      lastNarrow=narrow;lastBulk=gumBulk
    }else if(jaw.angle===lastAngle&&jaw.dz===lastSlide&&out===lastOut&&
      (!out||(lastSide===side&&lastUp===up&&lastPassage.center===port.center&&
      lastPassage.gap===port.gap&&lastPassage.exit===port.exit)))return
    lastOut=out;lastUp=up;lastSide=side;lastPassage=port
    lastAngle=jaw.angle;lastSlide=jaw.dz
    live.array.set(base)
    if(jaw.angle)for(let i=0;i<count;i++)moveJaw(live.array,i*3,follow[i],jaw)
    if(out)extend(out,side,up,port)
    placeMouth(live.array,c)
    live.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  return {mesh,update}
}
