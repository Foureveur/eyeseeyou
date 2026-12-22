// MediaPipe face geometry maps a canonical head into camera space.
// Radians, YXZ order: set(-pitch, yaw, roll, 'YXZ') in the rendering rig.
// +X right, +Y up, +Z towards the viewer. L/R follow the mirrored preview.
const rest={
  yaw:0,pitch:0,roll:0,tx:0,ty:0,tz:0,
  browInnerL:0,browInnerR:0,browOuterL:0,browOuterR:0,browDownL:0,browDownR:0,
  sneerL:0,sneerR:0,noseLift:0,puff:0
}
const travel={yaw:1,pitch:.76,roll:.85,tx:28,ty:23,tz:40}
const sides=[['L','Left',362,285,336],['R','Right',133,55,107]]
const cheeks=[[132,361],[58,288],[147,376],[213,433],[192,416],[187,411]]
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
function unit(v){
  const n=Math.hypot(...v)
  return n>1e-6&&Number.isFinite(n)?v.map(x=>x/n):null
}
function basis(x,y){
  const right=unit(x),front=right&&unit(cross(right,y))
  return front&&[right,cross(front,right),front]
}
function axes(m){
  // Column-major. Remove uniform scale and re-orthogonalize the mean
  // calibration matrix before using its transpose as its inverse.
  if(m?.length!==16||!m.every(Number.isFinite))return null
  return basis([m[0],m[1],m[2]],[m[4],m[5],m[6]])
}
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)
function read(result,aspect,useMatrix){
  const marks=result?.faceLandmarks?.[0]
  if(!marks)return null
  const point=(a,b)=>[a.x-b.x,(b.y-a.y)/aspect,(b.z??0)-(a.z??0)]
  const a=marks[33],b=marks[263]
  if(!valid(a)||!valid(b))return null
  const across=point(b,a),span=Math.hypot(...across)
  if(!Number.isFinite(span)||span<.025)return null
  const m=result.facialTransformationMatrixes?.[0]?.data
  let rot=useMatrix===false?null:axes(m)
  const matrix=!!rot
  let tx,ty,tz
  if(matrix){
    tx=-m[12];ty=m[13];tz=m[14]
  }else{
    // Older runtimes can supply only landmarks. Do not mix the two
    // translation origins if one matrix drops out during a live session.
    if(useMatrix||!valid(marks[10])||!valid(marks[152]))return null
    rot=basis(across,point(marks[10],marks[152]))
    if(!rot)return null
    tx=(1-a.x-b.x)*4.5/span
    ty=(1-a.y-b.y)*4.5/span/aspect
    tz=-7/span
  }
  const scores={tx,ty,tz}
  for(const {categoryName:k,score} of result.faceBlendshapes?.[0]?.categories??[]){
    if(/^(brow|eyeBlink|eyeLookDown|noseSneer|cheekPuff|mouthSmile)/.test(k)&&Number.isFinite(score))scores[k]=clamp(score)
  }
  // The blendshape can stay near zero even with visibly inflated cheeks.
  // Measure both the contour and the moving surface in 3D, relative to a
  // stable upper-face scale. Never infer pressure through an open mouth.
  const width=(i,j)=>valid(marks[i])&&valid(marks[j])?Math.hypot(...point(marks[i],marks[j])):NaN
  const temple=width(234,454)
  const scale=Number.isFinite(temple)&&temple>.025 ? .4*span+.42*temple : span
  const breadth=cheeks.reduce((sum,[i,j])=>sum+width(i,j),0)/cheeks.length
  const gap=width(13,14)/span
  if(Number.isFinite(breadth)&&Number.isFinite(gap)){
    scores.breadth=breadth/scale
    scores.gap=gap
    const lips=width(61,291)/span
    if(Number.isFinite(lips))scores.lips=lips
  }
  // Measure the tip and each ala separately along the local vertical.
  // Reference the upper bridge and medial canthi. Neither the moving
  // columella nor the upper lip should drag this reference with them.
  if([6,133,362].every(i=>valid(marks[i]))){
    const height=i=>dot(rot[1],point(marks[i],marks[6]))/span
    const reference=.23*(height(133)+height(362))
    const sample=(key,i,j,k)=>{
      if(![i,j,k].every(n=>valid(marks[n])))return
      const h=.5*height(i)+.25*(height(j)+height(k))-reference
      if(Number.isFinite(h))scores[key]=h
    }
    sample('tip',1,4,19)
    sample('alaL',327,278,455)
    sample('alaR',98,48,235)
  }
  // Follow the midpoint of each medial brow's upper and lower boundaries.
  // Local up measures descent relative to the canthus. Local X measures
  // convergence towards the midpoint of the two medial canthi.
  for(const [side,,eye,i,j] of sides){
    if(![marks[eye],marks[i],marks[j]].every(valid))continue
    const u=point(marks[i],marks[eye]),v=point(marks[j],marks[eye])
    const h=(dot(rot[1],u)+dot(rot[1],v))/2/span
    if(Number.isFinite(h))scores['inner'+side]=h
    const other=marks[side==='L'?133:362]
    if(valid(other)){
      const x=(dot(rot[0],u)+dot(rot[0],point(marks[j],other)))/2/span
      if(Number.isFinite(x))scores['inward'+side]=side==='L'?-x:x
    }
  }
  return {rot,matrix,scores}
}
function solve(current,neutral,mean,noise,gain,finesse){
  // D = R(t) R(rest)^T. Conjugate D by a horizontal reflection to get
  // selfie coordinates. In particular PITCH does not change handedness.
  const at=(i,j)=>current.rot.reduce((sum,col,k)=>sum+col[i]*neutral[k][j],0)
  const d=current.scores
  const delta=k=>(d[k]??mean[k]??0)-(mean[k]??0)
  // Translation is deliberately attenuated around the neck. These
  // distances drive a portrait and are not calibrated world measurements.
  const p={
    yaw:Math.atan2(-at(0,2),at(2,2)),
    pitch:Math.asin(clamp(at(1,2),-1,1)),
    roll:Math.atan2(-at(1,0),at(1,1)),
    tx:delta('tx')*3,ty:delta('ty')*3,tz:delta('tz')*2
  }
  for(const k in travel)p[k]=clamp(gain*p[k],-travel[k],travel[k])
  const signal=k=>{
    const span=Math.max(.4,1-(mean[k]||0)),u=clamp(delta(k)/span)
    const knee=clamp((noise[k]||0)/span,.002,.055)*(3.1-.78*finesse)
    const confidence=u*u/(u*u+knee*knee)
    const boost=1+.55*finesse*Math.exp(-u/.09)*(1-u)
    return clamp(gain*u*boost*(confidence+(1-confidence)*u))
  }
  const shared=signal('browInnerUp')
  const paired=['innerL','innerR'].every(k=>k in mean&&k in d)
  const asymmetry=paired?clamp((delta('innerL')-delta('innerR'))/.07,-1,1):0
  const turn=Math.abs(current.rot[2][0]-neutral[2][0])
  const tilt=Math.abs(current.rot[2][1]-neutral[2][1])
  const roll=Math.abs(at(1,0))
  // Bound the uncertainty left by a restless calibration. Distances are
  // fractions of the outer canthus span. Ranges are artistic controls.
  const motion=(key,sign,drift,range)=>{
    if(!(key in mean&&key in d))return 0
    const raw=sign*delta(key)
    if(raw<=drift)return 0
    const distance=raw-drift*drift/raw
    const knee=clamp(noise[key]*(2.8-.7*finesse),.003,.006)
    return clamp(distance/range)*distance**2/(distance**2+knee**2)
  }
  const opening=clamp(delta('gap')/.12)
  const smiling=clamp(Math.max(delta('mouthSmileLeft'),delta('mouthSmileRight'),delta('lips')*6))
  for(const [side,name] of sides){
    const bias=side==='L'?asymmetry:-asymmetry
    const outer=signal('browOuterUp'+name)
    const drop=motion('inner'+side,-1,.014*turn+.023*tilt,.034)
    const pinch=motion('inward'+side,1,.04*turn+.043*tilt+.011*roll,.026)
    // Lid closure and looking down can both move inferred brow landmarks
    // without an actual frown. Retain the independent detector when strong.
    const closed=clamp(((d['eyeBlink'+name]||0)-.10)/.32)
    const lowered=clamp((delta('eyeLookDown'+name)-.12)/.26)
    const visibility=1-Math.max(closed,lowered)
    const shape=clamp(gain*(.94*drop+.72*pinch*(1-shared)))
    const detected=signal('browDown'+name)
    const down=Math.max(shape*visibility,detected*Math.max(visibility,clamp((detected-.12)/.3)))
    const raised=motion('inner'+side,1,.002+.022*turn+.032*tilt,.050)
    // Inner elevation and convergence can coexist. Preserve their
    // overlap when the tail of the same brow stays low.
    p['browInner'+side]=clamp(Math.max(1.04*raised*gain,shared*(1+.72*bias)+.25*outer*Math.max(0,bias))*(1-.21*down))
    p['browOuter'+side]=outer
    p['browDown'+side]=down
    const wing=motion('ala'+side,1,.002+Math.hypot(.031*turn,.042*tilt,.005*roll),.034)
    const evidence=signal('noseSneer'+name)
    // The image fit shortens the nose on wide vowels and smiles. Keep
    // real alar movement on a smile but attenuate that correlated bias.
    const smile=Math.max(.6*smiling,clamp(delta('mouthSmile'+name)))
    p['sneer'+side]=Math.max(evidence,clamp(gain*wing*(1-.81*opening)*(1-.7*smile)))
  }
  const lift=motion('tip',1,.002+Math.hypot(.026*turn,.068*tilt,.005*roll),.028)
  const common=Math.min(p.sneerL,p.sneerR),peak=Math.max(p.sneerL,p.sneerR)
  p.noseLift=clamp(Math.max(gain*lift*(1-.84*opening)*(1-.70*smiling),.48*common+.22*peak))
  let inflation=0
  if(mean.breadth>0&&d.breadth>0){
    // Weak perspective makes the lower face widen when looking up. Budget
    // for this residual using the unamplified pose, plus measured jitter.
    const drift=.06*turn+.20*tilt
    const knee=Math.max(.005,noise.breadth/mean.breadth*(3.25-.8*finesse))
    const expansion=clamp((delta('breadth')/mean.breadth-drift-knee)/.036)
    const seal=clamp(1-(d.gap-.015)/.035)
    // The projected width grows much more slowly than the volume. Restore
    // intermediate puffs after rejecting jitter, with a finite initial slope
    // of 5.48. Preserve both endpoints and the lip/cheek exclusion masks.
    const pressure=expansion-.28*Math.expm1(-16*expansion)*(1-expansion)**2
    inflation=clamp(gain*pressure)*seal*clamp(1-2.5*smiling)
  }
  p.puff=Math.max(signal('cheekPuff'),inflation)
  return p
}

export function createFaceTracking(){
  let lastTime,lastFace,mode,mean,variance,n,basisMean,neutral,filtered,previous
  function reset(){
    lastTime=lastFace=mode=neutral=null
    n=previous=0
    mean={};variance={}
    basisMean=[[0,0,0],[0,0,0]]
    filtered={...rest}
  }
  reset()
  function sample(result,timeMs,{progress=1,aspect=1,gain=1,finesse=1,smoothing=55}={}){
    // Calibration progress belongs to the shared mouth tracker. A fresh
    // calibration must also forget the previous head and brow baseline.
    if(progress<previous)reset()
    previous=progress
    const t=Number.isFinite(timeMs)?Math.max(lastTime??timeMs,timeMs):lastTime??0
    const dt=t-(lastTime??t),lost=t-(lastFace??t)
    lastTime=t
    const frame=read(result,Number.isFinite(aspect)&&aspect>0?aspect:1,mode)
    if(!frame){
      if(lost>120){
        const keep=lost>=650?0:Math.exp(-Math.min(dt,lost-120)/110)
        for(const k in filtered)filtered[k]=keep?filtered[k]*keep:0
      }
      return {...filtered}
    }
    lastFace=t
    if(progress<1||!n){
      mode=frame.matrix
      n++
      for(const [i,col] of basisMean.entries()){
        for(let j=0;j<3;j++)col[j]+=(frame.rot[i][j]-col[j])/n
      }
      for(const [k,value] of Object.entries(frame.scores)){
        const d=value-(mean[k]??0)
        mean[k]=(mean[k]??0)+d/n
        variance[k]=(variance[k]??0)+d*(value-mean[k])
      }
      return {...rest}
    }
    if(!neutral){
      neutral=basis(...basisMean)??frame.rot
      for(const k in variance)variance[k]=Math.sqrt(Math.max(0,variance[k]/Math.max(1,n-1)))
    }
    const target=solve(frame,neutral,mean,variance,Number.isFinite(gain)?clamp(gain,0,3):1,
      Number.isFinite(finesse)?clamp(finesse,0,2):1)
    const tau=Number.isFinite(smoothing)?clamp(smoothing,0,400):55
    // Rate adapts separately to each signal. A raised brow cannot
    // transiently remove the filtering of an otherwise steady head.
    for(const k in filtered){
      const error=target[k]-filtered[k]
      const decay=tau?Math.exp(-dt/(tau*(k[0]==='t'?1.5:1))):0
      const follow=1-decay/(1+3*Math.abs(error)/(travel[k]||1)*(1-decay))
      const value=filtered[k]+follow*error
      filtered[k]=Math.abs(value)<1e-9?0:value
    }
    return {...filtered}
  }
  return {reset,sample}
}
