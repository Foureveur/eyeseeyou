import {Quaternion} from 'three'

// The V5.15 viewport measures 109 x 44 units at its widest aspect.
// The 3D views use the same camera. Framing never edits the character.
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
export function composition(id,aspect,eyes,closeup={}){
  const [a,b]=eyes
  const gap=b.center[0]-a.center[0]
  const x=(a.center[0]+b.center[0])*.5,y=(a.center[1]+b.center[1])*.5
  const z=(a.center[2]+b.center[2])*.5+(a.radius+b.radius)*.46
  const fit=(w,h)=>Math.max(w/aspect,h)
  switch(id){
    case 'eye':{
      const {side=1,scale=1,dx=0,dy=0}=closeup
      const eye=side<0?a:b
      // Centre the camera on the actual orbit. The 39.5 mm gate, pan and
      // magnification remain independent of the interocular distance.
      return {x:eye.center[0]+.7*side+dx,y:eye.center[1]+1.75+dy,
        z:eye.center[2]+eye.radius*.92,h:fit(39.5,20)/scale,distance:1200}
    }
    case 'pair':return {x,y,z,h:fit(Math.max(109,gap+53),44),distance:1080}
    case 'close':return {x,y:y-3,z,h:fit(118,87),distance:950}
    case 'head':return {x,y:-10,z:-30,h:fit(167,237),distance:845}
    case 'neck':return {x,y:-20,z:-38,h:fit(215,286),distance:785}
    default:throw Error('Cadrage inconnu')
  }
}

export function shotFor(lab,id){
  const {rig,canvas,closeup}=lab
  const aspect=canvas.clientWidth/canvas.clientHeight
  const shot=composition(id,aspect,rig.eyes,closeup)
  if(id==='eye'&&closeup?.sculpture.active){
    const v=closeup.sculpture.view()
    const eye=rig.eyes[closeup.side<0?0:1]
    shot.h=Math.max(109,44*aspect)/v.zoom/aspect
    shot.x=eye.center[0]
    shot.y=eye.center[1]+v.panY
  }
  return shot
}

const identity=new Quaternion()
const gate=fov=>2*Math.tan(fov*Math.PI/360)
const near=12 // preserve depth precision at the lash roots on the long lens

export function readCamera({controls,canvas}){
  const cam=controls.object,{x,y,z}=controls.target
  const distance=cam.position.distanceTo(controls.target)
  const {width,height}=canvas.getBoundingClientRect()
  return {x,y,z,distance,h:distance*gate(cam.fov)/cam.zoom,
    orientation:cam.quaternion.clone(),near:cam.near,
    shiftX:cam.view?.enabled?cam.view.offsetX/width:0,
    shiftY:cam.view?.enabled?cam.view.offsetY/height:0,
    position:cam.position.clone(),zoom:cam.zoom}
}

// Project a framed rectangle into its old location while the editor's
// sidebar is appearing/disappearing. Off-axis crop keeps the same optical
// axis and screen pixel scale on desktop and on portrait layouts.
export function fitViewport(shot,source,destination){
  const {width,height,left,top}=destination
  return {...shot,zoom:undefined,h:shot.h*height/source.height,
    shiftX:(left-source.left+(width-source.width)/2)/width,
    shiftY:(top-source.top+(height-source.height)/2)/height}
}

export function mixShots(a,b,t){
  if(t<=0)return a
  if(t>=1)return b
  const mix=(l,r)=>l+t*(r-l)
  const zoom=(l,r)=>l*Math.exp(t*Math.log(r/l))
  return {x:mix(a.x,b.x),y:mix(a.y,b.y),z:mix(a.z,b.z),
    h:zoom(a.h,b.h),distance:zoom(a.distance,b.distance),
    near:mix(a.near??near,b.near??near),
    shiftX:mix(a.shiftX??0,b.shiftX??0),shiftY:mix(a.shiftY??0,b.shiftY??0),
    orientation:new Quaternion().slerpQuaternions(a.orientation??identity,b.orientation??identity,t)}
}

// Do not call OrbitControls.update() here. Its change event would draw a
// second frame before the animated pose is ready. Both orbit and dolly
// derive their next spherical coordinates from this position and target.
export function projectCamera({controls,canvas,c},shot){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return false
  const cam=controls.object
  controls.target.set(shot.x,shot.y,shot.z)
  cam.quaternion.copy(shot.orientation??identity)
  if(shot.position)cam.position.copy(shot.position)
  else cam.position.set(0,0,shot.distance).applyQuaternion(cam.quaternion).add(controls.target)
  cam.near=shot.near??near
  cam.fov=c.focal
  cam.zoom=shot.zoom??shot.distance*gate(cam.fov)/shot.h
  cam.aspect=w/h
  if(shot.shiftX||shot.shiftY)cam.setViewOffset(w,h,shot.shiftX*w,shot.shiftY*h,w,h)
  else{
    cam.view=null
    cam.updateProjectionMatrix()
  }
  cam.updateMatrixWorld()
  return true
}

export function frameCamera(lab,id){
  if(projectCamera(lab,shotFor(lab,id)))lab.draw()
}
