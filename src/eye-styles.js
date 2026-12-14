import {defaults,keyFor,pointKeys} from './config.js'

// These looks change the eye aperture, optics and lashes in place. The
// lighting, gaze, personal Bézier offsets and pupil silhouette stay live.
const looks={
  natural:['Naturel', 'Proportions de la V5.13', {}],
  signature:['Signature', 'Iris miel et cils déployés', {
    width:24.9,opening:1.13,upperArc:9.61,lowerArc:3.72,cornerY:-.22,seam:2.86,tilt:.8,
    peak:1.08,nasal:.58,temporal:.76,notch:.09,foldHeight:3.25,foldDepth:.88,
    radius:7.3,corneaRadius:9.4,apex:1.4,irisDepth:4,limbus:.59,iris:.11,saturation:.91,
    pupil:.46,pupilGain:1.16,upperCount:206,length:1.62,curl:1.19,spread:1.06,lashWidth:1.94,
    lowerCount:96,lowerLength:.78,lowerFan:.67,caruncle:.78
  }],
  sienne:['Sienne', 'Brun chaud et contour arrondi', {
    width:25.85,opening:1.2,upperArc:9.32,lowerArc:4.15,cornerY:-.15,seam:2.56,tilt:.64,
    peak:.85,nasal:.49,temporal:.64,notch:.1,foldHeight:3.12,foldDepth:.86,
    radius:6.93,corneaRadius:9.12,apex:1.38,irisDepth:3.75,limbus:.68,iris:.57,melanin:.72,saturation:.78,
    pupil:.445,pupilGain:1.12,upperCount:185,length:1.25,curl:1.2,spread:1.07,lashWidth:1.37,
    lowerCount:105,lowerLength:.91,lowerFan:.78,caruncle:.76
  }],
  eclipse:['Éclipse','Pupille profonde et limbe sombre',{
    width:24.55,opening:1.19,upperArc:9.19,lowerArc:4.18,cornerY:-.05,seam:2.72,tilt:1.02,
    peak:1.35,nasal:.54,temporal:.84,notch:.08,foldHeight:3.22,foldDepth:.87,
    radius:7.33,corneaRadius:9.44,apex:1.48,irisDepth:3.96,limbus:.77,iris:.33,melanin:.96,saturation:.64,
    pupil:.545,pupilGain:1.36,upperCount:198,length:1.39,curl:1.22,spread:1.19,lashWidth:1.48,
    lowerCount:95,lowerLength:.75,lowerFan:.88,caruncle:.79
  }]
}

// Apply the same complete group for every built-in so A → B = B. Use the
// active sides only. A dormant right eye in mirror mode must survive.
export const styleKeys=[...new Set(Object.values(looks).flatMap(([, ,v])=>Object.keys(v)))]
export const eyeStyles=Object.entries(looks).map(([id,[label,description,values]])=>({
  id,label,description,params:Object.fromEntries(styleKeys.map(k=>[k,values[k]??defaults[k]]))
}))
// A named study also recalls the sculpted edges and the chosen pupil.
// The skull, brows, dynamics and presentation belong to the scene.
export const personalKeys=[
  ...styleKeys,...pointKeys,'level','lidThickness','upperSoftness','closedDome','wrapGlobe',
  'cornerPad','cornerMotion','pouch','lowerGap','lowerDepth','lowerShadow','lowerBlend','lowerHollow',
  'globeRadius','ior','roughness','relief','sclera','scleraTone','veins','lashes',
  'tear','tearWidth','tearSpec','filmGain','drawing','pupilShape','pupilOther','morph',
  'pupilX','pupilY','pupilAngle','pupilRound','pupilSoft','pupilNoise','pupilOffsetX','pupilOffsetY'
]
export function eyeDesign(c,params,personal=false){
  const patch={}
  for(const key of personal?personalKeys:styleKeys){
    patch[key]=params[key]
    // Resolve the source and destination independently. A mirrored study
    // uses its visible left eye for both sides on an independent pair.
    const right=keyFor(c,key,1)
    if(right!==key)patch[right]=params[keyFor(params,key,1)]
  }
  return patch
}
export function fits(c,params,personal=false){
  // Called on every slider tick for each candidate. Short-circuit before
  // constructing the full patch, especially for hand-sculpted variants.
  for(const key of personal?personalKeys:styleKeys){
    if(params[key]!==c[key])return false
    const right=keyFor(c,key,1)
    if(right!==key&&params[keyFor(params,key,1)]!==c[right])return false
  }
  return true
}
