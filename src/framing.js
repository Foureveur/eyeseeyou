// The V5.15 viewport measures 109 x 44 units at its widest aspect.
// Keep its 56-unit interocular spacing. Only the camera and matte change.
export const frames={
  eye:'Œil unique', pair:'Regard', close:'Plan rapproché', head:'Tête', neck:'Avec cou'
}
// Snapshot of the public controls at 82d404f, checked against config.js.
// The live switch passes the actual V5 config instead of this fallback.
export const reference515=Object.freeze({
  x:0,y:0,near:0,blink:0,pupil:0.385,limbus:0.52,
  melanin:0,saturation:0.74,veins:0.77,sclera:1,scleraTone:0,relief:1,
  glints:1,tearSpec:1,pores:1,morph:1,pupilX:1,pupilY:1,
  pupilAngle:0,pupilRound:0,pupilSoft:0,pupilNoise:0,pupilOffsetX:0,pupilOffsetY:0,
  pupilShape:"human",pupilOther:"linked",personality:"neutral",curiosity:0.5,tension:0.5,fatigue:0.15,
  blinkRate:1,blinkSpeed:1,saccadeSpeed:1,microGain:1,tremorGain:1,partials:0.22,
  skew:1,vergence:1,contraction:0.285,dilation:1.22,speed:1,skinViscosity:0.52,
  skinTension:0.72,foreheadSlope:0,distance:56,iris:0,irisDepth:3.37,angle:-32,
  windowW:1,skinRough:0.58,skinGain:1,length:1,motion:1,browHair:0.78,
  radius:5.54,globeRadius:12,corneaRadius:7.8,apex:1.11,ior:1.376,elevation:26,
  opening:1,width:28.3,upperArc:8.91,lowerArc:2.24,tilt:0.65,nasal:0.59,
  temporal:0.93,seam:2.85,peak:1.16,cornerY:-0.58,notch:0.14,curl:1,
  upperCount:154,lowerCount:83,tearWidth:1,filmGain:1,ev:0,pupilGain:1,
  environment:"window",windowH:1,skinSpec:1,skinScatter:1,skinFlush:1
})
export const identicalKeys='x y near blink pupil limbus melanin saturation veins sclera scleraTone relief glints tearSpec pores morph pupilX pupilY pupilAngle pupilRound pupilSoft pupilNoise pupilOffsetX pupilOffsetY pupilShape pupilOther personality curiosity tension fatigue blinkRate blinkSpeed saccadeSpeed microGain tremorGain partials skew vergence contraction dilation speed skinViscosity skinTension foreheadSlope'.split(' ')
export const renamedKeys={"spacing":"distance","irisTint":"iris","chamber":"irisDepth","azimuth":"angle","windowScale":"windowW","roughness":"skinRough","grain":"skinGain","lashLength":"length","amplitude":"motion","browDensity":"browHair"}
// This maps only controls available in both engines. In particular,
// zero added lid opening in V6 is NOT the V5 outline.
export function matchEye(v=reference515,radius=14.75+1.12*.89){
  const copy={}
  for(const key of identicalKeys)copy[key]=v[key]
  for(const [to,from] of Object.entries(renamedKeys))copy[to]=v[from]
  return {...copy,iris:v.radius/radius,limbusWidth:.125,limbusSoftness:.76,
    opening:v.opening-1,size:.89,environment:0,volume:0,lightLevel:.45*2**v.ev,
    lashDensity:1,lashCurl:v.curl-1,innerRim:1,bokeh:0,
    headYaw:0,headPitch:0,headRoll:0,eyeTiltL:0,eyeTiltR:0,eyeShiftL:0,eyeShiftR:0,eyeRiseL:0,eyeRiseR:0}
}
export function registerEyes(lab,v=reference515){
  const {rig,c,refresh}=lab
  refresh({...matchEye(v),mode:'skin',subject:'face',motion:false,slipMap:false,strainMap:false})
  const [a,b]=rig.eyes
  // The atlas deformation leaves the centre ~0.033 mm medial to the
  // spacing dial on Nova. Recompute from the posed globes, not a constant.
  refresh({iris:v.radius/a.radius,eyeShiftL:v.distance/2+a.center[0],eyeShiftR:v.distance/2-b.center[0]})
  return c
}
export function legacyFrame(id,aspect){
  if(id==='pair')return {focus:0,zoom:1,panX:0,panY:0}
  const width=Math.max(39.5,20*aspect)
  return {focus:1,zoom:Math.max(109,44*aspect)/width,panX:.7,panY:1.75}
}
export function composition(id,aspect,eyes){
  const [a,b]=eyes
  const gap=b.center[0]-a.center[0], k=gap/56
  const x=(a.center[0]+b.center[0])*.5,y=(a.center[1]+b.center[1])*.5
  const z=(a.center[2]+b.center[2])*.5+(a.radius+b.radius)*.46
  const fit=(w,h)=>Math.max(w/aspect,h)
  switch(id){
    case 'eye':return {x:b.center[0]+.7*k,y:b.center[1]+1.75*k,z,h:k*fit(39.5,20),mask:0}
    case 'pair':return {x,y,z,h:k*fit(109,44),mask:109/Math.max(109,44*aspect)}
    case 'close':return {x,y:y-3,z,h:fit(118,87),mask:0}
    case 'head':return {x,y:-13,z:-30,h:fit(167,247),mask:0}
    case 'neck':return {x,y:-23,z:-38,h:fit(215,307),mask:0}
    default:throw Error('Cadrage inconnu')
  }
}

let matte
function windowMask(){
  if(matte)return matte
  // Screen-space aperture in V5 units. Reuse the texture at every size.
  const sheet=document.createElement('canvas'),s=9
  sheet.width=109*s
  sheet.height=52*s
  const g=sheet.getContext('2d')
  const map=g.createImageData(sheet.width,sheet.height)
  function fade(t){
    const u=Math.min(1,Math.max(0,t))
    return 1-u*u*(3-2*u)
  }
  for(let j=0;j<sheet.height;j++){
    const y=26-(j+.5)/s
    for(let i=0;i<sheet.width;i++){
      const x=Math.abs((i+.5)/s-54.5)
      const r=Math.sqrt((x/54.5)**4+((y-1.6)/(y>1.6?23.6:20.9))**2)
      const eye=Math.hypot((x-28)*.617/14.15,(y+.25)*(y>0?.047:.062))
      const pool=fade((r-.55)/.44)
      map.data[4*(j*sheet.width+i)+3]=Math.round(255*Math.min(1,pool*.79+fade((eye-.52)/.66)*.21))
    }
  }
  g.putImageData(map,0,0)
  return matte='url("'+sheet.toDataURL()+'")'
}
export function frameCamera(lab,id){
  const {controls,rig,canvas,c}=lab,cam=controls.object
  if(!canvas.clientWidth||!canvas.clientHeight)return
  const aspect=canvas.clientWidth/canvas.clientHeight
  const {x,y,z,h,mask}=composition(id,aspect,rig.eyes)
  // Use one portrait viewpoint, including for the close crops. Zooming
  // through the gate avoids changing the nose/eye perspective on mobile.
  const distance=630
  controls.target.set(x,y,z)
  cam.position.set(x,y,z+distance)
  cam.zoom=2*distance*Math.tan(c.focal*Math.PI/360)/h
  cam.aspect=aspect
  cam.updateProjectionMatrix()
  if(mask)canvas.style.mask=windowMask()+' center / '+(mask*100)+'% auto no-repeat'
  else if(id==='head'||id==='neck'){
    const cut=id==='head'?99:120
    canvas.style.mask='linear-gradient(black '+(50+(cut-15)*100/h)+'%, transparent '+(50+(cut+4)*100/h)+'%)'
  }else if(id==='eye'){
    const height=100*52*((rig.eyes[1].center[0]-rig.eyes[0].center[0])/56)/h
    canvas.style.mask='linear-gradient(transparent,black 16%,black 79%,transparent) center / 100% '+height+'% no-repeat'
  }else canvas.style.mask=''
  controls.update()
  lab.draw()
}
