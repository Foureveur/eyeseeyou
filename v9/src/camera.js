// Caméra : un seul flux pour trois usages. « Te suit » donne une position au cerveau, « Miroir »
// rejoue l'expression, et la même image se reflète dans la cornée. Tout reste dans la page :
// aucune image n'est envoyée ni enregistrée. Les suivis de la tête et des yeux sont ceux de la V8.
import {createFaceTracking} from './tracking/face-tracking.js'
import {createEyeTracking} from './tracking/eye-tracking.js'
import {locate} from './gaze.js'
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),url=p=>new URL(p,import.meta.url).href
const files={bundle:'../assets/vision/vision_bundle.js',loader:'../assets/vision/wasm/vision_wasm_internal.js',wasm:'../assets/vision/wasm/vision_wasm_internal.wasm',model:'../assets/vision/face_landmarker.bin'}
export const cameraDefaults={mirrorGain:1,mirrorMouth:1,mirrorBrows:1,mirrorEyes:1,mirrorHead:1,mirrorSmooth:.25,echo:.7,feed:.8,preview:1}

// Mesures MediaPipe → muscles du visage. À gauche de l'écran dans le miroir : le côté gauche de la
// personne, donc le côté droit (_r) du modèle qui lui fait face.
const single=[['jaw_drop','jawOpen',1.4],['jaw_thrust','jawForward',1.2],['jaw_sideways_right','jawLeft',1.4],['jaw_sideways_left','jawRight',1.4],
  ['mouth_right','mouthLeft',1.1],['mouth_left','mouthRight',1.1],['lips_toward','mouthClose',1.2],['chin_raiser_b','mouthShrugLower',.75],['chin_raiser_t','mouthShrugUpper',.55]]
const paired=[['lip_corner_puller','mouthSmile',1.05],['cheek_raiser','mouthSmile',.62],['lip_corner_depressor','mouthFrown',1.7],['dimpler','mouthDimple',1.1],['lip_stretcher','mouthStretch',1],
  ['lip_pressor','mouthPress',.95],['lower_lip_depressor','mouthLowerDown',1.05],['upper_lip_raiser','mouthUpperUp',1.05]]
const quarters=[['lip_funneler','mouthFunnel',1.15,'lr','bt'],['lip_suck','mouthRollLower',1.1,'lr','b'],['lip_suck','mouthRollUpper',1.1,'lr','t']]
/** Tous les muscles que le miroir peut commander (contrôlés par tools/check.mjs). */
export const muscles=[...single.map(m=>m[0]),...[...paired.map(m=>m[0]),'lip_pucker','inner_brow_raiser','outer_brow_raiser','brow_lowerer','nose_wrinkler','cheek_puff'].flatMap(n=>[n+'_l',n+'_r']),...quarters.flatMap(([n,,,x,y])=>[...x].flatMap(a=>[...y].map(b=>`${n}_${a}${b}`)))]

/** Scores MediaPipe, tête et yeux suivis → poids des muscles. Ajuste aussi la fermeture et le regard des yeux. */
export function retarget(scores,head,eyes,mean={},gap){
  const get=k=>{const n=Math.min(.6,mean[k]??0),d=(scores[k]??0)-n;return d<=0?0:clamp((d-.015)/(1-n-.015))}
  const w={},add=(n,v)=>{w[n]=(w[n]??0)+v}
  for(const [n,k,g] of single)add(n,get(k)*g)
  for(const [n,k,g] of paired){add(n+'_r',get(k+'Left')*g);add(n+'_l',get(k+'Right')*g)}
  for(const [n,k,g,sides,rows] of quarters)for(const x of sides)for(const y of rows)add(`${n}_${x}${y}`,get(k)*g)
  const pucker=get('mouthPucker')*(1-.7*w.jaw_drop);add('lip_pucker_l',pucker);add('lip_pucker_r',pucker)
  // Jour réel entre les lèvres (mm) : les scores seuls laissent la bouche entrouverte quand elle est close, et trop fermée quand elle s'ouvre.
  if(gap!==undefined){
    const lift=6*Math.max(w.upper_lip_raiser_l,w.upper_lip_raiser_r)+6*Math.max(w.lower_lip_depressor_l,w.lower_lip_depressor_r),shut=1-clamp((gap-.8)/1.8)
    w.jaw_drop=Math.max(w.jaw_drop,.9*(gap-3-lift)/30);w.lips_toward=Math.max(w.lips_toward*(1-clamp((gap-2)/5)),w.jaw_drop*shut)
    if(shut>.5)for(const n of ['upper_lip_raiser','lower_lip_depressor'])for(const q of 'lr')w[n+'_'+q]*=1-.8*(shut-.5)*2
  }
  w.lips_toward=Math.min(w.lips_toward,w.jaw_drop)
  // Une tête tournée ou un œil fermé déforme les repères : le seuil monte avec eux.
  const over=(v,t)=>clamp((v-t)/Math.max(.2,1-t)),turn=Math.hypot(head.yaw,head.roll*.6),shut=Math.max(eyes.left.blink,eyes.right.blink)
  for(const e of [eyes.left,eyes.right]){e.blink=clamp((e.blink-.10)/.58);e.x=clamp(e.x+head.yaw*.35,-1,1)}
  for(const [n,q] of [['L','r'],['R','l']]){
    add('inner_brow_raiser_'+q,head['browInner'+n]*.9);add('outer_brow_raiser_'+q,Math.max(head['browOuter'+n],head['browInner'+n]*.6))
    add('brow_lowerer_'+q,over(head['browDown'+n],.12+.5*turn));add('nose_wrinkler_'+q,over(head['sneer'+n],.28+.7*turn)*.9);add('cheek_puff_'+q,over(head.puff*(1-shut),.12))
  }
  return w
}

/** Jour entre les lèvres en millimètres : bord interne, rapporté à la hauteur du visage (front-menton hors mâchoire : 10 à 2, 115 mm). */
export function lipGap(m,aspect=1){
  const far=(a,b)=>Math.hypot((m[a].x-m[b].x)*aspect,m[a].y-m[b].y,(m[a].z-m[b].z)*aspect);return (far(13,14)+far(82,87)+far(312,317))/3/Math.max(1e-4,far(10,2))*115
}

export class Camera{
  constructor(report){
    this.report=report;this.video=Object.assign(document.createElement('video'),{muted:true,playsInline:true});this.video.setAttribute('playsinline','')
    this.head=createFaceTracking();this.eyes=createEyeTracking();this.view=document.createElement('canvas');this.view.width=256;this.view.height=192
    this.ctx=this.view.getContext('2d',{alpha:false});this.tiny=document.createElement('canvas');this.tiny.width=8;this.tiny.height=6;this.tinyCtx=this.tiny.getContext('2d',{willReadFrequently:true})
    this.light=.45;this.version=0;this.session=null;this.clear()
  }
  get live(){return !!this.session?.ready}
  clear(){this.target=null;this.sample=null;this.echo={smile:0,brow:0,jaw:0};this.progress=0;this.seenAt=0;this.rest=null;this.revision??=0;this.recalibrate()}
  recalibrate(){this.head.reset();this.eyes.reset();this.n=0;this.mean={};this.progress=0;this.began=0;this.smooth={}}
  async start(mode){
    if(this.session){if(this.session.mode!==mode){this.session.mode=mode;this.clear()}return true}
    const s=this.session={mode,busy:false,ready:false,stamp:-1};this.clear()
    if(!navigator.mediaDevices?.getUserMedia||!window.Worker||!window.createImageBitmap)return this.stop('La caméra n’est pas disponible dans ce navigateur.')
    this.report('Autorise la caméra dans ton navigateur.','wait')
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false})
      if(this.session!==s){stream.getTracks().forEach(t=>t.stop());return false}
      s.stream=stream;stream.getVideoTracks()[0].onended=()=>{if(this.session===s)this.stop('Caméra déconnectée.')}
      this.video.srcObject=stream;await this.video.play()
      if(this.session!==s)return false
    }catch(e){
      if(this.session!==s)return false
      return this.stop(e.name==='NotFoundError'?'Aucune caméra trouvée.':e.name==='NotAllowedError'?'Caméra refusée ou bloquée ici. Autorise-la, ou ouvre la page dans un navigateur.':'La caméra n’a pas pu démarrer.')
    }
    this.report('Chargement du suivi…','wait')
    s.timer=setTimeout(()=>{if(this.session===s&&!s.ready)this.stop('Le suivi met trop de temps à charger. Réessaie.')},45000)
    s.worker=new Worker(url('./tracking/worker.js'))
    s.worker.onerror=()=>{if(this.session===s)this.stop('Le suivi du visage n’a pas pu se charger.')}
    s.worker.onmessage=({data})=>{
      if(this.session!==s)return
      if(data.error){console.warn('Suivi',data.error);return this.stop('Le suivi du visage s’est arrêté.')}
      if(data.ready){clearTimeout(s.timer);s.ready=true;this.report('Place ton visage devant la caméra.','wait');return}
      s.busy=false;this.read(data.result,data.time)
    }
    s.worker.postMessage({files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,url(v)]))})
    return true
  }
  stop(message=''){
    const s=this.session;this.session=null
    if(s){clearTimeout(s.timer);s.worker?.terminate();s.stream?.getTracks().forEach(t=>t.stop());this.video.srcObject=null}
    this.clear();this.report(message,message?'off':'');this.onstop?.(message);return false
  }
  /** Une image à la fois : un détecteur lent saute des images, il ne prend jamais de retard. */
  tick(now){
    const s=this.session,v=this.video
    if(!s?.stream||v.readyState<2||s.stamp===v.currentTime)return
    if(!this.drawn||now-this.drawn>45){
      // Reflet : recadré en 4/3 et retourné, comme dans un miroir.
      const w=Math.min(v.videoWidth,v.videoHeight*4/3),h=w*.75;this.drawn=now
      this.ctx.setTransform(-1,0,0,1,256,0);this.ctx.drawImage(v,(v.videoWidth-w)/2,(v.videoHeight-h)/2,w,h,0,0,256,192);this.version++
      if(this.version%8===0){this.tinyCtx.drawImage(this.view,0,0,8,6);const d=this.tinyCtx.getImageData(0,0,8,6).data;let l=0;for(let i=0;i<d.length;i+=4)l+=d[i]*.21+d[i+1]*.72+d[i+2]*.07;this.light+=(l/48/255-this.light)*.3}
    }
    if(!s.ready||s.busy)return
    s.busy=true;s.stamp=v.currentTime;s.aspect=v.videoWidth/v.videoHeight
    createImageBitmap(v).then(frame=>{if(this.session===s&&s.worker)s.worker.postMessage({frame,time:now},[frame]);else frame.close()},()=>{s.busy=false})
  }
  read(result,time){
    const s=this.session,marks=result?.faceLandmarks?.[0],scores={}
    for(const {categoryName:k,score} of result?.faceBlendshapes?.[0]?.categories??[])scores[k]=score
    if(marks){if(time-this.seenAt>900)this.revision++;this.seenAt=time}
    const lost=time-this.seenAt
    s.rate=s.at?s.rate+(1000/Math.max(1,time-s.at)-s.rate)*.1:0;s.at=time
    if(s.mode==='follow')return this.follow(marks,scores,lost,result.facialTransformationMatrixes?.[0]?.data)
    this.mirror(result,marks,scores,time,lost)
  }
  follow(marks,scores,lost,matrix){
    if(!marks){if(lost>250)this.target=null;if(lost>1500){this.rest=null;this.echo={smile:0,brow:0,jaw:0};this.report('Je te cherche…','wait')}return}
    this.target={kind:'face',viewer:locate(marks,matrix,this.session.aspect),confidence:1,revision:this.revision}
    const v=k=>scores[k]??0
    // Chacun a son repos : une moyenne lente du visage sert de zéro, elle descend vite et monte lentement.
    const seen={smile:(v('mouthSmileLeft')+v('mouthSmileRight'))/2,brow:v('browInnerUp'),jaw:v('jawOpen')},rest=this.rest??={...seen,smile:Math.min(seen.smile,.25)}
    for(const k in seen){rest[k]+=(seen[k]-rest[k])*(seen[k]<rest[k]?.08:.0025);this.echo[k]=clamp((seen[k]-Math.min(rest[k],.7)-.14)/.5)}
    this.report('Je te vois.','live')
  }
  mirror(result,marks,scores,time,lost){
    if(!marks){
      if(this.progress<1)this.recalibrate()
      if(lost>500){this.sample=null;this.report('Visage perdu. Reviens face à la caméra.','wait')}
      return
    }
    // Repos : un peu moins d'une seconde de visage neutre sert de référence.
    if(!this.began)this.began=time
    if(this.progress<1){
      this.n++;for(const k in scores)this.mean[k]=(this.mean[k]??0)+(scores[k]-(this.mean[k]??0))/this.n
      this.progress=Math.min(1,Math.min(this.n/12,(time-this.began)/900))
      this.gap0=(this.gap0??0)+(lipGap(marks,this.session.aspect)-(this.gap0??0))/this.n
      this.report('Regarde droit devant toi, visage détendu.','wait')
    }
    const opt={progress:this.progress,aspect:this.session.aspect,smoothing:9}
    const head=this.head.sample(result,time,opt),eyes=this.eyes.sample(result,time,{...opt,head})
    if(this.progress<1){this.sample=null;return}
    const w=retarget(scores,head,eyes,this.mean,Math.max(0,lipGap(marks,this.session.aspect)-Math.min(2,this.gap0??0)))
    this.sample={w,head,eyes,at:time}
    this.report('Miroir actif.','live')
  }
}
