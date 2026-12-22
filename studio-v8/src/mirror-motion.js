import {createCheekTracking} from './cheek-tracking.js'
import {createFaceTracking} from './face-tracking.js'
import {createEyeTracking} from './eye-tracking.js'
import {createRetarget} from './retarget.js'

const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v))
const rotations=['yaw','pitch','roll']
const translations=['tx','ty','tz']

// A single detection, clock and neutral hold feed all three trackers.
// Always solve eye direction against physical head motion, even when
// the operator locks the virtual head for a close-up.
export function createMirrorMotion(){
  const cheeks=createCheekTracking(),mouth=createRetarget(),face=createFaceTracking(),eyes=createEyeTracking()
  function reset(){
    cheeks.reset()
    mouth.reset()
    face.reset()
    eyes.reset()
  }
  function sample(result,time,options={}){
    const output=mouth.sample(result,time,options)
    const source=output.tracking?result:null
    const config={...options,progress:output.progress,gain:1}
    const head=face.sample(source,time,config)
    head.puff=cheeks.update(source,time,config,head,output.pose)
    if(output.progress===1){
      head.puffL=cheeks.puffL
      head.puffR=cheeks.puffR
    }
    const gaze=eyes.sample(source,time,{...config,head})
    return {...output,head,gaze,unstable:mouth.unstable||eyes.unstable}
  }
  return {reset,sample}
}

// The lens choice is temporary. It cannot change the neutral geometry,
// the manual pose, the filters' state or the six mechanical channels.
function expression(pose,amount,sad){
  if(amount===1&&sad===1)return pose
  const tracks={}
  for(const key of ['left','right']){
    const s=pose.smileTracks[key]
    tracks[key]={...s,smile:clamp(s.smile*amount),cheek:clamp(s.cheek*amount)}
  }
  const {left,right}=tracks
  const out={...pose,smileTracks:tracks,smile:.5*(left.smile+right.smile),cheek:.5*(left.cheek+right.cheek)}
  for(const s of ['L','R']){
    const k='corner'+s,drop=pose['drop'+s]||0
    const weight=clamp(drop*amount*sad,0,1.3)
    out[k+'Y']=clamp(pose[k+'Y']-3.85*(weight-drop),-4,6)
    out[k+'Tilt']=clamp((pose[k+'Tilt']+18*drop)*amount-18*weight,-25,32)
  }
  return out
}
// Tongue colour is ambiguous inside the mouth. An internal observation
// never forces the jaw open. Only a protrusion clears room for the tip.
export function withTongue(pose,tongue){
  const out=clamp(((tongue?.out||0)-.2)/.8)
  const p={...pose,tongueOut:out,tongueSide:out?clamp(tongue.side||0,-1,1):0,
    tongueUp:out?clamp(tongue.up||0,-1,1):0}
  if(!out)return p
  const enter=clamp(out/.36)
  const space=enter*enter*(3-2*enter)
  const room=(.7+.1*out)*space
  p.jawOpen=Math.max(p.jawOpen,room)
  p.mouthOpen=Math.max(p.mouthOpen,room)
  p.part=Math.max(p.part,.5*space)
  p.lipSeal*=1-space
  p.lipFunnel*=1-space
  return p
}

export function composeMirror({pose,head,gaze,tongue},view,{
  emotion=1,sad=1,nose=1,projection=0,gain=1,turn=1,shift=1,brows=1,frown=1,look=1,lids=1,puff=1
}={}){
  const mimic={...head}
  const full=view==='face'
  for(const k of rotations)mimic[k]=full?clamp(head[k]*turn*gain,-1.23,1.23):0
  for(const k of translations)mimic[k]=full?clamp(head[k]*shift*gain,-55,55):0
  for(const k of ['sneerL','sneerR','noseLift'])mimic[k]=view==='lips'?0:clamp((head[k]||0)*gain*nose*emotion)
  for(const s of ['L','R']){
    const scale=view==='lips'?0:gain*emotion
    const inner=head['browInner'+s],outer=head['browOuter'+s]
    const medial=Math.max(0,inner-outer)
    mimic['browInner'+s]=clamp((inner+medial*(sad-1))*brows*scale)
    mimic['browOuter'+s]=clamp(outer*brows*scale)
    mimic['browDown'+s]=clamp(head['browDown'+s]*scale*frown)
  }
  mimic.puff=clamp(head.puff*gain*puff)
  for(const k of ['puffL','puffR'])mimic[k]=clamp((head[k]??head.puff)*gain*puff)
  const eye=side=>{
    const e=gaze[side]
    return {
      x:clamp(e.x*look*gain,-1,1),y:clamp(e.y*look*gain,-1,1),
      blink:clamp(e.blink*lids*gain),wide:clamp(e.wide*lids*gain*emotion),squint:clamp(e.squint*lids*gain*emotion)
    }
  }
  const mouth=withTongue(expression(pose,emotion,sad),tongue)
  mouth.lipBite=pose.lipBite??0
  if(projection>0){
    // Optional manual depth correction, in model mm. Follow the central
    // tubercle with the lateral tissue, even on a frozen video frame.
    mouth.lipUpperZ=clamp(mouth.lipUpperZ+.48*projection,0,3)
    mouth.lipAdvance=clamp(mouth.lipAdvance+.52*projection,0,5)
  }
  return {pose:{...mouth,mimic,...(view==='lips'?{}:{frown:0,lift:0,blink:0})},
    eyes:view==='lips'?null:{left:eye('left'),right:eye('right')}}
}

export function driveEyes(frame,eyes){
  if(!eyes)return frame
  const out={...frame,left:{...frame.left,...eyes.left},right:{...frame.right,...eyes.right}}
  for(const k of ['x','y','blink'])out[k]=.5*(eyes.left[k]+eyes.right[k])
  return out
}
