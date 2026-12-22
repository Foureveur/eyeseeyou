// Timings are art direction, expressed as fractions of a single gesture.
// Each envelope has zero velocity and acceleration at both ends. Sampling
// the same instant forward or backward must give the same pose.
export const microSmile={smile:.18,cheek:.02,part:0,mouthOpen:0}
export const frankSmile={smile:.86,cheek:.1,part:.2,mouthOpen:.53}
export const broadSmile={smile:1,cheek:.2,part:.48,mouthOpen:.85}
export const brightSmile={...broadSmile,smileClose:1}
export const smileDuration=2200 // milliseconds at 1×

export const heldSmile={smileStyle:'held',restraint:.82,smile:.78,cheek:.10,part:.18,mouthOpen:.40,smileDelay:85,smileRelease:-45}
const duration=c=>c.smileStyle==='held'?3450:smileDuration
function ease(t){
  if(t<=0)return 0
  if(t>=1)return 1
  return t*t*t*(10+t*(-15+6*t))
}
function envelope(t,start,peak,release,end){
  if(t<=start||t>=end)return 0
  if(t<peak)return ease((t-start)/(peak-start))
  if(t>release)return ease((end-t)/(end-release))
  return 1
}

// A corner starts to rise before the subject presses the lips. The
// opposing action briefly arrests the smile. The cheek keeps gathering,
// then the lower lip uncurls a little after the upper one.
function heldTrack(target,t){
  const goal=target.smile>0?target:frankSmile
  const strength=Math.min(1,Math.max(0,goal.smile/.75))*(target.restraint??.82)
  const arrest=envelope(t,.135,.30,.34,.485)*strength
  const start=.34*envelope(t,0,.205,.41,.61)
  const bloom=envelope(t,.36,.61,.695,.955)
  const pull=start*(1-.46*arrest)+bloom
  const pad=.32*envelope(t,.025,.225,.41,.65)+envelope(t,.40,.64,.71,1)
  const release=envelope(t,.43,.615,.68,.91)
  const patch={
    smile:goal.smile*pull,cheek:(goal.cheek??0)*pad,
    part:(goal.part??0)*release,mouthOpen:(goal.mouthOpen??0)*envelope(t,.45,.62,.675,.895),
    jawOpen:(target.jawOpen??0)*envelope(t,.47,.63,.675,.90),
    lipSeal:.84*arrest+(target.lipSeal??0)*bloom,
    rollUpper:.48*strength*envelope(t,.135,.29,.315,.47)+(target.rollUpper??0)*bloom,
    rollLower:.67*strength*envelope(t,.166,.31,.34,.51)+(target.rollLower??0)*bloom
  }
  if(target.smileEyes!=null)patch.smileEyes=target.smileEyes*envelope(t,.04,.235,.77,.99)
  if(target.smilePad!=null)patch.smilePad=target.smilePad*(.68+.32*pad)
  return patch
}

// Patch the expression only. Preserve face design, gaze, blink and the
// physical linkage settings. A neutral portrait previews the frank preset.
function singleSmile(target,phase){
  const t=Number.isFinite(phase)?phase:0
  if(target.smileStyle==='held')return heldTrack(target,t)
  const goal=target.smile>0?target:frankSmile
  const pull=envelope(t,0,.38,.54,.93)
  const gather=envelope(t,.045,.42,.57,1)
  const patch={
    smile:goal.smile*pull,
    cheek:(goal.cheek??0)*gather,
    part:(goal.part??0)*envelope(t,.065,.40,.52,.89),
    mouthOpen:(goal.mouthOpen??0)*envelope(t,.09,.43,.51,.86)
  }
  if(target.jawOpen!=null)patch.jawOpen=target.jawOpen*envelope(t,.11,.45,.50,.9)
  // Eyes join the pull slightly later. Skin compression catches up as the
  // cheek rises. Both gains multiply the smile in the rig and keep zero off.
  if(target.smileEyes!=null)patch.smileEyes=target.smileEyes*envelope(t,.025,.31,.74,.98)
  if(target.smilePad!=null)patch.smilePad=target.smilePad*(.68+.32*gather)
  return patch
}

// Causal finite response sampled in gesture time, independent of RAF and
// scrubbing direction. Deeper muscle leads skin, superficial fat trails it.
// The response windows taper off as the pose settles and before the loop.
function tissueTrack(target,t){
  const now=singleSmile(target,t)
  const viscosity=target.skinViscosity
  if(!viscosity)return now
  const settle=(target.smileStyle==='held'?1:1-ease((t-.35)/.1)+ease((t-.54)/.08))*(1-ease((t-.89)/.11))
  const dt=viscosity*settle*51/duration(target)
  const a=singleSmile(target,t-dt),b=singleSmile(target,t-2*dt),c=singleSmile(target,t-3*dt)
  const lag=(key,k,l,m)=>now[key]+k*(a[key]-now[key])+l*(b[key]-now[key])+m*(c[key]-now[key])
  now.skinPull=lag('smile',.36,.15,.05)
  now.fatPull=lag('smile',.42,.26,.15)
  now.fatCheek=lag('cheek',.42,.26,.15)
  return now
}

// A delayed side gets an entire gesture, not a rescaled or truncated tail.
// The optional release offset adds a hold after the peak to one side. The
// common jaw samples the average, while cheeks keep their own local clock.
export function smileSpan(c){
  const start=c.smileDelay||0,hold=c.smileRelease||0
  return duration(c)+Math.max(Math.max(0,start)+Math.max(0,hold),
    Math.max(0,-start)+Math.max(0,-hold))
}
export function sampleSmile(target,phase){
  const result=poseAt(target,phase)
  // Serializable cue for the independent, fixed-step subcutaneous solver.
  // Never store its state or its cache in the character.
  if(target.fatViscosity>0&&Number.isFinite(phase)&&phase>0&&phase<1){
    const goal=target.smile>0?target:frankSmile
    result.fatClock={phase,smile:goal.smile,cheek:goal.cheek??0}
  }
  return result
}
function poseAt(target,phase){
  if(!target.smileDelay&&!target.smileRelease)return tissueTrack(target,phase)
  const t=(Number.isFinite(phase)?phase:0)*smileSpan(target)
  const at=sign=>{
    const start=Math.max(0,sign*(target.smileDelay||0))
    const hold=Math.max(0,sign*(target.smileRelease||0))
    const dt=t-start
    const length=duration(target)
    const clock=dt-Math.min(hold,Math.max(0,dt-(target.smileStyle==='held'?.65:.48)*length))
    return tissueTrack(target,clock/length)
  }
  const left=at(-1),right=at(1)
  const patch={smileTracks:{left,right}}
  for(const k of Object.keys(left))patch[k]=(left[k]+right[k])*.5
  return patch
}
