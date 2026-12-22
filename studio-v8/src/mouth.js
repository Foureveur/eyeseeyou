// Attach motion once to the neutral HM08 surface. The two lips overlap in
// projection even at rest. Follow their actual mesh connectivity to the
// interior edges, avoiding the shortcut through the air between them.
import {shapeVowels} from './vowel-shape.js'
import {biteLip} from './lip-bite.js'
import {turnLips} from './lip-turn.js'
import {sculptLips} from './lip-pose.js'
import {sculptPhiltrum} from './philtrum.js'
import {moveChin} from './chin-motion.js'
import {articulateSkin,smileOcclusion} from './jaw.js'
import {smileMuscles,rightWeight,blend} from './smile-muscles.js'
import {lowerLipForces,excursion,animateLowerLip} from './lower-lip.js'
import {animateUpperLip} from './upper-lip.js'
import {lipContact} from './lip-contact.js'
const mouthBindings=new WeakMap()
export const mouthDefaults={
  philtrumDepth:0,philtrumWidth:0,philtrumLength:0,philtrumRidge:0,
  mouthWidth:0,mouthCurve:0,mouthCorners:0,upperLip:0,lowerLip:0,mouthOpen:0,
  cupid:0,protrusion:0,smileBias:0,smilePad:1,smileEyes:.74,oralFinish:"detail",lipRake:3,lipPitch:1,lipCover:1.12,lipFascia:1,lipTension:1,lipWrap:1,lipGloss:.48,enamelShade:.74,
  jawOpen:0,jawFollow:1,jawSlide:1,cheekCompression:1,lipBalance:0,cornerRoll:.62,
  skinGlide:1,skinViscosity:.78,lipAnchor:1,lipRoll:1,modiolus:1,lowerSpread:1,
  tongueLift:0,tongueReach:0,tongueOut:0,tongueSide:0,tongueUp:0,gumHeight:0,gumFullness:0,gumScallop:1,oralWet:.5,oralBounce:1,lipTexture:.55
}
export const upperEdge=520,lowerEdge=523
const unit=x=>Math.min(1,Math.max(0,x))
function ramp(a,b,x){
  const u=unit((x-a)/(b-a))
  return u*u*(3-2*u)
}
const bell=(x,w)=>Math.exp(-x*x/(w*w))
function bind(rest,tri){
  const count=rest.length/3,links=new Array(count)
  const verts=[],neighbourhood=[]
  for(let n=0;n<count;n++){
    const i=3*n,x=Math.abs(rest[i]),y=rest[i+1],z=rest[i+2]
    if(x<69&&y< -13&&y> -100&&z> -31)neighbourhood.push(i)
    if(x>=44||y>=-40||y<=-86||z<=2)continue
    verts.push(i)
    if(x<19.3&&y<-47&&y>-75&&z>13)links[n]=[]
  }
  for(let i=0;i<tri.length;i+=3){
    for(let k=0;k<3;k++){
      const n=tri[i+k],m=tri[i+(k+1)%3]
      if(links[n]&&links[m]){links[n].push(m);links[m].push(n)}
    }
  }
  const bank=new Int8Array(count)
  for(const [seed,sign] of [[upperEdge,1],[lowerEdge,-1]]){
    const stack=[seed]
    bank[seed]=sign
    while(stack.length){
      const n=stack.pop()
      for(const m of links[n]??[]){
        if(bank[m])continue
        bank[m]=sign
        stack.push(m)
      }
    }
  }
  const weights=[]
  for(const i of verts){
    const x=rest[i],u=Math.abs(x),y=rest[i+1],z=rest[i+2]
    const edge=y+59.8-.5*bell(u-8,5)
    const blend=ramp(13,19.3,u)
    const side=bank[i/3]||Math.sign(edge)
    const lip=side*(1-blend)+blend*Math.tanh(edge*.79)
    const norm=ramp(2,14,z)*ramp(44,30,u)*ramp(-40,-50,y)*ramp(-86,-70,y)
    const face=norm*bell(edge,13)
    const corner=face*bell(u-21,10)
    const center=norm*bell(edge,12)*bell(u,18)
    const rim=norm*bell(edge,8.7)*ramp(21.3,4,u)
    const upper=norm*bell(edge-5.8,4.6)*ramp(22,5,u)
    const lower=norm*bell(edge+4.3,4.7)*ramp(22,6,u)
    const flare=norm*bell(u-16.7,4.4)*bell(edge,3)
    const cornerPull=norm*bell(u-23-.42*edge,5.1)*bell(edge-2,7)
    const cupid=norm*bell(edge-4,4.6)*(bell(u-5.3,3.8)-.67*bell(u,2.9))
    const junction=norm*bell(u,3.8)*bell(edge,5)
    const roll=norm*bell(u-18.7,4.1)*bell(edge,3.9)*ramp(14.5,20,z)
    // The junction of the cheek fibres sits lateral to the visible corner.
    // Couple both banks below the philtrum without welding their edges.
    const node=norm*bell(u-30,8.4)*bell(edge+.8,8.5)
    const insertion=norm*bell(u-22,13.4)*bell(edge,13.1)*ramp(1,14,u)
    const columns=norm*bell(u-4.1,4.5)*bell(edge-8.4,6.1)
    const chin=norm*bell(u,14)*bell(edge+10,5.1)
    const margin=norm*bell(edge,3.8)*ramp(20,12,u)*ramp(16,26,z)
    // The lower bank curves back into the mouth. Bind in material space
    // so the wet seam can stay in contact while the dry lip stretches.
    const bottom=norm*ramp(15,24,z)*ramp(19.2,10.8,u)*ramp(-77,-69,y)
      *(bank[i/3]===-1?1:bank[i/3]===1?0:ramp(-57,-63,y))
    const lowerFlank=bottom*bell(u-10.5,6.6)*ramp(0,7,u)*bell(edge+4,9)
    const lowerX=bottom*bell(edge+4.3,9)
    const support=norm*bell(u,9)*bell(edge+13,7.6)*ramp(-60,-65,y)
    // The dry edge travels a little farther than the wet edge. Local
    // coordinates belong to the lip at rest, before mandibular rotation.
    const bottomArc=norm*ramp(18.9,13.8,u)*ramp(12,21,z+.024*u*u)
      *(bank[i/3]===-1?1:bank[i/3]===1?0:ramp(-57,-64,y))*ramp(-77,-69,y)
    const flank=bell(u-7.9,5.2)
    const arcUp=bottomArc*(2.01+.74*flank-2.67*ramp(6.3,14.4,u))
    const release=bottomArc*ramp(18,3,u)*bell(edge+3,14)
    const arcX=bottomArc*Math.tanh(x/6)*(.61+.7*bell(u-12,7))*bell(edge+3,10)
    const arcRoll=bottomArc*bell(edge+10.7,6.6)
    // Spread the converging flanks into the cheek. A narrow, bank-only
    // influence leaves a block of dry vermilion under each corner.
    const wrap=norm*bell(u-16,7.4)*bell(edge+5.4,8.3)*ramp(6,17,z)
    const carry=wrap*ramp(2,-4,edge)
    const lateral=norm*bell(u-14,4.7)*bell(edge+6.6,6.6)*ramp(9,17,z)
    // The wet rim and the cutaneous insertion do not describe parallel
    // arcs. Bind each to its own station on the neutral surface.
    const web=norm*ramp(19.2,10.5,u)*ramp(9,18,z+.024*u*u)
    const sweep=norm*ramp(9,17,z)*bell(u-17.12,4.6)*bell(edge-2.2,5.6)
    const cap=web*(bank[i/3]===1?1:bank[i/3]===-1?0:ramp(-61,-55,y))
      *bell(edge-1.6,8.5)*(2.42-.21*bell(u-12,6)-.62*bell(u,3.8))
    const lowerWeb=bottomArc*bell(edge+2,12.5)
    const drape=lowerWeb*bell(u,8.8)
    const flankRise=lowerWeb*bell(u-14.6,5.6)
    const root=norm*bell(u-12.5,8)*bell(edge+6.6,6.8)*ramp(1,-5,edge)*ramp(10,18,z)
    const pulp=lowerWeb*bell(edge+4.8,4.5)*ramp(17,26,z+.024*u*u)
    const arch=pulp*(.99+.49*bell(u-12,6)-.55*bell(u-4.9,2.7))
    weights.push({i,sweep,cap,drape,flankRise,root,arch,wrap,carry,lateral,release,arcUp,arcX,arcRoll,lowerFlank,lowerX,support,node,insertion,columns,chin,margin,t:rightWeight(x),sign:Math.tanh(x*.08),lip,corner,center,rim,upper,lower,flare,cornerPull,junction,
      cupid,roll,wide:face*x/20*ramp(37,20,u),bow:rim*bell(u-6,3.6)})
  }
  const bindings={weights,bank,cornerPatch:Uint32Array.from(neighbourhood),contact:lipContact(rest,tri,bank)}
  mouthBindings.set(rest,bindings)
  return bindings
}

// Bend the line of contact relative to each *posed* tip, so this also
// works on wider faces or a stretched smile. Use the same height field
// for the two banks after contact. The field extends into the cheek and
// tails off before the cheek solver measures local compression.
function turnCorners(p,ids,ring,L,R){
  const left=3*ring[116],right=3*ring[52]
  const lx=-p[left],rx=p[right],ly=p[left+1],ry=p[right+1]
  for(const i of ids){
    const x=p[i],drive=x<0?L.rise:R.rise
    if(!drive)continue
    const u=Math.abs(x),dx=u-(x<0?lx:rx),h=p[i+1]-(x<0?ly:ry)
    if(dx<=-8||dx>=25||Math.abs(h)>=24)continue
    const bend=ramp(-8,1.15,dx)*ramp(24,9,Math.hypot(dx-1,h))
    const cheek=ramp(-17,5,p[i+2]+.5*Math.max(0,dx))
    p[i+1]+=drive*bend*cheek
  }
}

export function relaxMouth(p,rest,c,tri,action=smileMuscles(c),tips,ring){
  const {left:L,right:R}=action
  const {part=0,mouthWidth:width=0,mouthCorners:corners=0,mouthCurve:curve=0,
    upperLip:up=0,lowerLip:lo=0,mouthOpen:open=0}=c
  const fibre=lowerLipForces(c,L,R)
  const {weights,bank,contact,cornerPatch}=mouthBindings.get(rest)??bind(rest,tri)
  // Couple the cheeks to the lower lip only as an open smile develops.
  // Leave the central release free when the chin is lowered for speech.
  const effort=side=>ramp(.16,1,.48*side.lift+.52*side.wide)
  const leftArc=effort(L),rightArc=effort(R)
  // Extra transverse stretch needs opposition at both ends of the lip.
  const bilateral=Math.sqrt(leftArc*rightArc)
  // Slack lost as the lower incisors rise. Recover it on the free
  // margin, fading to zero below the lip and at the two attachments.
  const unroll=3.06*smileOcclusion(c)*ramp(0,1.3,open+part)*Math.min(1,Math.max(0,c.jawFollow??1))
    *(1-ramp(0,.35,c.lipBite??0))
  // Strong roll in either direction and a high insertion already consume the room
  // under the incisors. Ease the extra curl before it can fold back.
  const room=1-.97*ramp(.3,1.85,(c.lowerSeat??0)+1.4*Math.abs(c.lowerEversion??0))
  const strength=room*(1-.28*smileOcclusion(c))*Math.min(1.6,Math.max(0,c.lowerArc??1))*ramp(.02,1.22,open+part)
    *(1-ramp(.0,.56,c.lipBite??0))*(1-ramp(.02,.71,c.jawOpen??0))
  const drapeGain=unit((c.lowerDrape??1)/1.5)*1.5
  const taperGain=unit((c.lowerTaper??1)/1.5)*1.5
  const occlusion=smileOcclusion(c)
  const drop=1.04*drapeGain-2.15*occlusion
  const free=1-ramp(0,.35,c.lipBite??0)
  for(const {i,sweep,cap,drape,flankRise,root,arch,wrap,carry,lateral,release,arcUp,arcX,arcRoll,lowerFlank,lowerX,support,node,insertion,columns,chin,margin,t,sign,lip,corner,center,rim,upper,lower,flare,cornerPull,wide,bow,cupid,junction,roll} of weights){
    const skew=(c.smileBias||0)*sign
    const s=blend(L.pull,R.pull,t)
    const active=blend(L.lift,R.lift,t),widePull=blend(L.wide,R.wide,t)
    const elevator=blend(L.upper,R.upper,t),press=blend(L.press,R.press,t)
    const restLift=blend(L.offset,R.offset,t)*(1-.68*ramp(1.05,1.65,active))
    const seal=1-ramp(0,.22,open+part+(c.jawOpen??0))
    const gap=5.65*open+2.25*ramp(.67,1,s)*(1-.73*part)*(1-open)*(1-seal)
    const spread=width*3.1+widePull*1.28
    const lift=1.36*elevator-curve*2.4
    const cushion=roll*(c.cornerRoll??.62)*(.73+.52*active)
    // The corner shares one insertion between the diagonal and lateral
    // pulls. The upper lip rolls upward, the oral sphincter narrows the gap.
    p[i]+=wide*spread-.53*sign*cushion+sign*corner*(2.45*(widePull-active)-.54*press)
    const suspend=blend(L.suspension,R.suspension,t)
    p[i+1]+=3.12*insertion*suspend+corner*(2.45*(active-widePull)+2.25*restLift)
      +upper*1.48*(elevator-s)-rim*lip*press*.86
    p[i+2]+=rim*press*.57-cornerPull*.68*(widePull-s)
    p[i+1]+=corner*(corners*3.3-.45*active+skew*2.6)+center*lift+bow*.21*s
      +cupid*(1.34*(c.cupid||0)+.21*s)
      +rim*(-.04+.55*lip)*gap+upper*(1.28*up+.32*elevator)-lower*(1.37*lo-.15*s)
      +junction*(.27+.37*s+.18*open)+.29*lip*cushion
      -.69*flare*lip*(1-part)*(1-.85*open)+flare*.92*active
    p[i+2]+=upper*(1.52*up+.51*elevator)+lower*(1.48*lo-.26*s)+rim*(.23*open-.7*width)
      -cornerPull*1.05*active+flare*(.38+.39*lip)*(1-part)*(1-.36*open)+1.16*cushion
      +3.05*(c.protrusion||0)*center

    // Tension first reaches the lateral convergence, then spreads medially.
    // Paired upper anchors restrain the centre during a closed smile.
    // The lower sulcus follows the jaw after this correction. Roll the wet
    // margin posteriorly with stretch, leaving the central tubercle fuller.
    const tensionSide=blend(L.skin,R.skin,t)
    // The depressor acts off centre and the mentalis supports the
    // middle from below. Keep the vermilion free to roll over the jaw.
    if(lowerX||support){
      const down=blend(fibre.left.down,fibre.right.down,t)
      const chinLift=blend(fibre.left.chin,fibre.right.chin,t)
      p[i]+=lowerX*excursion(fibre,rest[i])
      p[i+1]+=1.18*support*chinLift-1.57*lowerFlank*down
      p[i+2]+=.84*support*chinLift-.54*lowerFlank*down
    }
    // The upper return and commissure follow local traction even
    // when the user has set the lower curve to zero.
    const tension=bilateral*blend(leftArc,rightArc,t)*ramp(.02,1.22,open+part)
    p[i]+=(1.12-1.65*occlusion)*tension*sign*corner
    p[i+2]-=.56*tension*upper
    // Drive the rim with muscle traction. The insertion moves with the
    // slower skin track. Preserve the controls for manual shaping and bite.
    const stretch=tension*free
    const loose=stretch*room
    const draw=loose*taperGain
    const skin=draw*(1+.64*(tensionSide-s))
    p[i+1]+=stretch*(cap*(1+.38*occlusion)-1.08*corner+sweep*(.73+.67*lip))-loose*drop*drape
      +draw*(1.43+.22*occlusion)*flankRise+skin*.88*root
    p[i]-=sign*(draw*.21*flankRise+skin*.24*root)
    p[i+2]-=draw*.56*arch+skin*.44*root
    // Carry the lateral lower bank towards the cheek. Spread the
    // change in curvature along the flank before reaching the corner.
    const flank=tension*room*lateral
    p[i]+=sign*flank*.87
    p[i+1]+=flank*1.72
    p[i+2]-=flank*.46
    if(strength&&(arcUp||arcX||arcRoll||wrap)){
      const pull=strength*blend(leftArc,rightArc,t)
      p[i]+=pull*(arcX+2.6*sign*wrap)+unroll*.23*sign*wrap
      p[i+1]+=pull*(arcUp+1.08*arcRoll+.68*carry)
      p[i+2]-=pull*(.37*arcRoll+1.67*carry)
    }
    p[i+1]-=(release-.105*arcRoll)*unroll
    const move=node*(c.modiolus??1)
    const hold=(c.lipAnchor??1)*tensionSide
    const turn=(c.lipRoll??1)*margin*widePull
    p[i]+=sign*(.73*move*widePull-.39*columns*hold)
    p[i+1]+=move*.83*active+hold*(.31*chin-.48*columns-.56*seal*center)
      +turn*(.18*lip-.43*seal*lip)-.46*seal*rim*lip*s
    p[i+2]-=move*(.48*active+.25*widePull)+hold*(.32*chin+.18*columns)
      +turn*(.48-.23*junction)
  }
  sculptPhiltrum(p,rest,c)
  moveChin(p,rest,c)
  animateLowerLip(p,rest,c,bank,fibre)
  articulateSkin(p,rest,c,bank,action)
  sculptLips(p,rest,c,bank)
  animateUpperLip(p,rest,c,bank,fibre)
  turnLips(p,rest,c,bank)
  shapeVowels(p,rest,c,bank,tri)
  if(c.lipBite&&tips)biteLip(p,rest,c,bank,tips,ring)
  contact(p,c)
  if(ring&&(L.rise||R.rise))turnCorners(p,cornerPatch,ring,L,R)
}
