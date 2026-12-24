import {Face,unpack} from './mesh.js'
import {grow,browLine,beardDefaults,beardStyles,beardZones} from './strands.js'
import {createRenderer,rotation,V} from './render.js'
import {Viewer,aim,gazeDefaults} from './gaze.js'
import {Behaviour,moods} from './behaviour.js'
import {Presence} from '../../src/presence/index.js'
import {stream} from '../../src/presence/math.js'
import {pupils} from './optics.js'
import {lidDefaults} from './lids.js'
import {interfaceFor} from './ui.js'
import {Camera,cameraDefaults} from './camera.js'
import {Hair,hairDefaults,hairStyles,hairDyes,hairColor} from './hair.js'
import {sculptDefaults,sculptKeys,boneKeys,noseShapes,browDefaults,genderCoeffs} from './sculpt.js'

const q=new URLSearchParams(location.search),canvas=document.getElementById('scene')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,mix3=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t))

// Visage de départ : quelqu'un, plutôt que la moyenne du modèle.
const character={structure:1,opening:.55,browHeight:-.7,browThick:1.2,browRidge:.7,eyeZ:-.45,foreSlope:.3,foreHeight:.25,temples:-.8,orbitSide:-.5,skullWidth:.4,cheekProj:.6,cheekWidth:.1,cheeks:-.85,jawAngle:.2,jawWidth:-.35,noseHeight:.6,noseBump:.55,noseTip:-.4,noseBridge:-.3,noseLength:.3,chinProj:.4,chinCleft:.4,chinLength:.2,lipUpper:-.25,mouthWidth:.35,faceWidth:-.6,neck:-.35,age:.38,lidTilt:.1,nasolabial:1.15,hairVolume:.16,beard:.22}
export const defaults={
  shot:'regard',light:'spot',mode:'pointer',mood:'neutre',intensity:1,life:1,react:1,posture:1,breathing:1,personality:'curious',curiosity:.55,tension:.42,
  melanin:.42,age:.22,redness:.5,sebum:.55,pores:1,skinGrain:1,socketShade:1,wrinkles:.62,foreheadLines:.7,frownLines:.7,skinLoose:.7,foldMap:1,freckles:.35,scatter:.7,scalp:1,beardStyle:'rase',...beardDefaults,brows:1,lidFold:1,nasolabial:1,vellus:1,
  opening:.40,pupil:0,headFollow:.30,
  browTone:0,photoMove:{},photoMood:0,skinSat:1,skinTint:0,iris:0,irisSize:5.95,irisTone:-.22,irisMelanin:.12,irisSaturation:.62,irisRelief:1,limbus:.60,limbusWidth:.125,limbusSoft:.76,chamber:3.3,caustic:1,
  pupilShape:'human',pupilOther:'linked',pupilMorph:1,pupilAngle:0,pupilX:1,pupilY:1,pupilOffsetX:0,pupilOffsetY:0,pupilRound:0,pupilSoft:0,pupilNoise:0,
  veins:1.15,sclera:1,scleraTone:0,glints:1,windowSize:1,tears:1,
  lidWidth:0,lidTilt:0,upperArc:0,lowerArc:0,lidPeak:0,nasalTaper:0,temporalTaper:0,caruncle:1,cornerLife:1,lidFull:.35,lidRound:1,
  lashes:1,lashLength:1,lashWidth:1,lashCurl:0,lashLower:1,lashFollow:1,morph:Array(8).fill(0),person:Array(50).fill(0),seed:0,view:0,...sculptDefaults,noseShape:'',...browDefaults,...hairDefaults,extreme:0,
  mouthOpen:0,tongueOut:0,tongueUp:0,tongueSide:0,teethTop:0,teethLow:0,smile:0,lipStretch:0,pucker:0,funnel:0,lipPress:0,
  lipColor:.9,lipTone:0,lipGloss:.45,lipLines:1,lipWear:.6,lipBlend:.5,paint:0,paintAmount:.85,corneaBump:1.3,earRelief:1,earGlow:1,teethWhite:.55,teethGap:0,teethLong:0,gumTone:0,saliva:1,
  lens:.8,exposure:1,depth:1,grain:.012,quality:'auto',...cameraDefaults,...gazeDefaults,...character
}
export const lights={
  spot:{label:'Spot',keyDir:[-.50,.46,.73],keyColor:[1.36,1.26,1.13],keySize:.7,fillColor:[.006,.006,.008],rimDir:[.80,.30,-.58],rimColor:[.02,.02,.025],ambient:[.008,.008,.009],back:[0,0,0],spot:[.485,.572,.275,.165]},
  studio:{label:'Studio',keyDir:[-.52,.52,.68],keyColor:[2.18,2.05,1.92],keySize:1,fillColor:[.12,.14,.18],rimDir:[.80,.30,-.58],rimColor:[1.15,1.22,1.4],ambient:[.050,.053,.060],back:[.020,.019,.019]},
  fenetre:{label:'Fenêtre',keyDir:[-.88,.24,.42],keyColor:[2.6,2.62,2.72],keySize:1.7,fillColor:[.10,.09,.08],rimDir:[.7,.45,-.6],rimColor:[.35,.30,.25],ambient:[.040,.042,.048],back:[.026,.029,.034]},
  penombre:{label:'Pénombre',keyDir:[-.60,.62,.46],keyColor:[1.7,1.42,1.12],keySize:.55,fillColor:[.022,.032,.052],rimDir:[.86,.18,-.52],rimColor:[.42,.62,1.0],ambient:[.010,.012,.017],back:[.0025,.003,.0045]},
  contrejour:{label:'Contre-jour',keyDir:[-.40,.46,.78],keyColor:[.72,.70,.70],keySize:1.6,fillColor:[.12,.11,.11],rimDir:[.72,.30,-.72],rimColor:[4.2,3.5,2.7],ambient:[.040,.038,.040],back:[.075,.062,.052]}
}
for(const l of Object.values(lights)){l.keyDir=V.norm(l.keyDir);l.rimDir=V.norm(l.rimDir)}
// Cadrages : largeur utile en mètres, focale, orbite.
export const shots={
  oeil:{label:'Œil',at:()=>V.add(state.face.joints[3],[-.001,.0015,.012]),width:.046,fov:15,close:.45,yaw:-3,pitch:0,aperture:.55},
  regard:{label:'Regard',at:()=>V.add(eyesCenter(),[0,.001,.004]),width:.134,fov:17,yaw:0,pitch:0,aperture:1.2},
  nez:{label:'Nez',at:()=>V.add(eyesCenter(),[0,-.030,.020]),width:.082,height:.082,fov:17,yaw:28,pitch:0,aperture:.9},
  bouche:{label:'Bouche',at:()=>V.add(eyesCenter(),[0,-.066,.018]),width:.092,fov:17,yaw:0,pitch:0,aperture:.8},
  visage:{label:'Visage',at:()=>V.add(eyesCenter(),[0,-.030,-.02]),width:.200,height:.268,fov:20,yaw:0,pitch:0,aperture:1.1},
  troisquarts:{label:'Trois quarts',at:()=>V.add(eyesCenter(),[0,-.030,-.045]),width:.22,height:.272,fov:20,yaw:38,pitch:3,aperture:1},
  oreille:{label:'Oreille',at:()=>V.add(eyesCenter(),[-.076,-.030,-.078]),width:.085,height:.088,fov:16,yaw:-78,pitch:0,aperture:.9},
  profil:{label:'Profil',at:()=>V.add(eyesCenter(),[0,-.028,-.075]),width:.25,height:.275,fov:18,yaw:88,pitch:0,aperture:1.2}
}
const eyesCenter=()=>V.mul(V.add(state.face.joints[2],state.face.joints[3]),.5)
const shapeId=new Map(pupils.map(([k],i)=>[k,i]))
export const pupilChoices=pupils.map(([k,l])=>[k,l])
const lidKeys={lidWidth:'width',lidTilt:'tilt',upperArc:'upperArc',lowerArc:'lowerArc',lidPeak:'peak',nasalTaper:'nasalTaper',temporalTaper:'temporalTaper',caruncle:'caruncle',lidFull:'full',lidRound:'round'}
/** Ouverture analytique de la V8 : forme, axes, bord et décentrement, par œil. */
function aperture(side,pupil){
  const id=shapeId.get(side<0||c.pupilOther==='linked'?c.pupilShape:c.pupilOther)??0,a=c.pupilAngle*Math.PI/180
  const round=!id&&c.pupilX===1&&c.pupilY===1&&!c.pupilOffsetX&&!c.pupilOffsetY&&!c.pupilNoise&&!c.pupilSoft
  const fit=id?Math.min(1,.94/(pupil*pupils[id][2])):1 // garder du stroma autour des silhouettes larges
  return {aperture:[id,round?0:c.pupilMorph,c.pupilRound],pupilAxes:[c.pupilX*fit,c.pupilY*fit,Math.cos(a),Math.sin(a)],pupilEdge:[c.pupilNoise,c.pupilSoft],pupilOffset:[c.pupilOffsetX,c.pupilOffsetY]}
}
const tones=[[.77,.555,.450],[.67,.455,.345],[.51,.315,.210],[.325,.170,.098],[.135,.066,.040]]
const irises=[{label:'Noisette',c:[1,1,1],a:0,m:0,s:1},{label:'Bleu',c:[.45,.58,.73],a:.78,m:0,s:.9},{label:'Gris',c:[.56,.60,.62],a:.84,m:.06,s:.9},{label:'Vert',c:[.46,.60,.38],a:.55,m:.03,s:1},{label:'Brun',c:[.64,.50,.385],a:.72,m:.42,s:.72},{label:'Sombre',c:[.40,.37,.34],a:.90,m:.80,s:.34}]
const paints=[[0,0,0],[.36,.012,.018],[.56,.12,.16],[.46,.21,.15],[.13,.016,.045],[.018,.012,.014]]
export const irisNames=irises.map(i=>i.label)

const c={...defaults,morph:[...defaults.morph],browPath:[...defaults.browPath]},state={config:c,face:null,identity:null,coeffs:[],fps:0,cpu:0,paused:false,poseMs:0,viewer:new Viewer()}
const engine=new Presence({seed:q.has('still')?431:crypto.getRandomValues(new Uint32Array(1))[0]})
const combKeys=Object.keys(hairDefaults).filter(k=>!['hairTone','hairRed','hairGrey','hairTips','hairDye','hairDyeAmt','hairGloss','hairSway','hairWind','hairWidth'].includes(k))
let eye,renderer,behaviour,strands,mane,orbit={yaw:0,pitch:0,zoom:1,ty:0,tz:1,tp:0},pointer=null,scale=1,lod=1,last=0,dirty=true,ui,time=0,view=null
const applied=()=>{const w=behaviour.weights,l=behaviour.last,r=state.applied??=new Float32Array(w.length);for(let i=0;i<w.length;i++)r[i]=state.face.eyeShapes[i]?w[i]:l[i];if(c.photoMood)for(const k in c.photoMove){const i=state.face.index[k];if(i!==undefined&&!state.face.eyeShapes[i])r[i]=Math.min(1.7,r[i]+c.photoMove[k]*c.photoMood)}return r}

/** Morphologie : tirage gaussien borné dans l'espace d'identité GNM, puis réglages manuels. */
export function identity(){
  const f=state.face,id=state.identity,k=Array(id?.comps.length??0).fill(0)
  if(id&&c.seed){
    const r=stream(c.seed),n=()=>clamp(Math.sqrt(-2*Math.log(r(1e-6,1)))*Math.cos(6.2832*r()),-2.1,2.1)
    for(let i=0;i<k.length;i++)k[i]=n()*(i<2?.62:.80)
  }
  if(id)c.person.forEach((v,i)=>{if(i<k.length)k[i]+=v})
  if(id)c.morph.forEach((v,i)=>{k[i]+=v*2.2})
  if(id&&c.gender)genderCoeffs.forEach((v,i)=>{k[i]+=v*c.gender*1.5})
  state.coeffs=k;f.setIdentity(id,k,c);behaviour?.invalidate();dirty=true;state.survey=state.comb=true
}
async function needIdentity(){
  if(!state.identity){state.loading??=unpack(new URL('../assets/identity.bin',import.meta.url));state.identity=await state.loading}
  return state.identity
}

/** Tirage d'un visage entier : genre, corpulence et chaque zone, avec quelques traits marqués. */
function sculpted(r){
  const n=(k=.42)=>(r()+r()+r()-1.5)*2*k,v={},gender=clamp((r()<.5?-1:1)*r(.25,1.1),-1,1),w=r()
  for(const k of sculptKeys)v[k]=n()
  for(const k of Object.keys(noseShapes.droit.v))v[k]*=1.3
  let h=w;const u=()=>{h=Math.sin(h*12.9898+78.233)*43758.5453;h-=Math.floor(h);return h} // tirage à part : le reste du visage ne change pas
  for(const k of boneKeys)v[k]=(u()+u()-1)*.7
  v.structure=.5+.8*u()
  v.orbitSide-=.45;v.temples-=.35;v.skullWidth=v.skullWidth*.8+.2;v.faceWidth-=.35;v.jawWidth-=.35;v.neck-=.8 // le modèle moyen est épais sur les côtés
  Object.assign(v,{noseShape:'',noseSplit:0,noseHook:Math.max(0,n(.5)),gender,weight:w<.55?n(.6):w<.85?r(.2,1.1):r(1,2.3),lipColor:r(.55,1),lipWear:clamp(.6+n(.22),.15,1.1),lipBlend:clamp(.5+n(.2),.1,1),teethGap:n(.12),teethLong:n(.4),noseTwist:n(.12),mouthTwist:n(.12),chinCleft:r()<.2?r(.4,1):0,earTip:0,lipSplit:n(.3),philtrum:r(.2,.9),
    browHeight:n(.35),browTilt:n(.5),browArch:gender*.3+n(.5),browGap:n(.4),browLong:n(.4),browThick:r(.75,1.15)-gender*.22,browHair:r(.85,1.15),browMess:r(.6,1.3),browPath:Array(20).fill(0)})
  return v
}
const pick=(r,a)=>a[Math.floor(r()*a.length)]
function tresses(r,gender){
  const s=pick(r,gender>0?['court','carre','carre','frange','long','long','ondule','ondule','boucle','afro','queue','chignon']:['rase','rase','court','court','court','brosse','brosse','arriere','arriere','boucle','afro','long','queue']),n=(v,k)=>v+(r()-.5)*k,p=hairStyles[s].v
  return {...p,hairStyle:s,hairVolume:clamp(n(p.hairVolume,.3)),hairPart:n(p.hairPart,.7),hairCurl:clamp(n(p.hairCurl,.15)),hairLength:clamp(n(p.hairLength,p.hairLength*.4)),hairGrey:0,hairTips:r()**3*.6,hairDye:r()<.08?1+Math.floor(r()*6):0,hairRed:r()<.12?r(.6,1):r(0,.3),hairLine:0,hairTemple:0,hairCrown:0}
}
export const app={
  state,shots,lights,moods,irisNames,pupilChoices,defaults,hairStyles,beardStyles,hairDyes,noseShapes,
  async set(values){
    if(values.noseShape in noseShapes)values={...noseShapes[values.noseShape].v,...values}
    if(values.beardStyle in beardStyles)values={...beardStyles[values.beardStyle].v,...values}
    if(values.hairStyle in hairStyles)values={...hairStyles[values.hairStyle].v,...values}
    Object.assign(c,values)
    if(values.shot){orbit={yaw:0,pitch:0,zoom:1,ty:0,tz:1,tp:0};c.shot=values.shot}
    if(values.morph||values.person||'seed' in values||[...sculptKeys,...boneKeys,'teethGap','teethLong'].some(k=>k in values)){if(c.seed||c.gender||c.morph.some(Boolean)||c.person.some(Boolean))await needIdentity();identity();state.reshaped=true}
    if('lidFold' in values||Object.keys(lidKeys).some(k=>k in values))state.reshaped=true
    if('foldMap' in values)renderer.crease(c.foldMap)
    if('lidFold' in values||'nasolabial' in values||'age' in values){state.face.foldAmount=[c.lidFold,lerp(.05,2.1,c.age),c.nasolabial*lerp(.35,1.6,c.age)];behaviour.invalidate()}
    if('cornerLife' in values){state.face.corner=c.cornerLife;behaviour.invalidate()}
    if(Object.keys(values).some(k=>k in lidKeys)){for(const side of [2,3])for(const k in lidKeys)state.face.lid[side][lidKeys[k]]=c[k];behaviour.invalidate()}
    if(Object.keys(values).some(k=>k in browDefaults)){strands.brow=strands.growBrow(c);renderer.plant('brow',strands.brow)}
    if(Object.keys(values).some(k=>k in beardDefaults&&k!=='beardTone'&&k!=='beardGrey')){state.face.stubble(beardZones(c));renderer.repaint();strands.beard=strands.growBeard(c);renderer.plant('beard',strands.beard)}
    if('photoMove' in values||'photoMood' in values)behaviour.invalidate()
    if('corneaBump' in values){state.face.corneaBump=c.corneaBump;behaviour.invalidate()}
    if('earRelief' in values){state.face.earRelief=c.earRelief;behaviour.invalidate()}
    if(combKeys.some(k=>k in values))state.comb=true
    if('mode' in values&&eye){if(c.mode==='follow'||c.mode==='mirror')eye.start(c.mode);else if(eye.session)eye.stop()}
    dirty=true;ui?.sync()
  },
  async generate(){
    const s=crypto.getRandomValues(new Uint32Array(2)),r=stream(s[1]),body=sculpted(r)
    await app.set({seed:s[0]||1,melanin:clamp(r()**1.25),freckles:r()**2,redness:r(.35,.85),wrinkles:r(.45,.85),foldMap:1+Math.floor(r()*24),foreheadLines:r(.35,1.1),frownLines:r(.3,1.15),skinLoose:r(.4,1),age:r()**1.4,iris:Math.floor(r()*irises.length),
      ...body,asym:(r()<.5?-1:1)*r(.35,1.2),opening:r(.42,.6),beardStyle:'rase',photoMove:{},photoMood:0,skinSat:r(.85,1.15),skinTint:r(-.35,.35),scalp:1,...tresses(r,body.gender),brows:r(.65,1),lidFold:r()<.2?r(.1,.4):r(.6,1.3),nasolabial:r(.5,1.4),veins:r(.45,1),
      irisTone:r(-.5,.35),irisMelanin:r(0,.22),irisSaturation:r(.55,.9),irisSize:r(5.7,6.25),limbus:r(.35,.76),limbusWidth:r(.085,.16),
      lidWidth:r(-.45,.45),lidTilt:r(-.6,.7),upperArc:r(-.45,.45),lowerArc:r(-.4,.4),lidPeak:r(-.6,.6),lidFull:r()**1.3,lidRound:r(.65,1),lashLength:r(.8,1.15),lashCurl:r(-.2,.3),morph:Array(8).fill(0),person:Array(50).fill(0)})
    if(c.gender<0&&r()<.45)await app.set({beardStyle:['ombre','ombre','courte','courte','pleine','longue','bouc','moustache','collier'][Math.floor(r()*9)],beardGrey:0})
    {const g=c.age>.45?r()*(c.age-.3)*1.4:0;await app.set({beardGrey:Math.min(1,g*1.2),hairGrey:g,hairTone:clamp(.25+c.melanin*1.1+r(-.25,.35),0,1)})}
    if(c.melanin>.62&&![4,5,0].includes(c.iris))c.iris=5
    ui?.sync()
  },
  blink(){engine.blink()},
  get camera(){return eye},
  /** Rejoue une expression mesurée ou écrite à la main, sans caméra (essais, captures). */
  /** Tient la tête dans une pose donnée (essais de stabilité). */
  pose(h){state.hold=h;draw()},
  touch(){renderer.update()},
  /** Avance la simulation sans attendre l'horloge (essais). */
  advance(seconds,show=true){for(let i=0;i<seconds*30;i++){if(pointer)pointer.at=performance.now();simulate(1/30)}if(show)draw();return behaviour.angles},
  play(sample){state.cast=sample&&{sample};if(state.paused){simulate(0);draw()}},
  /** Poignées du tracé des sourcils : position à l'écran de chaque nœud, et déplacement en millimètres. */
  browHandles(){
    const v=state.view;if(!v)return []
    const d=state.face.data,m=v.head.m4,w=canvas.clientWidth,h=canvas.clientHeight
    return strands.brow.anchors.map((a,i)=>{
      if(!a)return null
      const p=[0,1,2].map(k=>d[a.tri[0]*4+k]*(1-a.u-a.v)+d[a.tri[1]*4+k]*a.u+d[a.tri[2]*4+k]*a.v)
      const q=V.sub([0,1,2].map(k=>m[k]*p[0]+m[4+k]*p[1]+m[8+k]*p[2]+m[12+k]),v.eye),z=V.dot(q,v.f),s=h/2/(z*v.t)
      return {side:i<5?-1:1,knot:i%5,x:w/2+V.dot(q,v.r)*s,y:h/2-V.dot(q,v.u)*s,mm:1e3/s}
    })
  },
  moveBrow(side,knot,dx,dy){
    const p=[...c.browPath],put=(s,k,v)=>{const o=(s>0?0:10)+knot*2+k;p[o]=clamp(p[o]+v,-14,14)}
    for(const s of c.browLinked?[-1,1]:[side]){put(s,0,dx*side);put(s,1,dy)}
    // Les nœuds restent dans l'ordre, du nez vers la tempe.
    for(const s of [-1,1]){const o=s>0?0:10,line=browLine({...c,browPath:Array(20).fill(0)},s);for(let i=1;i<5;i++)p[o+i*2]=Math.max(p[o+i*2],line[i-1][0]+p[o+i*2-2]+2-line[i][0])}
    return app.set({browPath:p})
  },
  /** Visage depuis une photo (image, vidéo ou canvas). La photo n'est ni gardée ni envoyée. */
  async portrait(source,rounds){
    const {read}=await import('./portrait.js')
    const id=await needIdentity(),held={},was=[state.paused,state.hold,state.cast],still={mode:'manual',mood:'neutre',shot:'visage',light:'studio',smile:0,mouthOpen:0,grain:0,depth:0,x:0,y:0,blink:0,lens:.51,chin:0}
    // Pose : le visage tient l'expression neutre et l'orientation de la photo pendant qu'on le relit.
    const shoot=async(values,h,dressed)=>{
      for(const k in still){if(!(k in held))held[k]=c[k]}
      Object.assign(c,still);state.paused=state.posing=true;await app.set({...values,photoMood:1,...!dressed&&{hairStyle:'rase'},morph:Array(8).fill(0),seed:0,noseShape:''})
      simulate(0);state.hold={yaw:h.yaw,pitch:h.pitch,roll:h.roll,x:0,y:0,z:0};draw();const o=document.createElement('canvas');o.width=canvas.width;o.height=canvas.height;o.getContext('2d').drawImage(canvas,0,0);return o
    }
    let got;try{got=await read(source,state.face,id,shoot,rounds)}finally{for(const k in held)c[k]=held[k];[state.paused,state.hold,state.cast]=was;state.posing=false;behaviour.invalidate();dirty=true}
    if(!got)return null
    await app.set({...got.values,photoMood:.5,morph:Array(8).fill(0),seed:0,noseShape:''});return got
  },
  capture(){draw();return new Promise(r=>canvas.toBlob(r,'image/png'))},
  reset(){return app.set({...defaults,morph:Array(8).fill(0),person:Array(50).fill(0),browPath:Array(20).fill(0),shot:c.shot})},
  get stats(){return {...renderer?.stats,fps:Math.round(state.fps),cpu:state.cpu.toFixed(1),scale}}
}

function camera(){
  const s=shots[c.shot],a=canvas.width/canvas.height,at=s.at(),f=s.fov*Math.PI/180
  const h=Math.max(s.height??0,s.width/a,s.height?0:s.width/1.9)*orbit.zoom,near=h/2/Math.tan(f/2),d=.25*8.8**c.lens*(s.close??1),fov=2*Math.atan(h/2/d)*180/Math.PI
  // La distance fait la perspective (25 cm : selfie, 1,4 m : portrait, 2,2 m : téléobjectif) ; l'angle suit pour garder le cadrage.
  // Parallaxe : l'écran est une vitre. Quand tu te déplaces, le point de vue se déplace avec toi.
  const v=state.viewer.view,g=c.parallax
  const y=(s.yaw+orbit.yaw)*Math.PI/180+v.yaw*g,p=clamp((s.pitch+orbit.pitch)*Math.PI/180+v.pitch*g,-1.4,1.4)
  const dir=[Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)]
  return {eye:V.add(at,V.mul(dir,d)),target:at,fov,distance:d,aperture:s.aperture*Math.max(1,d/near),dir}
}
function melanin(){const t=clamp(c.melanin)*(tones.length-1),i=Math.min(tones.length-2,Math.floor(t));const m=mix3(tones[i],tones[i+1],t-i),l=m[0]*.2126+m[1]*.7152+m[2]*.0722
  // Saturation et sous-ton (rosé ↔ doré) : deux peaux de même clarté n'ont pas la même couleur.
  return m.map((v,k)=>l*(v/l)**c.skinSat*[1,Math.exp(c.skinTint*.2),Math.exp(-c.skinTint*.12)][k])}

/** Hauteur de la webcam au-dessus du centre de l'écran, en mètres (taille d'un pixel : estimation). */
const screenRise=()=>(c.viewHeight||(screen.height||800)/2*(matchMedia('(pointer: coarse)').matches?.00017:.00021)*100)/100
const middle=()=>behaviour.eyes??eyesCenter()
/** Le curseur est un vrai point, devant le visage, sous la flèche : près du nez, les deux yeux louchent dessus. */
function touchPoint(){
  const cam=camera(),f=V.norm(V.sub(cam.target,cam.eye)),r=V.norm([-f[2],0,f[0]]),u=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]]
  const t=Math.tan(cam.fov*Math.PI/360),mid=middle(),d=V.dot(V.sub(mid,cam.eye),f)-clamp(cam.distance*.55,.07,.24)
  const point=cam.eye.map((v,i)=>v+d*(f[i]+r[i]*pointer.x*t*canvas.width/canvas.height+u[i]*pointer.y*t))
  return {kind:'pointer',...aim(point,mid),at:pointer.at}
}
/** La personne : ses yeux sont là où se trouve la caméra virtuelle. Le regard passe de l'un à l'autre, puis à la bouche. */
function facePoint(seen){
  const cam=camera(),mid=middle(),z=state.viewer.view.z,v=V.sub(cam.eye,mid),far=Math.hypot(...v),d=clamp(Math.max(far,.32)*z/.55*c.viewScale,.13,3)
  const at=(o=[0,0])=>{const k=far/z,y=Math.atan2(v[0],v[2]);return aim([mid[0]+(v[0]+Math.cos(y)*o[0]*k)*d/far,mid[1]+(v[1]+o[1]*k)*d/far,mid[2]+(v[2]-Math.sin(y)*o[0]*k)*d/far],mid)}
  const w=seen.viewer
  return {kind:'face',...at(),confidence:seen.confidence,revision:seen.revision,features:{eyeL:at(w.eyeL),eyeR:at(w.eyeR),mouth:at(w.mouth)}}
}

function simulate(dt){
  const manual=c.mode==='manual'?{x:c.x??0,y:c.y??0,blink:c.blink??0,near:c.near??.15,pupil:c.pupilAt??.40}:null
  const live=!state.posing&&eye?.live,seen=c.mode==='follow'?(live?eye.target:state.cast?.target)??null:null
  state.viewer.step(dt,seen?.viewer,screenRise())
  const target=c.mode==='pointer'&&pointer&&performance.now()-pointer.at<6000?touchPoint():seen?facePoint(seen):null
  const light=(c.light==='penombre'?.16:.45)*(live?clamp(.35+eye.light*1.5,.3,1.7):1)
  const f=engine.step(dt,{target,light},{reduced:reduced.matches,manual,fatigue:.10,microGain:.78,tremorGain:.78,personality:c.personality,curiosity:c.curiosity,tension:c.tension})
  time+=dt
  const level=behaviour.step(manual&&!dt?0:dt,f,{...c,life:manual?0:c.life},live?eye:state.cast)
  // Machine lente : la peau se recalcule une image sur deux, la tête et les yeux restent fluides.
  if(level)state.due=level==='full'||state.due==='full'?'full':'eyes'
  if(state.due&&(state.poseMs<12||(state.odd=!state.odd)||!dt)){const level=state.due,began=performance.now();state.due='';state.face.pose(applied(),behaviour.gaze,level==='full');if(level==='full'||state.reshaped){state.hood=[2,3].map(k=>state.face.overhang(k));state.reshaped=false}renderer.update();dirty=true;state.poseMs+=(performance.now()-began-state.poseMs)*.08}
  state.frame=f;swing(manual?0:dt,f);follow(manual?0:dt)
}
const step=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}
/** Cils : rotation de la V8 (fermeture, regard) portée par un ressort. Ils traînent un peu derrière la paupière puis se posent. */
function swing(dt,f){
  const goal=[],g=c.lashFollow
  for(const up of [1,0])for(const axis of [0,1])[f.right,f.left].forEach((e,i)=>{
    const b=clamp(e.blink),[x,y]=behaviour.gaze[2+i],open=1-b
    // Paupière tombante : les cils sortent sous le pli. Un regard levé ou un arc ouvert n'en est pas une.
    const hood=clamp(((state.hood?.[i]??0)-1.35-2.6*Math.max(0,y)-1.1*Math.max(0,c.upperArc))*1.15,0,.55)
    goal.push(axis?x/.55*(up?.13:.07)*g*open:up?-.84*b+(y/.42*(y<0?.30:.22)*g-hood)*open:y/.42*.10*g*open-.02*b)
  })
  const s=state.lash??=goal.slice(),v=state.lashV??=goal.map(()=>0)
  if(!dt||reduced.matches){goal.forEach((x,i)=>{s[i]=x;v[i]=0});return}
  const n=Math.ceil(dt/.006),h=dt/n
  for(let k=0;k<n;k++)for(let i=0;i<8;i++){v[i]+=((goal[i]-s[i])*1100-v[i]*26)*h;s[i]+=v[i]*h}
}
/** Chevelure : recoiffée quand un réglage ou le crâne change, puis entraînée par un repère en retard sur la tête. */
function groom(){
  if(!state.comb||c.hairStyle==='rase')return
  if(state.survey){mane.survey();state.survey=false}
  renderer.dress(mane.style(c));state.comb=false
}
function follow(dt){
  const h=behaviour.out,goal=[h.yaw*.72,h.pitch*.6,h.roll*.6],s=state.lag??=[...goal],v=state.lagV??=[0,0,0]
  if(!dt||reduced.matches){goal.forEach((x,i)=>{s[i]=x;v[i]=0});return}
  const n=Math.ceil(dt/.008),q=dt/n;for(let k=0;k<n;k++)for(let i=0;i<3;i++){v[i]+=((goal[i]-s[i])*70-v[i]*7.5)*q;s[i]+=v[i]*q}
}
// En plan large, le faisceau du Spot s'ouvre pour garder tout le visage lisible.
const framed=(L,shot)=>L.spot&&shot==='oeil'?{...L,spot:[L.spot[0]-.01,L.spot[1]-.042,.165,.128]}:L.spot&&shot!=='regard'?{...L,spot:[L.spot[0],.47,.44,.40]}:L
function draw(){
  const face=state.face,f=state.frame,cam=camera(),L=framed(lights[c.light],c.shot),h=state.hold?{...behaviour.out,...state.hold}:behaviour.out
  const shift=[h.x,h.y,h.z],head=rotation(h.yaw,h.pitch,h.roll,face.joints[1],shift)
  const world=side=>{const j=face.joints[side],m=head.m4;return [0,1,2].map(i=>m[i]*j[0]+m[4+i]*j[1]+m[8+i]*j[2]+m[12+i])}
  // Cadrages serrés : la caméra accompagne l'œil quand la tête suit le regard.
  const keep={oeil:.92,regard:.6}[c.shot]
  if(keep){const k=c.shot==='oeil'?[3]:[2,3],o=V.mul(k.reduce((t,i)=>V.add(t,V.sub(world(i),face.joints[i])),[0,0,0]),keep/k.length);cam.eye=V.add(cam.eye,o);cam.target=V.add(cam.target,o)}
  const front=V.add(world(cam.dir[0]>0?2:3),V.mul(cam.dir,.012)),tone=melanin(),dark=clamp(c.melanin*1.4),iris=irises[c.iris]
  const hc=hairColor(c),browDark=clamp(Math.max(.35,c.hairTone)+c.browTone*.6),browTone=hairColor({...c,hairDye:0,hairTone:browDark}),styled=c.hairStyle!=='rase',pupil=clamp(lerp(.16,.62,f.pupil)+c.pupil*.30,.06,.90)
  {const f=V.norm(V.sub(cam.target,cam.eye)),r=V.norm([-f[2],0,f[0]]),u=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]];state.view={eye:cam.eye,f,r,u,t:Math.tan(cam.fov*Math.PI/360),head}}
  groom()
  const lash=state.lash,turn=[f.right,f.left].map(e=>step(.08,.48,e.blink)*(1-step(.55,.95,e.blink)))
  renderer.render({
    eye:cam.eye,target:cam.target,fov:cam.fov,near:Math.max(.03,cam.distance-.45),far:cam.distance+.9,head,light:L,back:L.back,time,viewMode:c.view,samples:state.samples,
    focus:V.dot(V.sub(cam.eye,front),cam.dir),aperture:cam.aperture*c.depth*(scale<.6?0:1),exposure:.92*c.exposure,grain:c.grain,scatter:c.scatter,
    skin:{plisGain:[.40*c.foreheadLines*lerp(.55,2.9,c.age),.40*c.frownLines*lerp(.55,2.4,c.age),.060*c.skinLoose*lerp(.6,1.6,c.age)],plisMove:face.furrow.map((x,i)=>x*(i<2?.80*lerp(.35,1,Math.min(1,c.foreheadLines/.7)):.52*lerp(.35,1,Math.min(1,c.frownLines/.7)))*lerp(.7,1.4,c.age)*Math.min(1.6,c.wrinkles/.62)),tone,grainGain:c.skinGrain,socketGain:c.socketShade,redness:c.redness*(1-.45*dark),sebum:c.sebum,poreGain:c.pores*lerp(.40,1.3,c.age),wrinkle:c.wrinkles*lerp(.05,2.8,c.age),age:c.age,freckles:c.freckles,beardShade:Math.min(1,c.beard*1.2)*lerp(.72,1,Math.min(1,c.beardLength*4))*(1-dark*.25),beardMore:[0,0,lerp(lerp(.55,.10,Math.min(1,c.beardLength*3.6)),.5,c.beardGrey*.6),lerp(.35,.95,Math.min(1,c.beardLength*5))],scalpShade:styled?Math.max(c.scalp,.9):c.scalp,scalpTint:[...V.mul(hc,.55),styled?.85*step(.012,.026,.012+c.hairLength**1.35*.5)*Math.min(1,c.hairDensity*1.4):0],hairEdge:[c.hairLine,c.hairTemple,c.hairCrown],earGlow:c.earGlow,lipWear:c.lipWear,lipBlend:c.lipBlend,lipMat:[c.lipColor,c.lipTone,c.lipGloss,c.lipLines],lipPaint:[...paints[c.paint],c.paint?c.paintAmount:0],oral:[c.teethWhite,c.gumTone,c.saliva,dark],flush:behaviour.flush*(1-.6*dark)},
    iris:{pupil,irisR:c.irisSize*1e-3,wetness:f.wetness,irisTint:[...iris.c,iris.a],tissueTone:[c.irisTone,c.irisMelanin+iris.m,c.irisSaturation*iris.s,c.irisRelief],band:[c.limbus,c.limbusWidth,c.limbusSoft,c.chamber],white:[c.veins,c.sclera,c.scleraTone,0],gloss:[c.glints,c.windowSize,c.tears,c.caustic]},
    feed:eye?.live&&c.feed>0?{canvas:eye.view,version:eye.version,gain:c.feed}:state.feed,
    eyes:[2,3].map(side=>{const [y,p]=behaviour.angles[side],m=face.margins(side);return {center:face.joints[side],gaze:rotation(y,p,0).m3,R:face.radius,lids:m.table,span:[m.x0,m.x1],side:side===2?1:-1,lac:[m.x0,m.corner,c.caruncle,behaviour.gaze[side][0]*(side===2?1:-1)],coin:corner(y*(side===2?1:-1),p),...aperture(side===2?1:-1,pupil)}}),
    mane:styled&&{
      blunt:lerp(.93,.42,c.hairLayers),lagM:rotation(...state.lag,face.joints[1],shift).m4,hairColor:hc,tipColor:hc.map(x=>c.hairTips>0?lerp(x,Math.min(.8,x*3.2+.03),c.hairTips):x*(1+c.hairTips*.7)),grey:c.hairGrey,gloss:c.hairGloss*1.6,
      flexGain:clamp(c.hairSway,0,1.6)*(c.hairTie===2?.05:1)*(1-.8*c.hairLift),wind:c.hairWind,curl:[mane.shape?.wave||1,mane.shape?.amp??0,c.hairClump,c.hairFrizz],segments:hairSegments(),fine:wispSegments(),
      card:[lockWidth(),lerp(1,.45,c.hairClump),.00012*c.hairWidth*lerp(1,1.5,tightness()),1.5],kept:lod,under:lerp(.62,.36,tightness()),loose:Math.round((state.light?500:1400)*lod*(.35+c.hairFrizz)*c.hairDensity),wisps:Math.round(strandCount()*lod*c.hairDensity)
    },
    hair:{
      scalp:{density:styled?c.scalp*(1-step(.02,.06,c.hairLength**1.35*.5))*(1-step(0,.12,c.hairLine+c.hairTemple+c.hairCrown)):c.scalp,hairColor:hc,opacity:.95,lengthGain:1,widthGain:1,sway:0},
      beard:{density:c.beard>0?1:0,hairColor:V.mul(hairColor({...c,hairDye:0,hairGrey:0,hairTone:clamp(c.hairTone+c.beardTone)}),lerp(1,.5,step(.5,.95,c.hairTone))),grey:c.beardGrey,opacity:.92,lengthGain:1,widthGain:1,sway:0},
      vellus:{density:c.vellus,hairColor:mix3([.42,.32,.22],[.06,.04,.03],dark),opacity:.42,lengthGain:1,widthGain:1,sway:0},
      brow:{density:c.brows,hairColor:V.mul(browTone,lerp(.8,.28,step(.4,.95,browDark))),grey:clamp(c.hairGrey*(.55-c.browTone*.45)),opacity:lerp(.86,.96,step(.4,.95,browDark)),lengthGain:1,widthGain:1,sway:0},
      lash:{density:c.lashes,hairColor:V.mul(browTone,.85),opacity:.90,lengthGain:c.lashLength,widthGain:c.lashWidth,sway:c.lashCurl,follow:lash.slice(0,4),turn},
      lower:{density:c.lashes,hairColor:V.mul(browTone,.85),opacity:.72,lengthGain:c.lashLength*c.lashLower,widthGain:c.lashWidth,sway:c.lashCurl*.6,follow:lash.slice(4,8)}
    }
  })
  dirty=false
}
/** Coin interne : [étirement du repli, enfouissement vers le nez, descente, réglage]. Les deux sillons s'effacent vers 53° (Murube 2001). */
const corner=(out,up)=>{const k=c.cornerLife,d=180/Math.PI;return [k*clamp(out*d/53),k*clamp(-out*d/34),k*clamp(-up*d/30,-1,1),Math.min(1,k)]}
// Demi-largeur d'une mèche : étroite pour les coupes courtes et les boucles serrées.
const tightness=()=>{const {wave=0,amp=0}=mane.shape??{};return amp?step(.13,.20,amp/wave):0}
const lockWidth=()=>{const {wave=0,amp=0,long=.1}=mane.shape??{};return lerp(.0016,.0058,step(.02,.24,long))*lerp(1,.62,tightness())*c.hairWidth/Math.sqrt(lod*(state.light?.6:1))}
// Budget fixe de triangles : plus les cheveux demandent de segments, moins on en dessine.
const strandCount=()=>Math.min(state.light?9000:34000,(state.light?90000:480000)/wispSegments())
const hairSegments=()=>{const {wave=0,long=.1}=mane.shape??{};return Math.round(clamp(Math.max(10+long*40,wave?long*1.35/wave*(c.hairCurl>.5?11:8):0),10,state.light?48:96)/2)*2}
// Droit, un cheveu se contente de moitié moins de points ; bouclé, il lui les faut tous.
const wispSegments=()=>c.hairCurl>.25?hairSegments():hairSegments()>>1
function resize(){
  const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2)*({auto:scale,haute:1,max:1.35}[c.quality]??1)
  const w=Math.max(2,Math.round(r.width*d)),h=Math.max(2,Math.round(r.height*d))
  if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;dirty=true}
}
let slow=0,fast=0
function adapt(ms){
  // Résolution dynamique : descend vite, remonte prudemment.
  if(c.quality!=='auto'||document.hidden||ms>400)return
  if(ms>21)slow++,fast=0;else if(ms<17.6)fast++,slow=Math.max(0,slow-1)
  // La chevelure s'allège d'abord (moins de cheveux, un peu plus épais), puis l'image.
  if(slow>24&&lod>.4&&c.hairStyle!=='rase'){lod*=.8;slow=0;state.lodHold=performance.now()}
  else if(slow>24&&scale>.5){scale=Math.max(.5,scale*.88);slow=0;state.ceiling=scale}
  else if(fast>420&&scale<1){scale=Math.min(1,scale*1.07);fast=0}
  else if(fast>900&&lod<1&&performance.now()-state.lodHold>6e4){lod=Math.min(1,lod*1.12);fast=0}
}
function tick(t){
  requestAnimationFrame(tick)
  if(document.hidden||state.lost||renderer.gl.isContextLost())return
  const ms=last?t-last:16;last=t;state.fps+=(1000/Math.max(ms,1)-state.fps)*.06;adapt(ms)
  const s=performance.now(),k=1-Math.exp(-ms/130)
  orbit.yaw+=(orbit.ty-orbit.yaw)*k;orbit.pitch+=(orbit.tp-orbit.pitch)*k;orbit.zoom+=(orbit.tz-orbit.zoom)*k
  eye.tick(performance.now());resize();if(!state.paused)simulate(Math.min(.1,ms/1000));draw()
  state.cpu+=(performance.now()-s-state.cpu)*.05;ui.tick()
}
function input(){
  const touches=new Map();let gap=0
  const aim=e=>{const r=canvas.getBoundingClientRect();pointer={x:clamp((e.clientX-r.left)/r.width*2-1,-1,1),y:clamp(1-(e.clientY-r.top)/r.height*2,-1,1),kind:'pointer',near:.15,at:performance.now()}}
  addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||touches.has(e.pointerId))aim(e)
    const p=touches.get(e.pointerId);if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY
    if(touches.size===1){orbit.ty=clamp(orbit.ty-dx*.28,-130,130);orbit.tp=clamp(orbit.tp+dy*.2,-40,50)}
    else{const [a,b]=[...touches.values()],g=Math.hypot(a.x-b.x,a.y-b.y);if(gap)orbit.tz=clamp(orbit.tz*gap/g,.35,2.4);gap=g}
  })
  canvas.addEventListener('pointerdown',e=>{touches.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);gap=0;aim(e)})
  const up=e=>{touches.delete(e.pointerId);gap=0};addEventListener('pointerup',up);addEventListener('pointercancel',up)
  canvas.addEventListener('wheel',e=>{e.preventDefault();orbit.tz=clamp(orbit.tz*Math.exp(e.deltaY*.0011),.35,2.4)},{passive:false})
  canvas.addEventListener('dblclick',()=>{orbit.ty=orbit.tp=0;orbit.tz=1})
}
async function start(){
  const mobile=matchMedia('(pointer: coarse)').matches
  state.samples=mobile?2:4;state.light=mobile;if(mobile)scale=.8
  const pack=await unpack(new URL('../assets/head.bin',import.meta.url))
  const face=state.face=new Face(pack);face.light=state.light;face.stubble(()=>[0]);strands=grow(face);mane=new Hair(face);mane.share=state.light?.6:1
  behaviour=new Behaviour(face);state.behaviour=behaviour
  renderer=await createRenderer(canvas,face,strands,new URL('../',import.meta.url));renderer.crease(c.foldMap)
  eye=new Camera((text,tone)=>ui?.camera(text,tone));eye.onstop=()=>{if(c.mode==='follow'||c.mode==='mirror')app.set({mode:'pointer'})}
  ui=interfaceFor(app);input()
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.lost=true})
  canvas.addEventListener('webglcontextrestored',async()=>{renderer=await createRenderer(canvas,face,strands,new URL('../',import.meta.url));renderer.crease(c.foldMap);renderer.update();state.comb=true;state.lost=false;last=0})
  document.addEventListener('visibilitychange',()=>{
    last=0
    // Page masquée : la caméra s'éteint vraiment, puis repart au retour.
    if(document.hidden&&eye.session){state.resume=c.mode;eye.stop()}else if(!document.hidden&&state.resume){app.set({mode:state.resume});state.resume=null}
  })
  const given={};for(const [k,v] of q)if(k in defaults||['x','y','blink','pupilAt'].includes(k))given[k]=k==='morph'||k==='browPath'||k==='person'?v.split(',').map(Number):isNaN(+v)||v===''?v:+v
  identity();await app.set(given)
  if(q.has('still')){c.mode='manual';c.quality='haute';if(q.has('yaw'))orbit.yaw=+q.get('yaw');if(q.has('zoom'))orbit.zoom=+q.get('zoom')
    state.paused=true;resize();simulate(0);draw();window.v9=app;document.body.classList.add('ready');document.body.dataset.done='1';ui.sync();return}
  document.body.classList.add('ready');window.v9=app;requestAnimationFrame(tick)
}
start().catch(e=>{console.error(e);document.getElementById('status').textContent=e.message;document.body.classList.add('failed')})
