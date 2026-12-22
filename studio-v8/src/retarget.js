import {jawPose} from './jaw.js'
import {lipDefaults} from './lip-pose.js'
import {cornerDefaults} from './traction.js'

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))

const mix=(a,b,t)=>a+(b-a)*t
function smooth(lo,hi,x){
  const u=clamp((x-lo)/(hi-lo))
  return u*u*(3-2*u)
}
const quiet={
  ...cornerDefaults,...lipDefaults,chinLift:0,dropL:0,dropR:0,lipFunnel:0,lipRelease:0,part:0,jawOpen:0,mouthOpen:0,lipSeal:0,rollUpper:0,rollLower:0,
  left:0,right:0,leftCheek:0,rightCheek:0
}

// Reference amplitudes only for estimating the speed of a combined gesture.
// Millimetres and degrees must not dominate the unitless muscle controls.
const travel={
  cornerLX:3,cornerRX:3,cornerLY:3,cornerRY:3,cornerLTilt:11,cornerRTilt:11,
  lipAdvance:4.2,lipUpperX:1.2,lipUpperY:3,lipUpperZ:2,lipLowerX:1.85,lipLowerY:3,
  lipUpperL:1.7,lipUpperR:1.7,lipLowerL:2,lipLowerR:2
}

// Input is the original camera frame. Only the preview is flipped. Project
// onto the eye line in pixel space, in units of outer canthus distance.
// MediaPipe's anatomical left (291) appears on the left of the mirror.
function observe(result,aspect){
  const marks=result?.faceLandmarks?.[0]
  const scores=result?.faceBlendshapes?.[0]?.categories
  if(!marks||!scores?.length)return null
  const [a,b,l,r,u,d]=[33,263,291,61,13,14].map(i=>marks[i])
  if(![a,b,l,r,u,d].every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)))return null
  const dx=b.x-a.x,dy=(b.y-a.y)/aspect
  const m=result.facialTransformationMatrixes?.[0]?.data
  // The head and mouth can turn independently. In a 3D stream the
  // second matrix column points up (image y and landmark z reversed).
  // Project the same mouth distances in head space before calibration.
  const length=m&&Math.hypot(m[4],m[5],m[6])
  const local=length>1e-6&&Number.isFinite(length)&&[a,b,l,r,u,d].every(p=>Number.isFinite(p.z))
  const dz=local?b.z-a.z:0
  const scale=dx*dx+dy*dy+dz*dz
  if(scale<.025**2)return null
  const x=p=>((p.x-a.x)*dx+(p.y-a.y)*dy/aspect+(local?(p.z-a.z)*dz:0))/scale
  const y=local
    ?p=>(-(p.x-a.x)*m[4]+(p.y-a.y)*m[5]/aspect+(p.z-a.z)*m[6])/(length*Math.sqrt(scale))
    :p=>((p.y-a.y)*dx/aspect-(p.x-a.x)*dy)/scale
  const width=x(l)-x(r),mid=.5*(y(u)+y(d))
  if(width<.12||width>1.3)return null
  const frame={width,gap:y(d)-y(u),riseLeft:mid-y(l),riseRight:mid-y(r)}
  // Local centre of the upper lip. The lateral nasal walls are a
  // steadier origin than the mobile tip, alae or mandibular landmarks.
  const available=ids=>ids.every(i=>Number.isFinite(marks[i]?.x)&&Number.isFinite(marks[i]?.y)&&(!local||Number.isFinite(marks[i].z)))
  const mean=(fn,ids)=>ids.reduce((sum,k)=>sum+fn(marks[k]),0)/ids.length
  const support=available([6,168,197])?[6,168,197]:[33,263]
  if(available([0,13])){
    const upper=fn=>.47*fn(marks[0])+.37*fn(u)+.16*(available([37,267,82,312])?mean(fn,[37,267,82,312]):fn(u))
    frame.upperHeight=mean(y,support)-upper(y)
    if(available([2]))frame.upperLocal=y(marks[2])-upper(y)
    frame.upperSide=mean(x,support)-upper(x)
    const lengthZ=local&&Math.hypot(m[8],m[9],m[10])
    if(lengthZ>1e-6&&Number.isFinite(lengthZ)){
      const z=p=>((p.x-a.x)*m[8]-(p.y-a.y)*m[9]/aspect-(p.z-a.z)*m[10])/(lengthZ*Math.sqrt(scale))
      // Relative to both optical axis and the local muzzle. The centre
      // can lead even when the lip corners do not move at all.
      frame.upperDepth=upper(z)-mean(z,support)
      frame.upperBow=upper(z)-.5*(z(l)+z(r))
    }
  }
  if(available([200,199,152,148,377])){
    const pad=.64*y(marks[200])+.36*y(marks[199])
    frame.pad=mean(y,support)-pad
    frame.padRim=mean(y,[152,148,377])-pad
    if(available([17,2])){
      frame.chinFold=.5*(y(l)+y(r))-y(marks[17])
      frame.chinNose=y(marks[2])-pad
    }
  }
  for(const {categoryName,score} of scores){
    if(/^(jaw|mouth|cheek)/.test(categoryName)&&Number.isFinite(score))frame[categoryName]=clamp(score)
  }
  return frame
}

// These response curves are artistic. The smile rig already raises and
// stretches both corners. Add only the residual contributions of other
// muscles, and share one opening budget between the lips and the jaw.
function solve(frame,base,sigma,gain,finesse,opening,center,chin){
  // The knee follows the measured scatter of each score or distance.
  // Continuous attenuation keeps sub-threshold signals alive. The boost
  // decays quickly so Finesse does not change large excursions.
  const delta=k=>(frame[k]||0)-(base[k]||0)
  function response(k,range=1,offset=0){
    const u=clamp((delta(k)-offset)/range)
    if(u===0)return 0
    const scatter=k==='gap'?Math.min(.002,sigma.gap||0):sigma[k]||0
    const noise=clamp(scatter/Math.abs(range),.001,.05)
    const knee=noise*(3.25-.8*finesse)
    const confidence=1/(1+(knee/u)**4)
    const boost=1+.56*finesse*Math.exp(-u/.085)*(1-u)
    return clamp(gain*u*boost*(confidence+(1-confidence)*u))
  }
  const signal=k=>response(k,Math.max(.45,1-(base[k]||0)))
  const seal=Math.max(signal('mouthClose'),signal('mouthPressLeft'),signal('mouthPressRight'))
  const jaw=signal('jawOpen')
  // An AU can saturate with the jaw still opening, or label a tall A as
  // a smile. Recover the gap relative to this performer's neutral width.
  // Keep the old response near the contact line, then distribute the
  // remaining excursion across jaw rotation, lip separation and lip body.
  const g=.68*clamp(opening*response('gap',.68*clamp(base.width,.42,.61)))
  // At rest the two inner edges overlap by ~0.8 mm. Let a small
  // deliberate motion clear this overlap without stretching large vowels.
  const fit=smooth(.005,.047,g)
  const gap=clamp(opening*response('gap',.17))
  const aperture=clamp(.76*gap+.32*opening*jaw*(1-seal))
  const halfGap=.5*Math.max(0,delta('gap'))
  const drift=clamp(.5*(delta('riseLeft')+delta('riseRight')),-halfGap,halfGap)
  const spread=response('width',.11)
  const round=Math.max(signal('mouthPucker'),.92*signal('mouthFunnel'))
  const purse=response('width',-.16)
  const gather=clamp(.65*round+.55*purse)
  // Signed local displacements. Reject absent observations rather than
  // subtracting the neutral from a missing channel. Suppress sub-pixel
  // jitter especially on monocular depth.
  function signed(k,range,floor){
    if(!(k in frame&&k in base))return 0
    const d=delta(k)
    const knee=clamp((sigma[k]||0)*(2.6-.6*finesse),floor,.25*range)
    return clamp(gain*d/range*d*d/(d*d+knee*knee),-1,1)
  }
  const front=clamp(center*(.67*signed('upperDepth',.049,.005)+.48*signed('upperBow',.036,.0035)))
  // On a wide vowel the upper bridge can move with the fitted skull.
  // Compare to the columella as well, but never let a lifted nose alone
  // produce a downward motion of the lip.
  const height=signed('upperHeight',.046,.0035)
  const relative=signed('upperLocal',.046,.0035)
  const hinge='upperLocal' in base&&'upperLocal' in frame?smooth(.04,.21,jaw):0
  const lift=clamp(center*height*(1-.82*hinge*(1-clamp(relative/(height||1)))),-1,1)
  const horizontal=center*signed('upperSide',.043,.0035)
  const roundPush=clamp(.84*round+.3*purse+.18*signal('jawForward'))
  const push=clamp(roundPush+(1-roundPush)*.73*front)
  const shift=signal('mouthRight')-signal('mouthLeft')
  const slide=signal('jawRight')-signal('jawLeft')
  const p={...quiet}
  p.part=clamp((g-.10)*2.12)
  p.jawOpen=mix(aperture*(.18+.48*jaw),clamp(g*(.89+.65*jaw)),fit)
  p.mouthOpen=mix(aperture*(.9-.24*jaw),clamp(.105+2.03*g-.26*p.part),fit)
  // A measured aperture can come entirely from the upper lip. Reserve
  // its share before moving the hinge, including on an isolated snarl.
  const raising=lift>0?smooth(.15,.72,delta('upperHeight')/Math.max(.019,delta('gap')))*
    smooth(.004,.015,delta('upperHeight'))*(1-smooth(.02,.13,jaw))*smooth(.006,.018,delta('gap')):0
  p.jawOpen*=1-raising
  p.mouthOpen*=1-raising
  p.lipSeal=seal*(1-aperture)
  p.rollUpper=signal('mouthRollUpper')-.23*round
  p.rollLower=signal('mouthRollLower')-.32*round
  p.lipFunnel=smooth(0,.91,gather)
  p.lipRelease=smooth(.15,.55,g)*(1-p.lipFunnel)
  p.lipAdvance=4.5*push
  p.lipUpperZ=.30*push*gather+2.35*front
  p.lipLowerZ=.44*push*gather+.49*front
  p.lipUpperX=clamp(1.2*shift+1.85*horizontal*(1-.65*Math.abs(shift)),-2,2)
  p.lipLowerX=1.15*shift+.7*slide
  p.lipLowerY=1.25*signal('mouthShrugLower')
  const upperBias=.9*signal('mouthShrugUpper')-1.42*p.part*(1-gather)
  const centralY=lift*(lift>0?3.9+3.45*raising:2)
  p.lipUpperY=clamp(centralY+upperBias*(1-Math.abs(lift)),-2,4)
  // Remove jaw travel using the lower rim as a moving reference. With
  // the lips sealed the pad may also move together with that rim.
  const rigid=smooth(.008,.102,g+.09*jaw)
  let pad=mix(signed('pad',.047,.005),signed('padRim',.033,.0035),.44+.56*rigid)
  if('chinFold' in frame&&'chinFold' in base){
    // The estimated contour often moves *with* the soft tissue. On a
    // closed mouth combine lower vermilion travel with central support.
    const cue=signed('chinFold',.013,.004)
    const support=clamp((delta('chinNose')*Math.sign(cue)+.004)/.009)
    const offset=.5*(delta('riseLeft')+delta('riseRight')-delta('gap'))
    const gate=(1-smooth(.006,.012,delta('gap')))*(1-smooth(.011,.028,Math.abs(offset)))*(1-smooth(.06,.36,round))
    pad=mix(pad,cue*support*gate,.88*(1-rigid))
  }
  p.chinLift=clamp(chin*(pad+.5*signal('mouthShrugLower')*(1-Math.max(pad,0))),-1,1)
  const speaking=Math.max(smooth(.04,.31,g),gather)
  const sealSides=gather*(.12+.88*smooth(.018,.13,g))
  const angle=jawPose(p).angle
  for(const [side,key,sign] of [['Left','left',-1],['Right','right',1]]){
    const s=side[0],rise='rise'+side
    const up=response(rise,.072,drift)
    // Look for either a unilateral lift or a real horizontal extension
    // before recruiting the two zygomatics during a large opening.
    const support=clamp(.9*spread+up)
    const smile=clamp(.84*signal('mouthSmile'+side)+.25*up)*(1-.98*speaking*(1-support))
    const sag=response(rise,-.052,drift)
    // Keep the two corners independent. A vowel already pulls the
    // corners down as the jaw opens. Do not recruit the depressors twice.
    const frown=clamp(1.32*signal('mouthFrown'+side)+.9*sag*(1-speaking))*(1-smile)
    p['drop'+s]=frown
    const stretch=Math.max(signal('mouthStretch'+side),.6*signal('mouthDimple'+side))
    p[key]=smile
    p[key+'Cheek']=.25*signal('cheekSquint'+side)
    p['corner'+s+'Tilt']=6*smile-18*frown
    // Keep the corner a little below the upper lip on an open vowel.
    // The jaw and the stock part blend already lower its attachment.
    const descent=33*angle+2.62*p.part
    const target=response(rise,-.10,halfGap)*8
    p['corner'+s+'Y']=clamp(-3.85*frown+fit*(1-smile)*clamp(descent-target,-2,3.8),-4,6)
    const stretchX=Math.max(2.6*stretch,3.7*spread)*(1-.8*smile)
    const pull=(1-gather)*stretchX-3.32*gather
    p['corner'+s+'X']=sign*clamp(pull+sign*1.4*shift,-3.5,5)
    p['lipUpper'+s]=1.7*signal('mouthUpperUp'+side)*(1-.55*smile)-1.48*sealSides
    p['lipLower'+s]=-2*signal('mouthLowerDown'+side)*(1-.45*aperture)+1.4*sealSides
  }
  // Estimate the separation already created by the HM08 pose, in mm at
  // the inner seam. Send only the residual to the central lower lip.
  const estimated=68.5*angle+6.2*p.mouthOpen+4.5*p.part-1.42+p.lipUpperY
    +.315*(p.lipUpperL+p.lipUpperR-p.lipLowerL-p.lipLowerR)-2.15*p.lipSeal
  // Preserve a measured seal when both lips travel up together. When
  // only the upper lip rises, the measured gap already includes it.
  const follow=centralY*(1-fit)
  p.lipLowerY=clamp(p.lipLowerY+follow+fit*clamp(estimated-(42-18*raising)*g,-5,.5+Math.max(0,centralY)),-5,2)
  if(centralY>2&&fit<1)p.lipUpperY=mix(2,p.lipUpperY,fit)
  return p
}

function patch({left,right,leftCheek,rightCheek,...pose}){
  // Neither identity nor per-side muscle gains are replaced by the camera.
  pose.smileTracks={left:{smile:left,cheek:leftCheek},right:{smile:right,cheek:rightCheek}}
  pose.smile=.5*(left+right)
  pose.cheek=.5*(leftCheek+rightCheek)
  pose.cornerFollow=null
  return pose
}

export function createRetarget(){
  let base,sigma,n,progress,lastTime,lastFace,filtered,poorHold
  function reset(){
    base={}
    sigma={}
    n=progress=0
    poorHold=false
    lastTime=lastFace=null
    filtered={...quiet}
  }
  reset()
  function sample(result,timeMs,{gain=1,smoothing=55,aspect=1,finesse=1,opening=1,center=1,chin=1}={}){
    const time=Number.isFinite(timeMs)?Math.max(lastTime??timeMs,timeMs):lastTime??0
    const dt=time-(lastTime??time)
    const lost=time-(lastFace??time)
    const frame=observe(result,Number.isFinite(aspect)&&aspect>0?aspect:1)
    if(progress<1&&lost>260)reset()
    lastTime=time
    if(frame){
      if(progress<1){
        // Welford moments during the neutral hold. No frames or landmarks
        // are retained. The final per-channel deviations last one session.
        n++
        for(const k in frame){
          const d=frame[k]-(base[k]||0)
          base[k]=(base[k]||0)+d/n
          sigma[k]=(sigma[k]||0)+d*(frame[k]-base[k])
        }
        progress=Math.min(1,(n-1)/5,progress+(n>1?Math.min(lost,150)/750:0))
        if(progress>1-1e-8){
          progress=1
          for(const k in sigma)sigma[k]=Math.sqrt(Math.max(0,sigma[k]/(n-1)))
          // Speaking during setup used to make a half-open mouth the
          // zero for every future vowel. Limit only the neutral gap and
          // shift the reference seam together with the lower edge.
          const limit=.025*base.width
          poorHold=base.gap>2*limit
          if(base.gap>limit){
            const excess=base.gap-limit
            base.gap=limit
            base.riseLeft-=.5*excess
            base.riseRight-=.5*excess
          }
        }
      }else{
        const target=solve(frame,base,sigma,Number.isFinite(gain)?clamp(gain,0,3):1,
          Number.isFinite(finesse)?clamp(finesse,0,2):1,Number.isFinite(opening)?clamp(opening,0,3):1,
          Number.isFinite(center)?clamp(center,0,3):1,Number.isFinite(chin)?clamp(chin,0,3):1)
        const tau=Number.isFinite(smoothing)?clamp(smoothing,0,400):55
        // A shared rate preserves coordination between teeth, lips and
        // cheeks. Exact decay for error' = -error * (1 + 3*peak) / tau.
        let peak=0
        for(const k in filtered)peak=Math.max(peak,Math.abs(target[k]-filtered[k])/(travel[k]||1))
        const decay=tau?Math.exp(-dt/tau):0
        const follow=1-decay/(1+3*peak*(1-decay))
        for(const k in filtered){
          const value=filtered[k]+follow*(target[k]-filtered[k])
          filtered[k]=Math.abs(value)<1e-9?0:value
        }
      }
      lastFace=time
    }else if(lost>120){
      // Dropouts shorter than 120 ms do not interrupt a sustained gesture.
      const retain=lost>=650?0:Math.exp(-Math.min(dt,lost-120)/110)
      for(const k in filtered)filtered[k]=retain?filtered[k]*retain:0
    }
    return {pose:patch(filtered),progress,tracking:!!frame}
  }
  return {sample,reset,get unstable(){
    return progress===1&&(poorHold||sigma.gap>.013||sigma.width>.024||sigma.mouthSmileLeft>.09||sigma.mouthSmileRight>.09)
  }}
}
