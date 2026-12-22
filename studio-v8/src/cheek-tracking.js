// Paired vertices on the MediaPipe face mesh, medial to lateral. Triangle
// indices address rows below. Only aggregate lengths and areas survive a
// frame. Neither the fitted surface nor the video is kept for calibration.
const nodes=[
  [36,266],[50,280],[57,287],[58,288],[93,323],[123,352],[132,361],[135,364],
  [137,366],[138,367],[147,376],[172,397],[177,401],[186,410],[187,411],
  [192,416],[202,422],[205,425],[206,426],[207,427],[212,432],[213,433],
  [214,434],[215,435],[216,436]
]
const faces=[
  [16,20,22],[7,22,15],[17,1,14],[24,18,17],[2,20,16],[20,24,19],[5,10,14],
  [23,3,11],[8,4,6],[20,2,13],[22,19,14],[5,8,12],[21,23,9],[10,12,23],
  [14,10,21],[12,6,3],[9,7,15],[19,17,14],[17,18,0],[19,24,17],[22,20,19],
  [1,5,14],[9,23,11],[12,8,6],[24,20,13],[15,22,14],[10,5,12],[15,21,9],
  [21,10,23],[15,14,21],[23,12,3]
]
export const cheekTriangles=faces.flatMap(f=>[0,1].map(side=>f.map(k=>nodes[k][side])))
const clamp=x=>Math.max(0,Math.min(1,x))

// The fitted temple moves with its cheek. Its long baseline is useful
// for direction but its midpoint would recenter the bulge and make the
// opposite cheek appear to expand too. Keep the origin between the eyes.
// Project in 3D so a rigid head turn alone cannot change either width.
const patches=[[6,3],[10,21],[15,14]]
function widths(p,aspect,size,span,temple){
  const a=p[33],b=p[263],u=p[234],v=p[454]
  const axis=k=>(.75*(v[k]-u[k])/temple+.25*(b[k]-a[k])/span)/size
  const dx=axis('x'),dy=axis('y')/(aspect*aspect),dz=axis('z')
  const x=.5*(a.x+b.x),y=.5*(a.y+b.y),z=.5*(a.z+b.z)
  const lateral=q=>(q.x-x)*dx+(q.y-y)*dy+(q.z-z)*dz
  const f={}
  // The unflipped input has a positive camera x on the mirror's left.
  for(let i=0;i<patches.length;i++){
    const [a,b]=patches[i]
    const [ra,la]=nodes[a],[rb,lb]=nodes[b]
    f['L'+i]=.5*(lateral(p[la])+lateral(p[lb]))
    f['R'+i]=-.5*(lateral(p[ra])+lateral(p[rb]))
  }
  return f
}
// Median of the rim, middle and medial changes. One bad vertex must
// not look like a cheek suddenly filling with air on the wrong side.
function expansionOn(side,f,mean){
  const a=f[side+0]-mean[side+0],b=f[side+1]-mean[side+1],c=f[side+2]-mean[side+2]
  const peak=Math.max(a,b,c),width=a+b+c-peak-Math.min(a,b,c)
  return {width,outlier:peak>.04&&width<peak*.25}
}
function features(p,aspect){
  if(!p||!p[454]||!p[234])return
  const dist=(i,j)=>{
    const a=p[i],b=p[j]
    return a&&b?Math.hypot(a.x-b.x,(a.y-b.y)/aspect,a.z-b.z):NaN
  }
  const span=dist(33,263),temple=dist(234,454),size=.4*span+.42*temple
  if(!(span>.02&&temple>.02&&size>.02))return
  const d=nodes.map(([i,j])=>dist(i,j))
  if(!d.every(Number.isFinite))return
  let area=0
  for(const [i,j,k] of cheekTriangles){
    const a=p[i],b=p[j],c=p[k]
    const x=b.x-a.x,y=(b.y-a.y)/aspect,z=b.z-a.z
    const u=c.x-a.x,v=(c.y-a.y)/aspect,w=c.z-a.z
    area+=.5*Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)
  }
  const high=d[4]+d[8]+d[5],low=d[7]+d[11]+d[16]+d[20]
  const f={
    ...widths(p,aspect,size,span,temple),
    surface:Math.sqrt(area)/size,side:(d[6]+d[3]+d[12]+d[23])/high,
    base:(d[3]+d[23]+d[15]+d[9])/low,
    width:(d[6]+d[3]+d[10]+d[21]+d[15]+d[14])/size,
    gap:dist(13,14)/span,lips:dist(61,291)/span
  }
  if(Object.values(f).every(Number.isFinite))return f
}

// A conservative onset and a looser sustain avoid loss of pressure
// from one uncertain view. Release when the surface actually contracts,
// lips open or the face disappears. All time constants are in ms.
export function createCheekTracking(){
  let mean,n,previous,level,last,quiet,onset,invalid,grace,smiling
  let variance,balance,pressure
  function release(){
    level=quiet=onset=grace=balance=pressure=0
  }
  function reset(){
    mean={};variance={}
    n=previous=invalid=smiling=0
    release()
    last=null
  }
  reset()
  function measure(result,time,{aspect=1,progress=1,sustain=1},head,pose){
    if(progress<previous)reset()
    previous=progress
    const now=Number.isFinite(time)?Math.max(last??time,time):last??0
    const dt=Math.min(250,now-(last??now))
    last=now
    const f=features(result?.faceLandmarks?.[0],Number.isFinite(aspect)&&aspect>0?aspect:1)
    const raw=clamp(head.puff||0)
    if(!f){
      if(pose.mouthOpen>.36){
        release()
        return 0
      }
      invalid+=dt
      // Retain the identity of the inflated side through a brief occlusion.
      if(invalid>=120||!sustain)release()
      if(!n)return raw
      if(!result&&invalid>=120)return 0
      return Math.max(raw,pressure)
    }
    invalid=0
    if(progress<1){
      n++
      for(const k in f){
        const d=f[k]-(mean[k]||0)
        mean[k]=(mean[k]||0)+d/n
        if(k[0]==='L'||k[0]==='R')variance[k]=(variance[k]||0)+d*(f[k]-mean[k])
      }
      return raw
    }
    if(!n)return raw
    if(!sustain)release()
    const change=k=>f[k]/mean[k]-1
    const yaw=Math.abs(head.yaw||0),tilt=Math.abs(head.pitch||0)
    const side=change('side')-.018*yaw-.085*tilt
    const lower=change('base')-.057*yaw-.045*tilt
    const width=change('width')-.045*yaw-.16*tilt
    const area=change('surface')
    const stretch=f.lips-mean.lips
    const open=f.gap>.043||pose.mouthOpen>.36
    const smile=pose.smile>.26||stretch>.057||(stretch>.018&&area<-.003)
    // One spurious smile estimate during a turn must not vent both
    // cheeks. A real opening, however, releases pressure immediately.
    smiling=smile?smiling+dt:0
    const resting=open||(smile&&(level<.12||smiling>78))
    if(resting){
      release()
      return open?0:Math.min(raw,.04)
    }

    // Subtract each side's own neutral width. Resting asymmetry must not
    // transfer to the volume of air. Distance thresholds use head-width
    // units, and include a weak-perspective budget for large head turns.
    const L=expansionOn('L',f,mean),R=expansionOn('R',f,mean)
    if(L.outlier||R.outlier){
      quiet+=dt
      onset=0
      if(quiet>grace)release()
      return level
    }
    const left=L.width,right=R.width
    const noise=Math.sqrt(Math.max(...Object.values(variance))/Math.max(1,n-1))
    const drift=.065*yaw+.155*tilt
    const knee=Math.max(.004,2.7*noise)+drift
    const peak=Math.max(left,right),spread=Math.abs(left-right)
    // Reject lateral jaw translations, which expand one side and pull
    // the other in. A cheek can inflate even with a zero blendshape.
    const expansion=Math.min(peak,left+right+.002)
    const local=area>-.009?clamp((expansion-knee)/.018):0
    // Once confirmed, even a small, persistent expansion can maintain a
    // sealed cheek. Require more than the neutral scatter for that cue.
    const floor=Math.max(.003,2.4*noise)+.7*drift
    const holding=level>.12&&area>-.009&&expansion>floor
    const supported=(lower>.0035&&side>.002)||(width>.008&&(area>-.009||lower>.004))||
      raw>.23||local>.14||holding
    const coherent=area>-.009&&(lower>.002||side>.0035)
    const signal=Math.max(local,coherent||raw>.34||!sustain?raw:raw*.35)

    // Preserve the last confirmed side if the mouth remains sealed but
    // the camera loses the cheek contour. A symmetric expansion restores
    // equal pressure, and passing air between cheeks reverses the sign.
    if(expansion>knee+(pressure>.3 ? .0025 : 0)&&area>-.009){
      const diff=Math.max(.0045,3*noise)+.08*yaw+.08*tilt
      const ratio=clamp((spread-diff)/Math.max(.003,peak*.74-diff))
      const target=Math.sign(left-right)*ratio
      const follow=!pressure||!sustain?1:1-Math.exp(-dt/38)
      // A falling peak also reduces the difference. Only refill the
      // weaker cheek when its own width has cleared the noise floor.
      if(target*balance<0||Math.abs(target)>=Math.abs(balance)||Math.min(left,right)>floor)
        balance+=(target-balance)*follow
    }
    if(!sustain)return signal
    if(level<.12){
      // A transient mouth-width change on release, or reprojection on a
      // nod, is not yet a puff. Compress the uncertain onset range.
      const slight=area>.0015&&expansion>knee&&signal>.11
      onset=signal>.20||slight?onset+dt:0
      if(signal>.34||onset>=(signal>.25?75:170))level=signal
      else return signal*(.16+.84*clamp((signal-.23)/.12))
    }
    const offAxis=clamp(5*yaw+6*tilt)
    const evidence=supported||raw>.09
    quiet=evidence?0:quiet+dt
    // As the face comes back to centre, width measurements take a
    // few frames to recover. Do not cut their recovery period short.
    // A confirmed puff can lose all width cues for ~600 ms during a
    // sealed turn. Extend only the off-axis window. An open mouth or
    // a dropped track still bypasses this timer above.
    grace=Math.max(grace-dt,sustain*(100+640*offAxis))
    if(quiet>grace){
      release()
    }else if(signal>=level){
      level+= (signal-level)*(1-Math.exp(-dt/45))
    }else if(evidence&&!supported){
      // A sealed mouth and stable surface can support pressure for an
      // arbitrary duration. A smaller but persistent signal eases it down.
      const weak=signal<level*.38&&offAxis<.35
      const tau=(weak?450:2600+4800*offAxis)*sustain
      level+=(signal-level)*(1-Math.exp(-dt/tau))
    }
    return Math.max(signal,level)
  }
  // Keep the historical scalar result for consumers of update().
  // The peak is shared, so the scalar always equals the stronger side.
  function update(...args){
    pressure=measure(...args)
    if(!pressure)balance=0
    return pressure
  }
  return {reset,update,
    get puffL(){return pressure*clamp(1+balance)},
    get puffR(){return pressure*clamp(1-balance)}}
}
