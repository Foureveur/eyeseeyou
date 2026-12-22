import {anchorControls,mountAnchors} from './anchor-editor.js'
import {glabellaControls} from './glabella.js'
import {upperLipControls} from './upper-lip.js'
import {lowerLipControls} from './lower-lip.js'
import {ridgeControls} from './supraorbital.js'
import {mountVault,vaultSwitch,vaultViews} from './vault-panel.js'
import {vaultControls,vaultLooks,vaultDefaults} from './vault.js'
import {mountHandles} from './handles.js'
import {mouthPositionControls} from './mouth-position.js'
import {fatControls} from './adipose.js'
import {mountMechanics,foldControls} from './tissue-panel.js'
import {noses,noseControls} from './nose.js'
import {mountPortrait} from './portrait-panel.js'
import {mountBench,benchControls} from './bench.js'
import {mountSmilePanel,bilateralControls,isBilateral} from './smile-panel.js'
import {muscleLooks,swapSmile} from './smile-muscles.js'
import {mountSmilePlayer} from './smile-player.js'
import {frankSmile,broadSmile,microSmile,heldSmile,brightSmile} from './smile-cycle.js'
export {frankSmile}
import {defaults,neutral} from './rig.js'
import {skinLooks} from './materials.js'
import {cuts,groomDefaults} from './scalp.js'
import {lensControls,lensDefaults,mountLensPanel} from './optics/lens.js'
import {pupilChoices,opticalDefaults} from './optics/aperture.js'
export const behaviour={personality:'neutral',curiosity:.5,tension:.5,fatigue:.15,amplitude:1,
  blinkRate:1,blinkSpeed:1,saccadeSpeed:1,microGain:1,tremorGain:1,partials:.22,
  skew:1,vergence:1,contraction:.285,dilation:1.22,lightLevel:.45,near:0}
import {matchEye,reference515} from './framing.js'
export const profiles={
  Naturel:{...defaults,ridgeProjection:1,ridgeHeight:.3,spacing:56,canthusWrap:0,canthusTilt:0,opening:0,iris:5.54/(14.75+1.12*.89),pupil:.385,limbus:.52},
  Eliott:{...defaults,masculine:1,spacing:63,temple:.25,jaw:.37,chin:.1,zygoma:.18,arch:.32,bridge:.24,tip:.19,ala:.13,size:.07,opening:.1,depth:.19,iris:.414,pupil:.43,fullness:-.15},
  Nova:defaults,
  Nacre:{...defaults,spacing:62,temple:.25,jaw:-.58,chin:-.62,zygoma:.18,arch:-.48,bridge:-.35,tip:-.38,ala:-.5,size:.46,opening:.41,iris:.44,pupil:.4,fullness:.36},
  Silex:{...defaults,spacing:63,temple:.42,jaw:.54,chin:.34,zygoma:.6,arch:.55,bridge:.48,tip:.42,ala:.36,size:.16,opening:.13,depth:.38,iris:.402,pupil:.38,fullness:-.35}
}
const articulation=[
  ['smileStyle','Geste',{direct:'Sourire direct',held:'Sourire retenu'}],
  ['restraint','Retenue',0],['rollUpper','Enrouler le haut'],['rollLower','Enrouler le bas'],
  ['lipSeal','Pression',0],['lipTransfer','Transmission',0]
]
export const tabs={
  Forme:[
    ...vaultControls,...anchorControls,
    'Sujet',['subject','Modèle',{face:'Visage',cyclops:'Cyclope'}],
    'Enveloppe du cyclope',['podSurface','Surface',{original:'Surface sèche',tissue:'Tissu et bord humide · V6.22'}],['podWidth','Demi-largeur',23,38,.1],['podHeight','Demi-hauteur',19,33,.1],['podDepth','Profondeur',17,31,.1],['podFold','Pli palpébral',0,1.45],
    'Visage',['masculine','Base masculine',0],
    'Ossature',['spacing','Entraxe · mm',55,67,.1],['temple','Largeur des tempes'],['templeRound','Galbe des tempes',0,1.5],['jaw','Mandibule'],['chin','Menton'],
    'Pommettes',['templeBlend','Fondu vers les tempes',0,1.2,.01],['zygoma','Relief osseux'],['malarHeight','Hauteur · mm',-10,6,.1],['malarRound','Arrondi des joues',0,1.5],
    'Courbure latérale',['sideTurn','Courbure après l’œil',0,1.5],['turnStart','Départ · mm',-4,6,.1],['templeInset','Resserrement frontal',0,1.35],['faceOval','Ovale du visage',0,1.35],
    'Coin externe',['orbitalWall','Appui de l’orbite',0,1.25],['canthusWrap','Retour des paupières',0,1.25],['canthusTilt','Hauteur · mm',-1.5,2,.02],
    'Arcades',...glabellaControls,...ridgeControls,
    'Région orbitaire',['lidTransition','Raccord sous l’œil',0,1.35],['innerRim','Bord interne',0,1.35],['arch','Arcade'],['radixFlow','Raccord nez / arcade',0,1.6],['depth','Enfoncement'],['size','Taille des yeux',0,1.3],['opening','Ouverture',0,1.28],['fullness','Graisse malaire'],
    'Placement de la bouche',...mouthPositionControls,
    'Nez',...noseControls,
    'Oreilles',['earPlane','Recul du plan latéral',0,1.6],['earSize','Taille'],['earFlare','Décollement'],['earLobe','Lobule']
  ],
  Expression:[
    ...bilateralControls,...articulation,
    'Mouvements',['frown','Froncement',0],['lift','Sourcils',0],['cheek','Joues',0],['smile','Sourire',0],['part','Lèvres',0],['blink','Fermeture',0],
    'Tête et cou',['neckMode','Base du cou',{rigid:'Suit la tête',fixed:'Base fixe'}],
    ['headYaw','Tourner · °',-38,38,.5],['headPitch','Lever · °',-20,20,.5],['headRoll','Incliner · °',-20,20,.5],
    'Gonflement des joues',['puffL','Joue gauche',0,1,.01],['puffR','Joue droite',0,1,.01],
    'Bouche',['perioralMobility','Mobilité autour des lèvres',0,1.8,.01],['mouthWidth','Largeur'],['mouthCorners','Commissures'],['mouthCurve','Courbure'],['upperLip','Lèvre du haut'],['lowerLip','Lèvre du bas'],['mouthOpen','Ouverture centrale',0],
    ['cornerRoll','Arrondi des coins',0,1.4],['lipBalance','Équilibre du contact'],
    ['cupid','Arc de Cupidon'],['protrusion','Projection'],['smileBias','Asymétrie'],['smileEyes','Sourire des yeux',0,1.5],
    ['oralFinish','Matière lèvres et dents',{detail:'Étude 22',classic:'Étude 18'}],
    ['lipCover','Recouvrement · mm',-1,3.2,.02],['lipRake','Rotation des coins · °',-18,18,.5],['lipPitch','Pointe de profil',0,1.35,.01],
    ['lipFascia','Couplage des fascias',0,1.8],['lipWrap','Recul des commissures',0,1.4],['lipTension','Tension de l’orbiculaire',0,1.5],['lipGloss','Brillance des lèvres',0],['lipTexture','Relief des lèvres',0,1.6],['enamelShade','Ombre sur les dents',0],
    'Lèvre supérieure',...upperLipControls,
    'Lèvre inférieure',['lipBite','Mordiller',0,1,.01],...lowerLipControls,['lowerSpread','Étirement lèvre inf.',0,1.5],
    ...foldControls,...fatControls,
    'Philtrum · du nez aux lèvres',['philtrumDepth','Profondeur du creux'],['philtrumWidth','Largeur du sillon'],
    ['philtrumLength','Longueur du sillon'],['philtrumRidge','Relief des crêtes'],
    'Attaches et tissus',['modiolus','Attache latérale',0,1.6],['lipAnchor','Ancrage central',0,1.6],['lipRoll','Enroulement du bord',0,1.6],
    ['skinGlide','Lissage du mouvement',0,1.6],['skinViscosity','Retard de la peau',0,1.6],
    'Mâchoire et dents',['smileClose','Dents rapprochées au sourire',0,1,.01],['jawOpen','Ouverture mandibulaire',0],['chinLift','Menton · haut / bas'],['jawFollow','Suivi des lèvres',0,1.5],['jawSlide','Glissement',0,1.8],
    ['toothSize','Taille des dents avant',.82,1.12,.01],['toothLength','Longueur des incisives'],['toothVariation','Irrégularité des dents',0],
    'Cavité buccale',['tongueLift','Hauteur de la langue'],['tongueReach','Avancée de la langue'],
    ['tongueOut','Sortie de la langue',0],['tongueSide','Direction latérale'],['tongueUp','Courbure de la pointe'],['gumHeight','Hauteur des gencives'],['gumFullness','Volume des gencives'],['gumScallop','Relief entre les dents',0,1.6,.01],
    ['oralWet','Humidité interne',0,1.5],['oralBounce','Lumière indirecte',0,2.4],
    'Regard manuel',['x','Horizontal'],['y','Vertical'],['near','Proximité',0],
    'Lecture',['speed','Vitesse',.1,1.5,.05]
  ],
  Peau:[
    'Microrelief',['grain','Grain',0,2.7],['pores','Relief des pores',0,2.5],['poreSize','Taille des pores',.5,2],
    'Pigmentation',['skinTone','Teint','color'],
    'Lumière',['roughness','Rugosité',.3,.8],['azimuth','Lumière · °',-80,80,1]
  ],
  Optique:[
    ...lensControls,
    'Cornée',['corneaModel','Modèle',{study:'Étude 19',classic:'Étude 18'}],
    ['corneaRelief','Dôme 3D · Naturel',0,1],
    ['chamber','Profondeur de l’iris · mm',3,6,.05],['volume','Volume des fibres',0,2],
    ['environment','Studio HDR',0,2],
    'Coin interne',['tearFold','Repli conjonctival · Naturel',0,1],
    'Pupilles',['pupilShape','Forme',pupilChoices],['pupilOther','À droite',{linked:'Liée',...pupilChoices}],
    ['pupil','Pupille',.13,.85],['morph','Transformation',0],['pupilAngle','Rotation · °',-180,180,1],
    ['pupilX','Largeur',.25,2],['pupilY','Hauteur',.25,2],['pupilRound','Arrondi',0],
    ['pupilSoft','Flou du bord',0],['pupilNoise','Irrégularité',0],
    ['pupilOffsetX','Décalage X',-.5,.5],['pupilOffsetY','Décalage Y',-.5,.5],
    'Iris',['iris','Rayon de l’iris',.29,.71,.005],['irisTint','Teinte'],['melanin','Mélanine',0,1.5],['saturation','Saturation',0,1.5],['relief','Relief',0,2],
    'Limbe',['limbus','Anneau limbique',0],['limbusWidth','Largeur',.01,.4,.005],['limbusSoftness','Diffusion',0],
    'Sclère et reflets',['sclera','Blanc de l’œil',.25,1.5],['scleraTone','Tonalité'],['veins','Vaisseaux',0,2],
    ['glints','Reflets',0,3],['windowScale','Fenêtre',.15,2],['tearSpec','Humidité',0,3],
    'Studio',['azimuth','Lumière · °',-80,80,1]
  ],
  Cheveux:[
    'Chevelure',['hairColour','Couleur','color'],['hairDensity','Densité',0],['hairLength','Longueur · mm',2,62,1],
    ['hairLift','Volume',0],['hairSweep','Direction'],['hairWave','Ondulation',0],['hairLine','Implantation',-12,10,.5],
    'Sourcils',['browDensity','Densité',0,2],['browWidth','Largeur',.45,2],['browHeight','Hauteur · mm',-5,6,.1],['browArc','Courbure · mm',-4,5,.1],
    ['browRoot','Tête · hauteur en mm',-5,5,.1],['browInset','Vers le nez · mm',-4,5,.1],
    'Cils',['lashDensity','Densité',0,1.5],['lashLength','Longueur',.25,1.65],['lashCurl','Courbure',-.36,.55],
    ['lashFollow','Suivi vertical · Naturel',0,1.5]
  ],
  Présence:[
    'Regard autonome',['personality','Attitude',{neutral:'Neutre',curious:'Curieuse',charming:'Charmeuse',uncanny:'Étrange'}],
    ['curiosity','Curiosité',0],['tension','Tension',0],['fatigue','Fatigue',0],['amplitude','Amplitude',0,3],
    ['saccadeSpeed','Saccades',.05,3],['microGain','Micro-saccades',0,5],['tremorGain','Tremblement',0,10,.1],['vergence','Vergence',0,3],
    'Clignements',['blinkRate','Fréquence',0,4],['blinkSpeed','Vitesse',.1,3],['partials','Incomplets',0],['skew','Asymétrie',0,3],
    'Réflexe pupillaire',['lightLevel','Lumière perçue',0],['contraction','Contraction · s',.005,3,.005],['dilation','Dilatation · s',.01,5]
  ]
}
const controlsList=Object.values(tabs).flat().filter(Array.isArray).concat(benchControls)
// The legacy skin preset reader used slider bounds with a few exceptions.
// Keep that migration separate from current, intentionally extended files.
const legacyBounds={
  pupilAngle:[-1080,1080],pupilX:[.03,8],pupilY:[.03,8],
  iris:[.09,.9],pupil:[.01,.96],limbusWidth:[.001,.8],glints:[0,25],
  windowScale:[.01,4],tearSpec:[0,10],sclera:[0,8],veins:[0,6],scleraTone:[-2,2],
  amplitude:[0,6],blinkRate:[0,10],blinkSpeed:[.05,5],saccadeSpeed:[.05,6],
  microGain:[0,25],tremorGain:[0,150],skew:[0,6],vergence:[0,6],
  contraction:[.005,10],dilation:[.005,15]
}
// Sliders provide the normal working range. Only the mechanism, the camera
// projection and time budgets impose limits on manual character values.
// The cheek cache stores one slice per 10 ms and Presence steps at fixed Hz.
const mechanism=new Set(benchControls.map(([key])=>key))
const limits={
  lashFollow:[0,2],
  corneaRelief:[0,1.25],
  speed:[.001,100],focal:[.01,179.99],
  smileDelay:[-30000,30000],smileRelease:[-30000,30000]
}
function domain(key,min,max){
  return mechanism.has(key)?[min,max]:limits[key]
}
const constrain=(v,bounds)=>bounds?Math.max(bounds[0],Math.min(bounds[1],v)):v
const skinKeys=Object.keys(skinLooks.Naturelle)
export const readCharacter=values=>readSettings(values,true)
export function readSettings(values,extended=false){
  if(!values||typeof values!=='object')throw new Error('Données absentes')
  const parsed={}
  for(const [key,,min=-1,max=1] of controlsList){
    if(!Object.hasOwn(values,key))continue
    const value=values[key]
    if(min==='color'){
      if(typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value))parsed[key]=value
    }else if(typeof min==='object'){
      if(typeof value==='string'&&Object.hasOwn(min,value))parsed[key]=value
    }else if(Number.isFinite(value)){
      const bounds=extended?domain(key,min,max):legacyBounds[key]??[min,max]
      parsed[key]=constrain(value,bounds)
    }
  }
  if(!Object.keys(parsed).length)throw new Error('Aucun réglage V6 reconnu')
  return parsed
}
export const eliottHair={...cuts.Court,browWidth:1.42,browDensity:1.5,browHeight:-1.3,browArc:-1.5,lashLength:.81}
export function panel(lab){
  const {c,refresh,setView,controls,engine}=lab
  const $=id=>document.getElementById(id)
  const query=selector=>Array.from(document.querySelectorAll(selector))
  const initial={...c}
  const solo=document.createElement('button')
  solo.textContent='Cyclope'
  solo.id='cyclops'
  solo.title='Basculer entre le visage complet et un œil autonome'
  solo.style.cssText='font-size:12px;padding:8px 10px;margin-left:auto;background:#292a2d'
  const title=document.querySelector('aside .title')
  const compact=matchMedia('(max-height:740px), (max-width:760px) and (orientation:portrait)')
  function fitTitle(){title.style.cssText=compact.matches?'display:none':'display:flex;align-items:baseline'}
  compact.addEventListener('change',fitTitle);fitTitle()
  title.append(solo)
  solo.onclick=()=>enter('subject',c.subject==='cyclops'?'face':'cyclops')
  let axis='x',inBench=false,inVault=false,inAnchors=false,unmount,muscles,mechanics
  let style='Naturel',tab='Forme',lastView='0',pending=false,blinkId=0
  const key='eyeseeyou-v8.personnage.1'
  const documentData=(file=false)=>({format:'EyeSeeYou-V6',style,naturalEye:!!c.originEye,values:readCharacter(c),
    ...(file?{sculpture515:lab.closeup?.sculpture.values()}:{} )})
  function save(){
    try{localStorage.setItem(key,JSON.stringify(documentData()))}catch{}
    // A linked preview is an entry point. Reloading after an edit should
    // not re-apply the preset over the user's saved character.
    if(location.search.includes('lab=portrait')||location.search.includes('lab=relief')||location.search.includes('lab=held')||location.search.includes('profile=')||location.search.includes('cyclops')||location.search.includes('lab=smile')||location.search.includes('lab=optique')||location.search.includes('lab=nose')){
      const url=new URL(location.href)
      url.searchParams.delete('profile')
      if(url.searchParams.get('lab')==='relief'&&['morsure','cou','joues'].includes(url.searchParams.get('zone'))){
        url.searchParams.delete('zone')
        url.searchParams.delete('lab')
      }
      url.searchParams.delete('bokeh')
      if(url.searchParams.get('zone')==='crane')url.searchParams.delete('voute')
      if(url.searchParams.get('lab')==='nose'){
        url.searchParams.delete('material');url.searchParams.delete('nose');url.searchParams.delete('lab');url.searchParams.delete('view')
      }
      if(url.searchParams.get('lab')==='smile'){
        url.searchParams.delete('inspect')
        url.searchParams.delete('play')
        url.searchParams.delete('pose')
        url.searchParams.delete('nuance')
        url.searchParams.delete('view')
      }
      if(['cyclops','smile','held','portrait'].includes(url.searchParams.get('lab')))url.searchParams.delete('lab')
      try{history.replaceState(null,'',url)}catch{}
    }
  }
  function load(data){
    if(data?.format!=='EyeSeeYou-V6')throw new Error('Fichier incompatible avec la V6')
    const parsed=readCharacter(data.values)
    style=Object.hasOwn(profiles,data.style)?data.style:''
    lab.handles?.disable()
    const natural=data.naturalEye===true
    Object.assign(c,initial,parsed,{originEye:natural,referenceLight:natural?reference515.elevation:undefined})
  }
  function profile(name){
    const natural=name==='Naturel'
    // Keep an explicit opt-in character for the wider 3D views. Changing
    // presets never adjusts the active smile or the expression controls.
    if(natural||c.originEye){
      const picks=matchEye()
      for(const k of ['irisTint','melanin','saturation','relief','sclera','scleraTone','veins','environment','volume','chamber','glints','tearSpec','windowScale','azimuth','pores','grain','roughness']){
        c[k]=natural?picks[k]:initial[k]
      }
    }
    c.originEye=natural
    c.referenceLight=natural?reference515.elevation:undefined
    style=name
    for(const [k,v] of Object.entries(profiles[name]))if(!(k in neutral)&&!['x','y'].includes(k))c[k]=v
    Object.assign(c,groomDefaults,name==='Eliott'?eliottHair:{})
    if(natural)Object.assign(c,{browDensity:reference515.browHair,lashLength:1,lashCurl:0,lashFollow:1,corneaRelief:1,tearFold:1})
    if(name==='Eliott'&&c.mode==='clay'&&!lab.handles?.active)c.mode='skin'
  }
  try{
    const saved=localStorage.getItem(key)
    if(saved)load(JSON.parse(saved))
    // Imports are explicit. Never overwrite or activate a stored V6 draft on first launch.
  }catch{}
  const values={}
  const schedule=()=>{
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{pending=false;refresh({})})
  }
  function mark(kind,value){
    for(const el of query('[data-'+kind.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+']')){
      const on=el.dataset[kind]===value
      el.classList.toggle('active',on)
      el.setAttribute('aria-pressed',String(on))
    }
  }
  function fill(el){
    const t=(Number(el.value)-el.min)/(el.max-el.min)
    el.style.setProperty('--pos',(100*t)+'%')
  }
  lab.toggleNeck=()=>enter('neckMode',c.neckMode==='fixed'?'rigid':'fixed')
  lab.syncClay=()=>{
    const active=c.mode==='clay'&&!c.strainMap&&!c.slipMap
    $('clayOptions').hidden=!active
    $('clayBrows').hidden=c.subject==='cyclops'
    $('clayEyes').setAttribute('aria-pressed',String(lab.clayColor.eyes))
    $('clayBrows').setAttribute('aria-pressed',String(lab.clayColor.brows))
    lab.mirror?.syncClay(active)
  }
  lab.toggleClay=key=>{
    lab.clayColor[key]=!lab.clayColor[key]
    lab.syncClay()
    refresh({})
  }
  $('clayEyes').onclick=()=>lab.toggleClay('eyes')
  $('clayBrows').onclick=()=>lab.toggleClay('brows')
  function sync(){
    lab.syncClay()
    lab.lensPanel?.sync()
    mechanics?.sync(lastView)
    muscles?.sync()
    if(muscles){
      unmount?.sync()
      values.restraint.range.parentElement.hidden=c.smileStyle!=='held'
    }
    for(const [k,{range,updateNumber}] of Object.entries(values)){
      // The browser clips and rounds the thumb, never the saved value.
      range.value=c[k]
      if(!updateNumber)continue
      fill(range)
      updateNumber()
    }
    for(const [key,value] of Object.entries({style,view:lastView==='otherEar'?'ear':lastView,mode:c.mode,tab}))mark(key,value)
    if(inVault){
      mark('vaultView',lastView)
      mark('vaultLook',Object.keys(vaultLooks).find(id=>Object.keys(vaultDefaults).every(k=>k==='vaultLink'||vaultLooks[id][k]===c[k])))
    }
    if(tab==='Forme')mark('noseView',lastView)
    if(tab==='Forme')mark('nose',Object.keys(noses).find(id=>noseControls.every(([k])=>noses[id][k]===c[k])))
    if(tab==='Peau')mark('finish',Object.keys(skinLooks).find(id=>skinKeys.every(k=>skinLooks[id][k]===c[k])))
    if(tab==='Cheveux')mark('cut',Object.keys(cuts).find(id=>Object.entries(cuts[id]).every(([k,v])=>v===c[k])))
    const single=c.subject==='cyclops'
    if($('mouthView'))$('mouthView').textContent=(lastView==='mouth'||c.mode==='oral')?'Portrait':'Gros plan'
    for(const toggle of query('[data-interior]')){
      toggle.textContent=c.mode==='oral'?'Avec la peau':'Intérieur'
      toggle.setAttribute('aria-pressed',String(c.mode==='oral'))
    }
    $('mirrorToggle').disabled=single
    $('cameraToggle').disabled=single
    solo.textContent=single?'Visage complet':'Cyclope'
    solo.style.color=single?'#f4c597':''
    solo.setAttribute('aria-pressed',String(single))
    for(const node of query('[data-mode], [data-view="ear"]')){
      node.hidden=single&&!['skin','clay'].includes(node.dataset.mode)
    }
    $('cut').value=c.cut;fill($('cut'))
    $('reveal').hidden=c.mode!=='split'
    $('play').classList.toggle('active',c.motion)
    $('play').textContent=c.motion?'Figer le regard':'Animer le regard'
    for(const id of ['step','blink','play'])$(id).disabled=inAnchors
    $('state').textContent=inAnchors?'Pose neutre':c.motion?'Autonome':'Pose fixe'
  }
  lab.identityPanel={get style(){return style},sync(name){style=name;sync()}}
  function enter(k,v){
    if(v===undefined)return sync()
    if((lab.smilePhase===1||lab.smilePhase===0)&&k!=='speed')unmount?.reset?.()
    c[k]=v
    const paired=lab.anchorEditor?.paired(k)
    if(paired)c[paired]=v
    if(k==='subject'){
      lastView='0'
      c.strainMap=false;c.slipMap=false;c.bypassFat=false;c.bypassTissue=false
      if(c.subject==='cyclops')c.mode='skin'
      save();refresh({});build()
      return
    }
    if(k.endsWith('Manual'))c[k.replace('Manual','Drive')]='manual'
    if(k==='skinTone'||skinKeys.includes(k)||k in groomDefaults||(k in opticalDefaults&&!(k in lensDefaults))||['iris','limbus','pupil','oralFinish','lipGloss','lipTexture','enamelShade'].includes(k)){
      if(c.mode==='oral'){lastView='mouth';setView(lastView)}
      c.mode='skin'
    }
    if(['x','y','near','blink'].includes(k)){
      c.motion=false
      blinkId++
    }
    if(k in defaults&&!articulation.some(([id])=>id===k)&&!(k in neutral)&&!isBilateral(k)&&!['x','y'].includes(k))style=''
    save();sync();schedule()
  }
  function slider([k,title,min=-1,max=1,step=.01]){
    const row=document.createElement('label')
    const name=document.createElement('span')
    name.textContent=title
    if(min==='color'||typeof min==='object'){
      const input=document.createElement(min==='color'?'input':'select')
      input.id='choice-'+k
      if(min==='color')input.type='color'
      else for(const [value,text] of Object.entries(min))input.add(new Option(text,value))
      input.oninput=()=>enter(k,input.value)
      row.className='choice'
      row.append(name,input)
      values[k]={range:input}
      return row
    }
    const range=document.createElement('input'),num=document.createElement('input')
    const bounds=domain(k,min,max)
    Object.assign(range,{type:'range',min,max,step,id:'range-'+k})
    Object.assign(num,{type:'number',step:'any',id:'num-'+k})
    range.setAttribute('aria-label',title)
    num.setAttribute('aria-label',title+' · valeur')
    row.htmlFor=range.id
    row.append(name,range,num)
    if(bounds)[num.min,num.max]=bounds
    const hint=bounds?'Saisie de '+bounds[0]+' à '+bounds[1]:'Saisie libre au-delà du curseur'
    function updateNumber(){
      if(k==='grain'){
        const label=c.originEye&&c.subject!=='cyclops'?'Gain de peau':title
        if(name.textContent!==label){
          name.textContent=label
          range.setAttribute('aria-label',label)
          num.setAttribute('aria-label',label+' · valeur')
        }
      }
      const v=c[k],outside=v<min||v>max
      if(document.activeElement!==num)num.value=String(v)
      num.style.color=outside?'var(--accent)':''
      num.title=outside?v+' · Hors curseur ('+min+' à '+max+')':hint
      // Give long values more room without pushing either half offscreen.
      const half=row.classList.contains('half')
      const width=Math.min(half?78:99,Math.max(half?49:60,10+7*num.value.length))+'px'
      const track='minmax(0,1fr)'
      row.style.gridTemplateColumns=half
        ?row.matches(':first-of-type')?width+' '+track:track+' '+width
        :'minmax(96px,1.3fr) '+track+' '+width
    }
    function input(v){
      if(Number.isFinite(v))enter(k,constrain(v,bounds))
    }
    range.oninput=()=>input(range.valueAsNumber)
    // Commit once, after the whole decimal or exponent has been entered.
    // On blur an empty or malformed field falls back to the last saved value.
    num.onchange=()=>input(num.valueAsNumber)
    num.onblur=updateNumber
    num.onkeydown=e=>{
      if(e.key==='Escape'){num.value=String(c[k]);num.blur()}
      else if(e.key==='Enter')num.blur()
      else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault()
        const base=Number.isFinite(num.valueAsNumber)?num.valueAsNumber:c[k]
        const v=Number((base+(e.key==='ArrowUp'?step:-step)).toPrecision(15))
        if(Number.isFinite(v)){
          input(v)
          num.value=String(c[k])
        }
      }
    }
    row.ondblclick=e=>{if(e.target!==num)input(initial[k])}
    values[k]={range,updateNumber}
    return row
  }
  function chooseSmile(id){
    if(id==='swap')swapSmile(c)
    else{
      if(!c.smile)Object.assign(c,frankSmile)
      Object.assign(c,muscleLooks[id],{smileBias:0})
    }
    if(lab.smilePhase===1||lab.smilePhase===0)unmount?.reset()
    save();sync();schedule()
  }
  let comparing=null
  function stopComparison(){
    if(!comparing)return
    comparing.setAttribute('aria-pressed','false')
    comparing=null
    lab.compareSide()
  }
  function sideComparison(id,version,title){
    const button=document.createElement('button')
    button.id=id
    button.textContent='Étude '+version
    button.title=title
    const press=()=>{
      if(comparing===button)return
      stopComparison()
      comparing=button
      button.setAttribute('aria-pressed','true')
      lab.compareSide(version)
    }
    const release=()=>{if(comparing===button)stopComparison()}
    button.setAttribute('aria-pressed','false')
    button.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      button.setPointerCapture(e.pointerId)
      press()
    }
    button.onpointerup=button.onlostpointercapture=button.onpointercancel=button.onblur=release
    button.oncontextmenu=e=>e.preventDefault()
    button.onkeydown=e=>{
      if(e.code==='Space'||e.code==='Enter'){e.preventDefault();press()}
    }
    button.onkeyup=e=>{if(e.code==='Space'||e.code==='Enter')release()}
    return button
  }
  window.addEventListener('blur',stopComparison)
  function build(){
    stopComparison()
    if(lab.anchorEditor){
      lab.anchorEditor.dispose()
      lab.anchorEditor=null
      schedule()
    }
    unmount?.();unmount=null;muscles=null;mechanics=null
    const list=$('controls')
    list.replaceChildren()
    lab.handles?.attach(list)
    for(const key of Object.keys(values))delete values[key]
    lab.lensPanel?.dispose();lab.lensPanel=null
    lab.readVault=null
    if(tab!=='Forme'||c.subject==='cyclops')inVault=inAnchors=false
    else{
      vaultSwitch(list,inAnchors?'pins':inVault,active=>{
        inVault=active===true
        inAnchors=active==='pins'
        lab.inspectCorner=false
        lastView=inVault?'vault-profil':'0'
        build()
        setView(inVault?lastView:0,inAnchors?'eyes':1)
      })
      if(inAnchors){
        blinkId++
        if(lab.handles.active)lab.handles.disable()
        if(!['skin','clay'].includes(c.mode))c.mode='clay'
        lab.anchorEditor=mountAnchors(lab,list,slider,patch=>{
          Object.assign(c,patch)
          style='';save();sync();schedule()
        })
        list.scrollTop=0;sync();refresh({})
        return
      }
      if(inVault){
        mountVault(lab,list,slider,sideComparison,look=>{
          Object.assign(c,look,{vaultLink:c.vaultLink})
          style='';save();sync();schedule()
        },id=>{lastView=id;setView(id);sync()},tabs.Forme.filter(item=>['temple','spacing'].includes(item[0])))
        list.scrollTop=0;sync()
        return
      }
    }
    if(tab==='Peau'||(tab==='Cheveux'&&c.subject!=='cyclops')){
      const bar=document.createElement('div')
      bar.className='row poses'
      for(const [name,look] of Object.entries(tab==='Peau'?skinLooks:cuts)){
        const button=document.createElement('button')
        button.textContent=button.dataset[tab==='Peau'?'finish':'cut']=name
        button.onclick=()=>{
          Object.assign(c,look,{mode:'skin'})
          save();sync();schedule()
        }
        bar.append(button)
      }
      list.append(bar)
    }
    if(tab==='Expression'&&c.subject!=='cyclops'){
      const bar=document.createElement('div')
      bar.className='row poses'
      bar.classList.add('expressions')
      for(const [label,pose] of [['Repos',{}],['Soucieux',{frown:.8,part:.08}],['Sourire',{smile:.54,cheek:.06,part:.06}],['Franc',frankSmile],['Large',broadSmile],['Éclat',brightSmile],['Micro',microSmile]]){
        const button=document.createElement('button')
        button.textContent=label
        button.onclick=()=>{
          unmount?.reset?.()
          if(lab.handles.active)lab.handles.setPose({})
          Object.assign(c,neutral,{mouthOpen:0},pose)
          save();sync();schedule()
        }
        bar.append(button)
      }
      const speech=document.createElement('a')
      speech.href='?lab=parole'
      speech.textContent='Tester la parole et les lèvres ↗'
      speech.className='openSpeech'
      speech.target='_blank';speech.rel='noopener'
      list.append(bar,speech)
      const dynamics=document.createElement('section')
      dynamics.className='lipDynamics'
      const [style,intensity,...manual]=articulation
      const adjust=document.createElement('details')
      adjust.id='lipDynamics'
      adjust.innerHTML='<summary>Enroulement et pression</summary><p>En manuel, une valeur positive rentre la lèvre, une valeur négative la déroule. La transmission répartit l’effort vers les joues, les ailes du nez et le menton.</p>'
      adjust.append(...manual.map(slider))
      dynamics.append(slider(style),slider(intensity))
      list.append(dynamics)
      muscles=mountSmilePanel(c,slider,chooseSmile,t=>unmount.seek(t))
      unmount=mountSmilePlayer(lab,list,muscles.time)
      mechanics=mountMechanics(lab,slider,view=>{lastView=view;setView(view);sync()},sync,t=>unmount.seek(t))
      list.append(adjust,mechanics.fat,mechanics.root,muscles.root)
    }
    if(tab==='Présence'){
      const bar=document.createElement('div')
      bar.className='row poses'
      for(const label of ['Personnalité','EyeMech']){
        const button=document.createElement('button')
        button.textContent=button.dataset.device=label
        button.classList.toggle('active',inBench===(label==='EyeMech'))
        button.onclick=()=>{inBench=label==='EyeMech';build()}
        bar.append(button)
      }
      list.append(bar)
      if(inBench){
        unmount=mountBench(lab,list,id=>{axis=id;build()},axis,slider,download)
        list.scrollTop=0;sync()
        return
      }
    }
    if(tab==='Présence'||tab==='Optique'){
      const note=document.createElement('p')
      note.textContent=tab==='Présence'?'Active « Animer le regard » pour voir ces réglages en mouvement.':'Saisis directement une valeur pour dépasser le curseur. Les valeurs hors plage apparaissent en doré.'
      list.append(note)
    }
    let skip=false
    const single=c.subject==='cyclops'
    for(const part of tabs[tab]){
      if(tab==='Forme'&&(vaultControls.includes(part)||anchorControls.includes(part)))continue
      if(typeof part==='string'){
        skip=single?['Visage','Ossature','Pommettes','Courbure latérale','Coin externe','Arcades','Placement de la bouche','Nez','Oreilles','Chevelure','Sourcils','Tête et cou','Gonflement des joues','Bouche','Lèvre supérieure','Lèvre inférieure','Philtrum · du nez aux lèvres','Attaches et tissus','Mâchoire et dents','Cavité buccale'].includes(part):part==='Enveloppe du cyclope'
      }
      if(Array.isArray(part)&&(articulation.includes(part)||fatControls.includes(part)||foldControls.includes(part)||isBilateral(part[0])||part[0]==='smile'))continue
      if(skip||single&&Array.isArray(part)&&['pupilOther','part','fullness','arch','depth','smile','frown','lift'].includes(part[0]))continue
      if(typeof part==='string'){
        const h=document.createElement('h3')
        h.textContent=part;list.append(h)
        if(part==='Caméra · focale')lab.lensPanel=mountLensPanel(lab,list,patch=>{
          Object.assign(c,patch);save();sync();schedule()
        })
        if(part==='Tête et cou'){
          const row=document.createElement('div')
          row.className='row poses'
          for(const [label,headYaw,headPitch,headRoll] of [['Gauche',-28,0,0],['Face',0,0,0],['Droite',28,0,0],['Incliner',0,0,13]]){
            const b=document.createElement('button')
            b.textContent=label
            b.onclick=()=>{Object.assign(c,{headYaw,headPitch,headRoll});save();sync();schedule()}
            row.append(b)
          }
          list.append(row)
        }
        if(part==='Arcades'||part==='Gonflement des joues'){
          const row=document.createElement('div')
          row.className='row poses'
          if(part==='Arcades'){
            for(const [label,angle] of [['Face',0],['Trois quarts',-36],['Profil',-90]]){
              const b=document.createElement('button')
              b.textContent=label
              b.onclick=()=>{lastView='';setView(angle,'brow');sync()}
              row.append(b)
            }
          }else{
            for(const [label,puffL,puffR] of [['Gauche',1,0],['Les deux',1,1],['Droite',0,1],['Relâcher',0,0]]){
              const b=document.createElement('button')
              b.textContent=label
              b.onclick=()=>{Object.assign(c,{puffL,puffR});save();sync();schedule()}
              row.append(b)
            }
          }
          list.append(row)
        }
        if(part==='Nez'){
          const presets=document.createElement('div')
          presets.className='nose-grid'
          for(const [name,settings] of Object.entries(noses)){
            const button=document.createElement('button')
            button.dataset.nose=button.textContent=name
            button.onclick=()=>{
              Object.assign(c,settings)
              style='';save();sync();schedule()
            }
            presets.append(button)
          }
          list.append(presets)
          const angles=document.createElement('div')
          angles.className='nose-views'
          for(const [id,label] of [['nose','Face'],['noseAngle','Trois quarts'],['noseSide','Profil'],['noseBelow','Dessous']]){
            const button=document.createElement('button')
            button.textContent=label
            button.dataset.noseView=id
            button.onclick=()=>{lastView=id;setView(id);sync()}
            angles.append(button)
          }
          list.append(angles)
        }
        if(part==='Bouche'&&!single){
          const side=document.createElement('button')
          side.id='mouthSide'
          side.textContent='Profil du sourire'
          side.onclick=()=>{
            if(!['skin','clay'].includes(c.mode))refresh({mode:'skin'})
            lastView='mouthSide'
            setView(lastView)
            sync()
          }
          h.append(side)
        }
        if(part==='Mouvements'&&!single){
          const close=document.createElement('button')
          close.id='mouthView'
          close.textContent='Gros plan'
          close.onclick=()=>{
            lastView=(lastView==='mouth'||c.mode==='oral')?'0':'mouth'
            if(!['skin','clay'].includes(c.mode))refresh({mode:'skin'})
            setView(lastView==='mouth'?lastView:0)
            sync()
          }
          h.append(close)
        }
        if(!single&&(part==='Mouvements'||part==='Cavité buccale')){
          const inside=document.createElement('button')
          inside.id=part==='Mouvements'?'oralView':'tissueView'
          inside.dataset.interior=''
          inside.onclick=()=>{
            const internal=c.mode!=='oral'
            lastView=internal?'oral':'mouth'
            refresh({mode:internal?'oral':'skin'})
            setView(lastView)
            sync()
          }
          h.append(inside)
        }
      }else{
        list.append(slider(part))
        if(part[0]==='faceOval'||part[0]==='canthusTilt'){
          const bar=document.createElement('div')
          bar.className='side-preview'
          const text=document.createElement('span')
          text.textContent='Maintenir pour comparer'
          if(part[0]==='canthusTilt')bar.append(text,sideComparison('beforeCanthus','15','Sans appui ni retour des paupières ni correction de hauteur'))
          else bar.append(text,sideComparison('beforeInset','14','Sans resserrement ni correction de l’ovale'),
            sideComparison('beforeTurn','13.3','Sans resserrement, ovale ou courbure latérale'))
          list.append(bar)
        }
      }
    }
    list.scrollTop=0;sync()
  }
  for(const el of query('[data-tab]'))el.onclick=()=>{
    tab=el.dataset.tab
    if(tab!=='Expression'&&(c.bypassTissue||c.strainMap||c.slipMap||c.bypassFat)){c.bypassTissue=false;c.strainMap=false;c.slipMap=false;c.bypassFat=false;schedule()}
    if(c.mode==='oral'&&tab!=='Expression'){
      lastView='mouth'
      refresh({mode:'skin'})
      setView(lastView)
    }
    if(['Cheveux','Peau','Optique'].includes(tab)){c.mode='skin';schedule()}
    build()
  }
  for(const el of query('[data-style]'))el.onclick=()=>{
    unmount?.reset?.()
    if(lab.handles.active)lab.handles.setPose({})
    const keep=Object.fromEntries(bilateralControls.map(([k])=>[k,c[k]]))
    // Audition a facial identity under the same vault without losing edits.
    if(inVault){
      for(const k of Object.keys(vaultDefaults))keep[k]=c[k]
      keep.mode=c.mode
    }
    profile(el.dataset.style)
    Object.assign(c,keep)
    save();sync();schedule()
  }
  for(const el of query('[data-mode]'))el.onclick=()=>{
    lab.inspectCorner=false
    if(c.mode==='oral'){lastView='mouth';setView(lastView)}
    c.strainMap=false;c.slipMap=false;c.mode=el.dataset.mode
    if(inAnchors&&!['skin','clay'].includes(c.mode)){inAnchors=false;build()}
    sync();schedule()
  }
  for(const el of query('[data-view]'))el.onclick=()=>{
    if(c.mode==='oral')refresh({mode:'skin'})
    lastView=lastView==='ear'&&el.dataset.view==='ear'?'otherEar':el.dataset.view
    if(lastView==='ear'||lastView==='otherEar'){
      if(!['skin','clay'].includes(c.mode))refresh({mode:'clay'})
      inAnchors=inVault=false;tab='Forme'
      build()
      $('controls').scrollTop=$('controls').scrollHeight
      setView(lastView)
    }else if(inVault&&['0','34','87'].includes(lastView)&&!document.body.classList.contains('mirroring')){
      lastView='vault-'+({0:'face',34:'angle',87:'profil'})[lastView]
      setView(lastView)
    }else if(document.body.classList.contains('mirroring')&&$('mirrorZoom').getAttribute('aria-pressed')==='true'){
      setView(Number(lastView),lab.mirror.zoom)
    }else if(lastView==='eye')setView(0,2.38)
    else setView(Number(lastView))
    sync()
  }
  controls.addEventListener('start',()=>{lastView='';mark('view','');mark('noseView','');mark('vaultView','')})
  $('cut').oninput=e=>{c.cut=e.target.valueAsNumber;fill(e.target);schedule()}
  $('reset').onclick=()=>{
    blinkId++
    lab.handles.disable()
    inAnchors=inVault=false;lastView='0'
    Object.assign(c,initial)
    profile('Naturel')
    lab.closeup?.resetSculpture()
    engine.reset();refresh({mode:'skin',motion:false});save();setView(0);build()
  }
  $('focus').onclick=()=>document.body.classList.toggle('focus')
  $('credits').onclick=()=>document.querySelector('dialog').showModal()
  $('step').onclick=()=>{blinkId++;c.blink=0;lab.advance();sync()}
  const portrait=mountPortrait(lab,patch=>{
    inAnchors=inVault=false;style='';tab='Forme';lastView='0'
    unmount?.reset?.()
    refresh({...patch,originEye:false,referenceLight:undefined,subject:'face',mode:c.mode==='skin'?'skin':'clay',strainMap:false,slipMap:false})
    setView(0);save();build()
  })
  $('portrait').onclick=$('portraitImport').onclick=()=>{blinkId++;portrait.open()}
  $('files').onclick=()=>{$('fileStatus').textContent='';$('config').showModal()}
  $('export').onclick=()=>download(documentData(true),'EyeSeeYou-'+(style||'personnage')+'.json')
  function download(data,filename){
    const a=document.createElement('a')
    a.download=filename
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  $('import').onclick=()=>$('upload').click()
  $('upload').onchange=async e=>{
    const f=e.target.files[0]
    if(!f)return
    try{
      if(f.size>100000)throw new Error('Fichier trop volumineux')
      const data=JSON.parse(await f.text())
      load(data)
      lab.closeup?.sculpture.import(data.sculpture515)
      blinkId++
      engine.reset()
      refresh({mode:'skin'})
      save();build();$('config').close()
    }catch{$('fileStatus').textContent='Impossible de lire ce personnage. Choisis une fiche JSON EyeSeeYou V6.'}
    finally{e.target.value=''}
  }
  $('play').onclick=()=>{
    blinkId++
    c.blink=0
    if(c.motion){
      c.x=lab.frame.x;c.y=lab.frame.y
    }else if(c.mode==='skull'||c.mode==='clay')c.mode='skin'
    c.motion=!c.motion
    sync();schedule()
  }
  $('blink').onclick=()=>{
    if(c.mode==='skull')c.mode='skin'
    sync();schedule()
    if(c.motion){engine.blink();return}
    const start=performance.now(),id=++blinkId,b=c.blink
    function step(now){
      if(id!==blinkId)return
      const t=(now-start)*c.speed
      const f=t<96?t/96:t<130?1:Math.max(0,1-(t-130)/165)
      refresh({blink:b+(1-b)*(.5-.5*Math.cos(Math.PI*f))})
      if(t<295)requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  $('record').onclick=()=>{
    lab.draw()
    const a=document.createElement('a')
    a.download='EyeSeeYou-V8-'+c.mode+'.png'
    a.href=lab.canvas.toDataURL()
    a.click()
  }
  document.addEventListener('keydown',e=>{
    if(document.body.classList.contains('mirroring'))return
    if(e.target.matches('input,select')||document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return
    if(e.target.matches('button')&&e.code==='Space')return
    if(e.code==='Space'){
      e.preventDefault()
      $(lab.home&&lab.quickViews.current?'autoGaze':'play').click()
    }
    if(e.code==='KeyH')$('focus').click()
  })
  lab.handles=mountHandles(lab,()=>{
    blinkId++
    unmount?.reset?.()
    Object.assign(c,{motion:false,mode:'clay',strainMap:false,slipMap:false})
    tab='Expression'
    lastView='0'
    build()
  },()=>{
    if(!['0','34','87'].includes(lastView))lastView='0'
    setView(Number(lastView))
    sync()
  })
  lab.stopGesture=()=>{
    lab.lensPanel?.cancel()
    unmount?.reset?.()
    if(inAnchors){inAnchors=false;build();refresh({})}
  }
  const params=new URLSearchParams(location.search)
  const preset=params.get('profile')??(params.has('ref')?'Nova':!localCharacter()?'Naturel':null)
  function localCharacter(){
    try{return !!localStorage.getItem(key)}catch{return false}
  }
  if(Object.hasOwn(profiles,preset)){
    profile(preset)
    c.subject='face'
    c.mode='skin'
  }
  // Optional close-up preview. Keep the iris inside the sharp depth band
  // while the eyelids travel. The ordinary profile and saved lens stay intact.
  if(preset==='Naturel'&&params.has('frame')&&!params.has('lab')&&params.get('bokeh')==='1'){
    Object.assign(c,{bokeh:.6,fStop:5.6,focusTarget:'right',focusBand:4.8,focusOffset:.25,bokehLimit:6})
  }
  if(params.get('lab')==='nose'){
    tab='Forme'
    Object.assign(c,neutral,{subject:'face',mode:params.get('material')==='clay'?'clay':'skin',motion:false,mouthOpen:0})
    const noseId=params.get('nose')
    if(Object.hasOwn(noses,noseId)){Object.assign(c,noses[noseId]);style=''}
  }
  if(params.get('lab')==='cyclops')c.subject='cyclops'
  if(params.get('lab')==='held'||params.get('lab')==='mirror'){
    tab='Expression'
    Object.assign(c,{subject:'face',mode:'clay',motion:false})
    if(params.get('lab')==='held')Object.assign(c,neutral,heldSmile)
  }
  if(params.get('lab')==='rig')c.subject='face'
  if(params.get('lab')==='smile'){
    tab='Expression'
    const interior=params.get('view')==='oral'
    const pose=interior||params.get('pose')==='large'?{...broadSmile,jawOpen:interior ? .45 : 0}:params.get('pose')==='micro'?microSmile:frankSmile
    Object.assign(c,neutral,pose,{subject:'face',mode:'skin',motion:false})
    if(params.get('pose')==='eclat')Object.assign(c,brightSmile,{jawOpen:0})
    const nuance=params.get('nuance')
    if(Object.hasOwn(muscleLooks,nuance))Object.assign(c,muscleLooks[nuance],{smileBias:0})
    setView(0)
  }
  if((c.hairDensity>0||c.subject==='cyclops')&&!['nose','held','mirror'].includes(params.get('lab'))){c.mode='skin';setView(0)}
  refresh({})
  if(params.get('lab')==='mech'){tab='Présence';inBench=true;refresh({mode:'skin'})}
  if(params.get('lab')==='optique'){
    tab='Optique'
    refresh({subject:'face',mode:'skin',motion:false,...(params.get('bokeh')==='1'?{bokeh:1,focusTarget:'right',fStop:2.8}:{})})
    if(params.get('view')==='iris'){lastView='';setView(0,'iris')}
    else{lastView='34';setView(34,'portrait')}
  }
  if(params.get('lab')==='cyclops'&&params.get('view')==='eye'){
    lastView='eye'
    setView(0,2.38)
  }
  if(params.get('lab')==='skin'){
    tab='Peau'
    refresh({mode:'skin'})
    if(params.get('view')==='eye'){lastView='eye';setView(0,2.38)}
  }
  const inspect=params.get('lab')==='relief'&&({
    pommettes:['Forme','zygoma'],ancrages:['Forme','eyeTiltL'],interne:['Forme','innerRim'],arcades:['Forme','glabellaProjection'],crane:['Forme','vaultSize'],coin:['Forme','orbitalWall'],arcade:['Forme','radixFlow'],tempes:['Forme','earPlane'],courbure:['Forme','sideTurn'],largeur:['Forme','templeInset'],sourcils:['Cheveux','browRoot'],
    cou:['Expression','neckMode'],morsure:['Expression','lipBite'],joues:['Expression','puffL'],levres:['Expression','upperSeat'],bas:['Expression','lowerSeat'],
    philtrum:['Expression','philtrumDepth']
  })[params.get('zone')??'arcade']
  if(Array.isArray(inspect)){
    tab=inspect[0]
    lab.inspectCorner=inspect[1]==='orbitalWall'&&!params.has('material')
    inVault=inspect[1]==='vaultSize'
    inAnchors=inspect[1]==='eyeTiltL'
    const material=params.get('material')??(['neckMode','lipBite','glabellaProjection','puffL','upperSeat','lowerSeat'].includes(inspect[1])?'clay':null)
    const preset=params.get('voute')
    if(inVault&&Object.hasOwn(vaultLooks,preset)){Object.assign(c,vaultLooks[preset]);style=''}
    const mode=inVault?new Map([['os','skull'],['coupe','split'],['peau','skin']]).get(material)??'clay'
      :lab.inspectCorner||material==='clay'?'clay':'skin'
    refresh({...neutral,mouthOpen:0,subject:'face',mode,
      strainMap:false,slipMap:false,motion:false})
  }
  build()
  if(params.get('lab')==='optique'&&params.get('view')==='iris')$('choice-corneaModel')?.scrollIntoView({block:'center'})
  if(Array.isArray(inspect)){
    if(inAnchors)setView(0,'eyes')
    else if(inspect[1]==='glabellaProjection'){
      const view=params.get('view')
      lastView=''
      setView(view==='face'?0:view==='angle'?-36:-90,'brow')
      sync()
    }else if(inspect[1]==='puffL'){
      setView(0,'portrait')
    }else if(inspect[1]==='neckMode'){
      refresh({neckMode:'fixed',headYaw:28})
      setView(0);sync()
    }else if(inspect[1]==='lipBite'){
      refresh({lipBite:1})
      lastView='mouth';setView(lastView);sync()
    }else if(inspect[1]==='upperSeat'||inspect[1]==='lowerSeat'){
      lastView='mouth';setView(lastView);sync()
    }else if(inspect[1]==='innerRim'){
      lastView=''
      setView(params.get('view')==='angle'?-28:0,'canthus')
      sync()
    }else if(inVault){
      const view=params.get('view')
      lastView='vault-'+(Object.hasOwn(vaultViews,view)?view:'profil')
      setView(lastView)
      const part=params.get('part')
      const target={liaison:1,voute:2,front:3,occiput:4}[part]
      if(target)query('.vault-sections button')[target]?.click()
      sync()
    }else if(inspect[1]==='orbitalWall'){
      const view=params.get('view')
      lastView=''
      setView(view==='face'?0:view==='angle'?-34:view==='profil'?87:-18,'corner')
      sync()
    }else if(inspect[1]==='zygoma'||inspect[1]==='sideTurn'||inspect[1]==='templeInset'){
      const view=params.get('view')??(inspect[1]==='templeInset'?'face':'angle')
      lastView=view==='face'?'0':view==='profil'?'87':'34'
      // Show the full vault and chin for the oval. Keep the tighter
      // portrait as the bench for projected-width measurements.
      setView(Number(lastView),inspect[1]==='templeInset'?1:'portrait')
      sync()
    }else setView(0,inspect[1]==='philtrumDepth'?'mirror':inspect[1]==='earPlane'?1.36:'eyes')
    const focus=inspect[1]==='orbitalWall'?'canthusWrap':inspect[1]
    if(!inVault&&!inAnchors)($('num-'+focus)??$('choice-'+focus))?.scrollIntoView({block:'center'})
  }
  if(params.get('lab')==='portrait')queueMicrotask(()=>portrait.open())
  if(params.get('lab')==='held'){
    lastView='folds'
    setView(lastView)
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('smilePlay').click()
    else unmount.seek(.31)
  }
  if(params.get('lab')==='rig'){
    lab.handles.enable()
    if(params.get('view')==='lips')$('rigDetail').click()
  }
  if(params.get('lab')==='nose'){
    const id=params.get('view')||'noseAngle'
    const views=query('[data-nose-view]')
    ;(views.find(b=>b.dataset.noseView===id)??views[1]).click()
    document.querySelector('.nose-grid').previousElementSibling.scrollIntoView({block:'start'})
  }
  if(params.get('lab')==='smile'&&['folds','foldsAngle'].includes(params.get('view'))){
    const inspect=params.get('inspect')
    mechanics.fat.open=inspect==='slip'||inspect==='fat'
    mechanics.root.open=!mechanics.fat.open
    lastView=params.get('view')
    refresh({strainMap:inspect==='strain',slipMap:inspect==='slip'})
    setView(lastView)
    sync()
  }
  if(params.get('lab')==='smile'&&params.get('view')==='mouthSide')$('mouthSide')?.click()
  if(params.get('lab')==='smile'&&params.get('view')==='mouth')$('mouthView').click()
  if(params.get('lab')==='smile'&&params.get('view')==='oral')$('oralView').click()
  if(params.get('lab')==='smile'&&params.get('play')==='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('smilePlay').click()
  if(c.subject!=='cyclops'&&params.get('view')==='ear')query('[data-view="ear"]')[0].click()
}
