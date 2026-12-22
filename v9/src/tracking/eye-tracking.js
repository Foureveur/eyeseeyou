// MediaPipe sees the original video. Names refer to the performer's side,
// which is also the side of the screen in the mirrored preview. Both sets
// of canthi are ordered in increasing raw image X.
const sides={
  left:{name:'Left',corners:[362,263],iris:473,lids:[[385,380],[386,374],[387,373]],inward:1},
  right:{name:'Right',corners:[33,133],iris:468,lids:[[160,144],[159,145],[158,153]],inward:-1}
}
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi))
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)
const rest=()=>({x:0,y:0,blink:0,wide:0,squint:0})

function observe(marks,scores,side,aspect){
  const read=k=>scores['eye'+k+side.name]
  const eye={blink:read('Blink'),squint:read('Squint'),wide:read('Wide')}
  if(read('LookIn')!=null||read('LookOut')!=null)
    eye.lookX=side.inward*((read('LookIn')||0)-(read('LookOut')||0))
  if(read('LookUp')!=null||read('LookDown')!=null)
    eye.lookY=(read('LookUp')||0)-(read('LookDown')||0)
  const [a,b]=side.corners.map(i=>marks[i])
  if(!valid(a)||!valid(b))return eye
  const dx=b.x-a.x,dy=(b.y-a.y)/aspect,len2=dx*dx+dy*dy
  if(len2<.006**2)return eye
  // Project into the line of each eye in pixel space. Roll, translation,
  // scale and the webcam aspect disappear before the neutral measurement.
  const up=p=>((p.x-a.x)*dy-(p.y-a.y)*dx/aspect)/len2
  const iris=marks[side.iris]
  if(valid(iris)){
    const x=.5-((iris.x-a.x)*dx+(iris.y-a.y)*dy/aspect)/len2
    const y=up(iris)
    if(Math.abs(x)<.55&&Math.abs(y)<.5){
      eye.irisX=x
      eye.irisY=y
    }
  }
  let sum=0,count=0
  for(const [u,d] of side.lids){
    if(!valid(marks[u])||!valid(marks[d]))continue
    sum+=up(marks[u])-up(marks[d])
    count++
  }
  if(count)eye.gap=clamp(sum/count)
  return eye
}

// Welford per channel, since some camera pipelines omit iris landmarks.
// Never store a frame or a landmark in the session.
function calibrate(ref,eye){
  for(const k in eye){
    if(!Number.isFinite(eye[k]))continue
    const m=ref[k]??={n:0,mean:0,sum:0,sigma:0}
    const d=eye[k]-m.mean
    m.mean+=d/++m.n
    m.sum+=d*(eye[k]-m.mean)
    m.sigma=Math.sqrt(Math.max(0,m.sum/Math.max(1,m.n-1)))
  }
}

// Weak perspective in the head rig's YXZ order. H, V and Z are the three
// local axes projected onto the mirrored video. Our observations are in
// units of |H| along H and its perpendicular. Undo foreshortening, shear
// and projected iris depth together, including during simultaneous roll.
// .15 eye widths is a retargeting estimate, not a measured eye depth.
function projection(head){
  const angle=v=>Number.isFinite(v)?clamp(v,-1,1):0
  const yaw=angle(head?.yaw),pitch=angle(head?.pitch),roll=angle(head?.roll)
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const cr=Math.cos(roll),sr=Math.sin(roll)
  const hx=cy*cr-sy*sp*sr,hy=cp*sr,vx=-cy*sr-sy*sp*cr,vy=cp*cr,zx=sy*cp,zy=sp
  const length2=hx*hx+hy*hy,det=cy*cp
  return {scale:length2/det,shear:(hx*vx+hy*vy)/length2,
    dx:.15*(hx*zx+hy*zy)/length2,dy:.15*(hx*zy-hy*zx)/det,
    trust:Math.max(.25,det)}
}

function solve(eye,ref,gain,finesse,view){
  if(eye.irisX!=null){
    eye.irisY=eye.irisY*view.scale-view.dy
    eye.irisX-=view.dx+view.shear*eye.irisY
  }
  if(eye.gap!=null)eye.gap*=view.scale
  const base=k=>ref[k]?.mean??0
  // Continuous noise knee with more sensitivity around small movements.
  function response(k,range=1){
    if(eye[k]==null)return 0
    const u=(eye[k]-base(k))/range
    if(!u)return 0
    const noise=clamp((ref[k]?.sigma||0)/Math.abs(range),.002,.06)
    const knee=noise*(3.25-.8*finesse)
    return u*(1+.5*finesse*Math.exp(-Math.abs(u)/.085))/(1+(knee/u)**4)
  }
  const gap=base('gap')
  const closure=gap>.07&&eye.gap!=null?response('gap',-gap):0
  const score=response('blink',Math.max(.35,1-base('blink')))
  // The aperture alone also shrinks when looking down. Require a stronger
  // geometric closure when the detector doesn't confirm a blink.
  const close=clamp(Math.max(score/.76,(closure-.13)/.72))
  const blink=clamp(gain*close)
  const wide=clamp(gain*Math.max(response('wide'),-.8*closure))*(1-blink)
  const squint=clamp(gain*response('squint'))
  function axis(key,range,weight){
    const iris='iris'+key,look='look'+key
    const hasIris=eye[iris]!=null&&ref[iris]!=null
    if(!hasIris&&eye[look]==null)return null
    const geometric=response(iris,range)
    const semantic=response(look,.72)
    const w=!hasIris?0:eye[look]==null?1:weight*view.trust
    return clamp(gain*(w*geometric+(1-w)*semantic),-1,1)
  }
  // Response scales are artistic. Nova applies ±28° horizontal, ±20°
  // vertical. Lid occlusion makes iris height less reliable than width.
  return {x:axis('X',.18,.68),y:axis('Y',.13,.45),
    blink,wide,squint,confidence:clamp(1-close/.54)**2}
}

// A closed eye borrows the visible eye's trajectory. With both eyes closed,
// freeze the last fixated point. Allow a small differential for vergence.
function coordinate(left,right,axis,limit){
  const a=left[axis]==null?0:left.confidence,b=right[axis]==null?0:right.confidence
  if(a+b<.05){
    left[axis]=right[axis]=null
    return
  }
  const mean=(a*left[axis]+b*right[axis])/(a+b)
  // V9 : un écart net entre les deux yeux est un vrai louchage. Le bruit de mesure, lui, reste filtré.
  const gap=left[axis]-right[axis],real=limit>.1?gap*gap/(gap*gap+.03):.4
  const delta=limit*Math.tanh(gap*real/limit)*Math.min(a,b)
  left[axis]=clamp(mean+delta/2,-1,1)
  right[axis]=clamp(mean-delta/2,-1,1)
}

export function createEyeTracking(){
  let refs,state,lastTime,lastFace,previous
  function reset(){
    refs={left:{},right:{}}
    state={left:rest(),right:rest()}
    lastTime=lastFace=null
    previous=0
  }
  reset()
  function sample(result,timeMs,{progress=1,gain=1,finesse=1,smoothing=55,aspect=1,head}={}){
    const time=Number.isFinite(timeMs)?Math.max(lastTime??timeMs,timeMs):lastTime??0
    const dt=time-(lastTime??time),lost=time-(lastFace??time)
    if(progress<previous||(progress<1&&lost>260))reset()
    previous=progress
    lastTime=time
    const marks=result?.faceLandmarks?.[0]
    if(marks?.length){
      const scores={}
      for(const {categoryName,score} of result.faceBlendshapes?.[0]?.categories??[]){
        if(categoryName?.startsWith('eye')&&Number.isFinite(score))scores[categoryName]=clamp(score)
      }
      const target={},view=projection(head)
      aspect=Number.isFinite(aspect)&&aspect>0?aspect:1
      gain=Number.isFinite(gain)?clamp(gain,0,3):1
      finesse=Number.isFinite(finesse)?clamp(finesse,0,2):1
      for(const side in sides){
        const eye=observe(marks,scores,sides[side],aspect)
        if(progress<1||lastFace==null)calibrate(refs[side],eye)
        else target[side]=solve(eye,refs[side],gain,finesse,view)
      }
      if(progress>=1&&lastFace!=null){
        coordinate(target.left,target.right,'x',.9)
        coordinate(target.left,target.right,'y',.045)
        const tau=Number.isFinite(smoothing)?clamp(smoothing,0,400):55
        for(const side in state){
          for(const k in state[side]){
            const next=gain===0?0:target[side][k]
            if(next==null)continue
            const delta=next-state[side][k]
            // Preserve a full blink even when the eyelids touch for
            // just one camera sample. Release follows the measured lid.
            const lag=k==='blink'?Math.min(26,tau*.45):tau
            const instant=!lag||(k==='blink'&&next>=.98)
            const decay=instant?0:Math.exp(-dt/lag)
            const value=state[side][k]+delta*(1-decay/(1+3*Math.abs(delta)*(1-decay)))
            state[side][k]=Math.abs(value)<1e-9?0:value
          }
        }
      }
      lastFace=time
    }else if(lost>120){
      const retain=lost>=650?0:Math.exp(-Math.min(dt,lost-120)/110)
      for(const side in state)for(const k in state[side])state[side][k]=retain?state[side][k]*retain:0
    }
    return {left:{...state.left},right:{...state.right}}
  }
  return {reset,sample,get unstable(){
    return previous>=1&&Object.values(refs).some(r=>r.blink?.mean>.4||r.blink?.sigma>.12||
      r.gap?.mean<.07||r.gap?.sigma>.04||r.irisX?.sigma>.025||r.irisY?.sigma>.024)
  }}
}
