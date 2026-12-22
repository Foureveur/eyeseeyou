import {vertex, fragment} from './nova.js'
import {vesselMap} from './vessels.js'
import {applyOptics} from './aperture.js'
export {opticalDefaults,pupilChoices} from './aperture.js'

// Resample both moving edges in the same X frame. The source loops need
// not be spaced uniformly or use the same abscissae. No allocation per pose.
const segments = 64
const px = (line,i) => line[i].x ?? line[i][0]
const py = (line,i) => line[i].y ?? line[i][1]

function resample(line, x0, x1, data, channel) {
  let k = 1
  for (let i=0; i<=segments; ++i) {
    const x = x0 + (x1-x0)*i/segments
    while (k<line.length-1 && px(line,k)<x) ++k
    const a=px(line,k-1), b=px(line,k)
    const t=Math.max(0, Math.min(1, (x-a)/Math.max(1e-6,b-a)))
    data[2*i+channel] = py(line,k-1)*(1-t) + py(line,k)*t
  }
}

/**
 * Nova on a unit sphere, +Z anterior. The mesh remains fixed in its orbit.
 * The interocular axis is +X for both eyes. Side -1 is screen left.
 * Pass the observer in eye-local units and the two lid curves left to right.
 * The borrowed iris texture belongs to the caller, in raw (NoColorSpace)
 * format. Its decoded orientation is handled by the material.
 */
export function makeEye(THREE, side, irisTexture, studioTexture=null) {
  const lid = new Float32Array(2*(segments+1))
  for (let i=0;i<=segments;++i) {
    const w=Math.sqrt(1-(2*i/segments-1)**2)
    lid[2*i]=.43*w
    lid[2*i+1]=-.31*w
  }
  const veins = vesselMap(THREE)
  const uniforms = {
    originEye:{value:false},
    domeGain:{value:0},
    meshRadius:{value:15.7468},
    filmMoisture:{value:1},
    irisMap:{value:irisTexture},
    studioMap:{value:studioTexture},
    opticsLab:{value:new THREE.Vector4()},
    flipped:{value:!!irisTexture.flipY},
    linearIris:{value:irisTexture.colorSpace === THREE.SRGBColorSpace},
    veinsMap:{value:veins},
    side:{value:side<0?-1:1},
    gaze:{value:new THREE.Vector2()},
    observer:{value:new THREE.Vector3(0,0,24)},
    irisRadius:{value:9.83/15.7},
    pupil:{value:.56},
    aperture:{value:new THREE.Vector3()},
    pupilAxes:{value:new THREE.Vector4()},
    pupilEdge:{value:new THREE.Vector2()},
    pupilOffset:{value:new THREE.Vector2()},
    irisTone:{value:new THREE.Vector4()},
    irisBand:{value:new THREE.Vector2()},
    whiteEye:{value:new THREE.Vector3()},
    highlights:{value:new THREE.Vector3()},
    limbus:{value:.82},
    blink:{value:0},
    cutX:{value:2},
    span:{value:new THREE.Vector2(-.92,.92)},
    lids:{value:lid},
    sun:{value:new THREE.Vector3(-.476,.438,.762).normalize()}
  }
  applyOptics(uniforms)
  const material = new THREE.ShaderMaterial({
    name:'Nova', vertexShader:vertex, fragmentShader:fragment,
    defines:{LID_SEGMENTS:segments}, uniforms,
    // The V5 shoulder is already evaluated in linear light.
    toneMapped:false
  })
  material.addEventListener('dispose',()=>veins.dispose())
  material.pose = ({x=0,y=0,pupil=.56,iris=9.83/15.7,limbus=.82,observer,upper,lower,blink=0,optics,radius,wetness}) => {
    uniforms.gaze.value.set(x,y)
    uniforms.pupil.value=Math.min(.98,Math.max(.01,pupil))
    applyOptics(uniforms,optics)
    uniforms.originEye.value=!!optics?.originEye
    uniforms.domeGain.value=optics?.originEye&&optics.subject!=='cyclops'?Math.min(1,Math.max(0,optics.corneaRelief??1)):0
    // At zero, compile the original optical path verbatim. This also keeps
    // its rounding and derivatives intact for the reference comparison.
    const active=uniforms.domeGain.value>0
    if(active!==!!material.defines.CORNEAL_DOME){
      if(active)material.defines.CORNEAL_DOME=1
      else delete material.defines.CORNEAL_DOME
      material.needsUpdate=true
    }
    uniforms.meshRadius.value=Number.isFinite(radius)&&radius>0?radius:15.7468
    uniforms.filmMoisture.value=Number.isFinite(wetness)?Math.min(1,Math.max(0,wetness)):1
    uniforms.irisRadius.value=Math.min(.94,Math.max(.05,iris))
    uniforms.limbus.value=limbus
    uniforms.blink.value=blink
    if (observer) uniforms.observer.value.copy(observer)
    if (upper?.length>=2 && lower?.length>=2) {
      const a=Math.min(px(upper,0),px(lower,0))
      const b=Math.max(px(upper,upper.length-1),px(lower,lower.length-1))
      uniforms.span.value.set(a,Math.max(a+.001,b))
      resample(upper,a,b,lid,0)
      resample(lower,a,b,lid,1)
    }
    return material
  }
  return material
}
