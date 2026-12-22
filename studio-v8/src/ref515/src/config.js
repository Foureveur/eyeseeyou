import {validDrawing} from './drawing.js'
import {pupilChoices,pupilReactions} from './pupils.js'

// One source of truth for the UI, persistence and numerical domains.
// Each row holds default / slider min, max and increment / admissible min, max.
const nums={
  zeroX:[0,-1,1,.01],zeroY:[0,-1,1,.01],gain:[1,.25,1.5,.05,0,20],
  zoom:[1,.15,7,.05,.1,80],panX:[0,-30,30,.1,-150,150],panY:[0,-10,10,.1,-150,150],
  boneBlend:[0,0,1,.01,0,1.5],
  distance:[56,49,66,.5,1,180],asymmetry:[1,0,1,.01,0,3],
  width:[28.3,18,37,.1,4,70],opening:[1,.55,1.3,.01,0,4],tilt:[.65,-.7,2,.05,-12,12],
  level:[0,-3,3,.05,-15,15], cornerY:[-.58,-3,3,.05,-12,12],
  upperArc:[8.91,5,13,.05,.01,26],lowerArc:[2.24,1,6,.05,.01,20],
  seam:[2.85,0,6,.05,-10,18],peak:[1.16,-3,3,.05,-10,10],
  nasal:[.59,.48,1.16,.01,.22,3],temporal:[.93,.48,1.16,.01,.22,3],notch:[.14,0,.8,.01,-3,4],
  cornerPad:[1,0,2,.01,0,3],cornerMotion:[1,0,2,.01,0,3],
  lidThickness:[.85,.35,1.5,.05,.05,4],foldHeight:[3.6,1.7,6.5,.1,-1,18],
  foldDepth:[1,0,1.8,.05,0,5],pouch:[1,0,2,.05,0,6],
  lowerGap:[4.95,1.8,8.5,.05,.3,18],lowerDepth:[1,0,2,.05,0,5],lowerShadow:[1,0,2,.05,0,6],
  lowerBlend:[0,0,1,.01],lowerHollow:[0,0,1.5,.01,0,3],lowerFan:[0,0,1,.01],
  browHeight:[15,10,20,.1,6,26],browPeak:[3.05,-5,9,.05,-9,11],
  browArch:[2.85,0,6,.05,-4,12],browBreadth:[6.35,3,10,.05,1,18],
  browHead:[0,-4,4,.05,-10,10],browTail:[0,-5,5,.05,-12,12],
  browKnit:[0,0,1.2,.01,0,1.8],browBias:[0,-1,1,.01],glabellaGain:[1,0,1.5,.01,0,2],
  browHair:[.78,0,2,.01,0,5],socketShade:[1,0,2,.05,0,5],
  elasticity:[.54,0,1,.01],skinTension:[.72,0,1,.01],
  orbicularis:[0,0,1,.01],corrugator:[0,0,1,.01],frontalis:[0,0,1,.01],
  browLift:[0,-1.2,1.4,.01,-1.5,1.8],cheekLift:[0,0,.28,.01,0,.42],
  skinGravity:[1,0,2,.01,0,4],skinViscosity:[.52,0,1,.01],
  volumeRigidity:[.82,0,1,.01],tissueDepth:[1,.4,2.4,.01],
  upperSoftness:[1,0,1,.01],closedDome:[1,0,1.6,.01,0,2.4],
  wrapGlobe:[1,0,1.4,.05,0,4],browPad:[1,0,2,.05,0,5],noseBridge:[1,0,2,.05,0,5],
  faceReveal:[.8,0,1,.01],faceCurve:[1,0,2,.01,0,3],templeDepth:[1,0,2,.01,0,3],cheekVolume:[1,0,2,.01,0,3],
  cranialWidth:[1,.8,1.22,.01,.58,1.75],vaultHeight:[1,.78,1.32,.01,.55,2],vaultDepth:[1,.78,1.24,.01,.58,1.8],
  foreheadSlope:[0,-14,12,.1,-30,28],browProjection:[0,-3,4,.1,-6,9],
  jawWidth:[1,.8,1.25,.01,.58,1.65],chinHeight:[0,-12,14,.1,-22,35],chinDepth:[0,-12,12,.1,-24,24],
  orbitScale:[1,.85,1.16,.01,.72,1.38],
  templeStart:[15,10,23,.1,8,28],orbitalRim:[1,0,2,.01,0,3],cheekHeight:[1,-4,5,.1,-7,7],
  noseWidth:[6.75,4,12,.1,1,24],noseReveal:[.78,0,1,.01],
  temporalFolds:[.55,0,1.5,.01,0,3],nasalFolds:[.35,0,1.5,.01,0,3],lowerFolds:[.45,0,1.5,.01,0,3],
  upperFolds:[.48,0,1.5,.01,0,3],foreheadFolds:[.28,0,1.5,.01,0,3],cheekFolds:[.35,0,1.5,.01,0,3],
  skinWrinkles:[1,0,3,.01,0,6], skinRough:[.58,.28,.88,.01,.05,1],skinSpec:[1,0,2,.05,0,12],
  skinFlush:[1,0,1.8,.05,0,4], skinScatter:[1,0,1.8,.05,0,5],
  skinGain:[1,.05,1.65,.01,0,20],pores:[1,0,2,.01,0,8],
  tear:[1,0,2,.01,0,10],tearWidth:[1,.2,2,.01,0,7],tearSpec:[1,0,2,.01,0,8],
  filmGain:[1,0,2,.01,0,10],caruncle:[1,.25,1.5,.01,0,3],
  length:[1,.2,1.85,.01,0,7],curl:[1,0,2,.01,-4,5],spread:[1,0,2,.01,-3,6],
  lashWidth:[1,.2,2,.01,0,10],lowerLength:[1,.2,1.8,.01,.01,5],
  upperCount:[154,0,220,1,0,1500],lowerCount:[83,0,150,1,0,1500],
  globeDepth:[0,-2.5,3.5,.05,-6,8],globeRadius:[12,10,14,.01,3,40],corneaRadius:[7.8,6,9.6,.01,1,24],apex:[1.11,.6,1.8,.01,.01,6],
  ior:[1.376,1,1.6,.001,1,3],roughness:[0,0,.12,.001,0,1],
  melanin:[0,0,1,.01],radius:[5.54,4.6,7.5,.01,.2,16],irisDepth:[3.37,1.8,5,.01,0,14],
  iris:[0,-1,1,.01],relief:[1,0,1.5,.01,0,5],limbus:[.52,0,.95,.01,0,1],saturation:[.74,0,1.5,.01,0,6],
  veins:[.77,0,1.8,.01,0,6],sclera:[1,.25,1.5,.01,0,8],scleraTone:[0,-1,1,.01,-2,2],shadowGain:[1,0,1,.01],
  glints:[1,0,2,.01,0,25],angle:[-32,-78,78,1,-179,179],elevation:[26,-20,66,1,-89,89],
  ev:[0,-3,1,.05,-20,16],warmth:[.14,-1,1,.01,-3,3],softness:[1,.25,2,.01,.05,6],
  creaseOcclusion:[1,0,2,.01,0,6],foldCast:[1,0,2,.01,0,6],
  lidCast:[1,0,2,.01,0,6],penumbra:[1,.15,2.5,.01,.03,8],
  windowPower:[1,0,2,.01,0,30],windowW:[1,.2,2,.01,.01,6],windowH:[1,.2,2,.01,.01,6],
  windowAngle:[0,-90,90,1,-360,360],bounce:[1,0,2,.01,0,12],
  videoPower:[5.5,0,12,.1,0,80],videoMix:[.66,0,1,.01],videoEv:[0,-3,3,.05,-10,10],
  videoSize:[1,.4,2,.01,.05,20],videoX:[0,-.5,.5,.005,-2,2],videoY:[0,-.5,.5,.005,-2,2],
  videoWarp:[.45,0,1,.01],videoContrast:[1.18,.4,2.4,.01,0,6],videoColor:[.7,0,2,.01,0,6],
  videoBlur:[.35,0,5,.05,0,10],videoStereo:[.014,-.06,.06,.001,-.5,.5],
  videoFps:[24,15,30,1],videoSmoothing:[.22,0,1,.01],
  speed:[1,.05,2,.05,.005,8],curiosity:[.5,0,1,.01],tension:[.5,0,1,.01],fatigue:[.15,0,1,.01],
  blinkRate:[1,0,2,.01,0,10],motion:[1,0,2,.01,0,6],
  x:[0,-1,1,.01],y:[0,-1,1,.01],near:[0,0,1,.01],blink:[0,0,1,.01],pupil:[.385,.16,.68,.005,.01,.96],
  saccadeSpeed:[1,.25,2,.01,.05,6],trackingSpeed:[1,.25,2,.01,.05,7],
  microGain:[1,0,3,.05,0,25],tremorGain:[1,0,4,.1,0,150],vergence:[1,0,2,.01,0,6],
  blinkSpeed:[1,.3,2,.01,.05,5],partials:[.22,0,1,.01],skew:[1,0,3,.05,0,6],
  contraction:[.285,.1,1,.005,.005,10],dilation:[1.22,.1,3,.01,.005,15],pupilGain:[1,.5,1.5,.01,.01,6],
  morph:[1,0,1,.01],pupilX:[1,.25,2,.01,.03,8],pupilY:[1,.25,2,.01,.03,8],
  pupilAngle:[0,-180,180,1,-1080,1080],pupilRound:[0,0,1,.01],pupilSoft:[0,0,1,.01],
  pupilNoise:[0,0,1,.01],pupilOffsetX:[0,-.5,.5,.01],pupilOffsetY:[0,-.5,.5,.01],
  pupilDelay:[3,0,15,.1,0,120]
}
export const tangents=['browInSlope','browPeakIn','browPeakOut','browOutSlope']
for(const key of tangents)nums[key]=[0,-1,1,.005,-1.7,1.7]
export const browKeys=[...tangents,'browHeight','browPeak','browArch','browHead','browTail','browPad','browBreadth','browHair']
const periocularKeys=['temporalFolds','nasalFolds','lowerFolds']
const facialKeys=['upperFolds','foreheadFolds','cheekFolds']
export const wrinkleKeys=[...periocularKeys,...facialKeys]
export const localKeys=[...browKeys,...wrinkleKeys,'cornerPad','cornerMotion','orbicularis','corrugator','frontalis','browLift','cheekLift','globeDepth','width','opening','tilt','level','cornerY','upperArc','lowerArc','seam','peak','nasal','temporal','notch','lidThickness','foldHeight','foldDepth','pouch','lowerGap','lowerDepth','lowerShadow','lowerBlend','lowerHollow']
// Six independent knots. Each stores its offset and both handle offsets in mm.
// Natural mode keeps independent sculpted contours and brows.
export const pointKeys=Array.from({length:6},(_,i)=>
  ['X','Y','AX','AY','BX','BY'].map(k=>'knot'+i+k)).flat()
for(const k of pointKeys)nums[k]=[0,-6,6,.01,-60,60]
localKeys.push(...pointKeys)
for(const k of localKeys)nums[k+'R']=nums[k]
const values=fn=>Object.fromEntries(Object.entries(nums).map(([k,a])=>[k,fn(a)]))
export const ranges=values(a=>a.slice(1,4))
export const bounds=values(a=>a.length===6?a.slice(4):a.slice(1,3))
export const defaults={...values(a=>a[0]),focus:0,baseId:'female',donorId:'male',boneZone:'brow',muscles:false,bareSkull:false,browResponse:false,showNose:true,skin:true,skinContact:true,volumetric:true,refraction:true,shadows:true,lashes:true,grain:true,
  reflection:false,tracking:true,videoMirror:true,videoResolution:'320',environment:'window',
  quality:'auto',mode:'interactive',personality:'neutral',reduced:false,legacy:false,
  symmetry:'natural',syncLids:false,diagnostic:'beauty',drawing:'',pupilShape:'human',pupilOther:'linked',pupilReact:'off'}
export const choices={
  boneZone:{brow:'Arcades',orbit:'Orbites',cheek:'Pommettes',nose:'Racine du nez',mask:'Ensemble du regard'},
  focus:{0:'Paire','-1':'Gauche',1:'Droite'},
  mode:{interactive:'Visiteur',auto:'Autonome',manual:'Manuel'},
  personality:{neutral:'Neutre',uncanny:'Troublant',charming:'Chaleureux',curious:'Curieux'},
  symmetry:{natural:'Naturelle',mirror:'Miroir',free:'Indépendante'},
  environment:{window:'Fenêtre',sky:'Ciel voilé',spot:'Poursuite'},
  quality:{auto:'Adaptative',eco:'Éco',high:'Haute',max:'Maximale'},
  diagnostic:{beauty:'Rendu',clay:'Argile',normal:'Normales',height:'Profondeur',curve:'Courbure',spec:'Spéculaire',rough:'Rugosité',albedo:'Albédo',fibres:'Fibres actives'},
  videoResolution:{160:'160 × 120',320:'320 × 240',640:'640 × 480'},
  pupilShape:pupilChoices,pupilOther:{linked:'Liée',...pupilChoices},pupilReact:pupilReactions
}
// The spacing of the orbits belongs to the face, independent of the look.
// Keep locks and unsaved personal edits outside these shared axes.
export const skullKeys=['distance','faceCurve','templeDepth','cheekVolume','templeStart','orbitalRim','cheekHeight','noseWidth','noseBridge',
  'cranialWidth','vaultHeight','vaultDepth','foreheadSlope','browProjection','jawWidth','chinHeight','chinDepth','orbitScale']
const skull=(...values)=>Object.fromEntries(skullKeys.map((k,i)=>[k,values[i]??defaults[k]]))
export const skulls={
  ovale:['Ovale',skull()],
  scan:['Étude CT',skull(58.56)],
  fin:['Fuselé',skull(51.5,1.2,1.36,.81,11.8,.66,1.82,5.55,.93,.95,1.05,1,-1.2,.3,.92,3.8,1.2,1.065)],
  large:['Large',skull(60,.61,.58,.9,21,.63,-2.5,8.35,1.1,1.09,.94,1.02,-4.2,1.5,1.07,-3.6,2,.97)],
  marque:['Anguleux',skull(54,1.05,1.39,1.46,15.3,1.46,2.7,6.12,1.19,1.05,1.02,1.06,-6.5,2.4,1.12,4,4.2,.96)]
}
export const lights={
  soft:{angle:-32,elevation:26,ev:0,warmth:.14},
  side:{angle:68,elevation:17,ev:-.15,warmth:.42},
  low:{angle:-21,elevation:18,ev:-2.35,warmth:-.58}
}
// A local relief study. The studio can also apply just these values
// without changing aperture, gaze, lighting or any of the Bézier offsets.
export const softLower={lowerGap:5.72,lowerDepth:.83,lowerShadow:.87,lowerBlend:.92,lowerHollow:.96,pouch:.92}
export const presets={
  atelier:['Atelier',{}],
  closed:['Paupière fermée',{mode:'manual',quality:'max',blink:1,focus:1,zoom:109/40,panY:1}],
  reference:['Œil de référence',{mode:'manual',quality:'max',focus:1,zoom:109/40.6,panX:-2.2,panY:-.81,
    ev:1.28,skinGain:1.84,angle:10,elevation:16,environment:'spot',glints:.56,iris:-.38,
    pupil:.239,limbus:.29,radius:5.86,lowerLength:.78,length:.82,lashWidth:.91,upperCount:192,
    saturation:.46,skinRough:.51,skinSpec:.78,skinFlush:1.14,skinScatter:1.16,softness:.84,
    lowerGap:4.85,lowerDepth:.94,lowerShadow:.97,foldHeight:3.88,foldDepth:.91,browHeight:14.8,browHeightR:14.8,socketShade:.84,lowerArc:1.97,
    sclera:1.14,veins:.62,tearSpec:1.25,upperArc:8.88,notch:.09}],
  lateral:['Lumière latérale',{...softLower,mode:'manual',quality:'max',focus:1,zoom:109/43,panX:-1.6,panY:-.65,
    ev:1.36,skinGain:2.06,angle:56,elevation:6,environment:'window',windowW:.76,windowH:2.64,
    windowAngle:-7,glints:.78,iris:-.49,pupil:.223,limbus:.63,radius:5.58,lowerLength:1.59,length:.94,
    lashWidth:.99,upperCount:192,lowerCount:126,lowerFan:.97,saturation:.89,skinRough:.45,skinSpec:1.09,
    skinFlush:.79,skinScatter:1.05,softness:.98,warmth:-.39,foldHeight:3.88,foldDepth:.91,browHeight:14.8,browHeightR:14.8,
    socketShade:.84,lowerArc:4.09,knot3XR:1.59,knot3AXR:-.66,sclera:1.19,veins:.48,tearSpec:.50,tearWidth:.70,upperArc:8.88,notch:.09}],
  veille:['Veille nocturne',{...lights.low,environment:'spot',personality:'uncanny',tension:.77,iris:-.82,skinGain:.66}],
  ambre:['Ambre',{...lights.side,environment:'sky',personality:'charming',iris:.92,glints:1.28,length:1.08}],
  encre:['Encre',{skin:false,personality:'curious',iris:-.53,ev:-.37}],
  canthus:['Coin interne',{mode:'manual',quality:'max',focus:-1,zoom:5.817,panX:7.578,panY:-.58,
    x:-.699,y:-.228,blink:.006,opening:1.041,ev:-.081,tilt:.836,radius:4.623}],
  macro:['Étude de l’iris',{zoom:5,focus:-1,mode:'manual',quality:'max',pupil:.32}],
  felis:['Féline',{pupilShape:'cat',iris:.65,peak:2.1,tilt:1.65,opening:.93,environment:'sky'}],
  capra:['Métamorphose',{pupilShape:'goat',pupilReact:'contact',pupilDelay:2.4,personality:'uncanny'}],
  coeurs:['Tendre',{pupilShape:'heart',personality:'charming',iris:-.68,pupilGain:1.18}],
  deep:['Enfoncés',{wrapGlobe:1.17,browPad:1.35,browPadR:1.35,foldDepth:1.24,opening:.88,foldHeight:4.7}],
  large:['Écarquillés',{opening:1.15,upperArc:9.65,lowerArc:2.71,foldHeight:2.9,pouch:.67}],
  classic:['V5 Original',{legacy:true}]
}
export function normalize(raw) {
  if(!raw||typeof raw!=='object'||Array.isArray(raw)) throw Error('Configuration invalide')
  const result={...defaults}
  for(const [k,v] of Object.entries(defaults)){
    if(!Object.hasOwn(raw,k))continue
    const x=raw[k]
    if(typeof x!==typeof v || (choices[k]&&!Object.hasOwn(choices[k],x))) throw Error('Paramètre incorrect · '+k)
    if((k==='baseId'||k==='donorId')&&!/^(female|male|neanderthal|erectus|local-[\da-f-]{36})$/.test(x))throw Error('Base incorrecte')
    if(k==='drawing'&&!validDrawing(x))throw Error('Dessin invalide')
    if(bounds[k]){
      if(!Number.isFinite(x))throw Error('Nombre incorrect · '+k)
      const [a,b]=bounds[k]
      result[k]=Math.max(a,Math.min(x,b))
      if(['upperCount','lowerCount','videoFps'].includes(k))result[k]=Math.round(result[k])
    }else result[k]=x
  }
  // Older profiles may store only one brow or one set of fold gains.
  for(const k of [...browKeys,...wrinkleKeys])if(!Object.hasOwn(raw,k+'R'))result[k+'R']=result[k]
  return result
}
export function decode(text){
  const payload=JSON.parse(text)
  if(payload?.version!==5 || !payload.params) throw Error('Un préréglage V5 est attendu')
  const config=normalize(payload.params)
  config.reflection=false
  return config
}
export function encode(config){
  return JSON.stringify({version:5,revision:1,params:{...normalize(config),reflection:false}},null,2)
}
export function copyShape(c,fromRight=false){
  return Object.fromEntries(localKeys.map(k=>[k+(fromRight?'':'R'),c[k+(fromRight?'R':'')]]))
}
export function keyFor(c,k,side){
  const separate=c.symmetry==='free'||(c.symmetry==='natural'&&(k.startsWith('knot')||browKeys.includes(k)))
  return side===1&&separate&&localKeys.includes(k)?k+'R':k
}
export function bySide(c,s){
  const get=k=>c[keyFor(c,k,s)]
  const d=c.symmetry==='natural'?s*c.asymmetry:0
  return {
    shape:[get('width')/2+d*.12,get('opening'),get('tilt')+.11*d,get('cornerY')],
    arch:['upperArc','lowerArc','seam','peak'].map(get),
    fold:['lidThickness','foldHeight','foldDepth','pouch'].map(get),
    canthus:['cornerPad','cornerMotion'].map(get),
    wrinkles:periocularKeys.map(get),facial:facialKeys.map(get),
    under:['lowerHollow','lowerDepth','lowerShadow','lowerBlend'].map(get),
    lowerGap:get('lowerGap'),globeDepth:get('globeDepth'),
    join:['nasal','temporal','level','notch'].map(get)
  }
}
