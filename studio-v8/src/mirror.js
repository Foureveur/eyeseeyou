import {createTongueTracking} from './tongue-tracking.js'
import {studies,studyPose} from './mirror-studies.js'
import {cheekTriangles} from './cheek-tracking.js'
import {createMirrorMotion,composeMirror} from './mirror-motion.js'
import {upperEdge,lowerEdge} from './mouth.js'

const files={
  worker:'src/mirror-worker.js',bundle:'assets/vision/vision_bundle.js',
  loader:'assets/vision/wasm/vision_wasm_internal.js',
  wasm:'assets/vision/wasm/vision_wasm_internal.wasm',model:'assets/vision/face_landmarker.task'
}
// Decode the offline copy on demand. The server build does not request
// a single camera asset until the visitor clicks the start button.
export function paths(urls){
  return Object.fromEntries(Object.entries(files).map(([key,path])=>{
    if(!window.packed){
      if(key==='worker'&&typeof PUBLIC_WORKER!=='undefined'){
        const url=URL.createObjectURL(new Blob([PUBLIC_WORKER],{type:'text/javascript'}))
        urls.push(url)
        return [key,url]
      }
      return [key,new URL(path,document.baseURI).href]
    }
    const payload=atob(window.packed[path])
    const bin=new Uint8Array(payload.length)
    for(let i=0;i<bin.length;i++)bin[i]=payload.charCodeAt(i)
    const type=key==='wasm'?'application/wasm':key==='model'?'application/octet-stream':'text/javascript'
    const blob=new Blob([bin],{type})
    if(key!=='worker')return [key,blob]
    const url=URL.createObjectURL(blob)
    urls.push(url)
    return [key,url]
  }))
}
const settings=[
  ['emotion','Exagération des émotions',0,3,.05,1,'Renforce les expressions sans amplifier la rotation, le clignement ni la parole'],
  ['finesse','Finesse',0,2,.05,1,'Sensibilité aux petites variations autour du repos'],
  ['smoothing','Lissage · ms',0,160,5,20,'Amortissement au repos, réduit lors d’un geste rapide'],
  ['gain','Amplitude',.25,2,.05,1,'Gain général des mouvements'],
  ['opening','Ouverture',.5,2,.05,1.10,'Ouverture des lèvres et de la mâchoire pendant la parole'],
  ['center','Lèvre haute',0,3,.05,1.10,'Déplacement du centre de la lèvre supérieure en hauteur et en profondeur'],
  ['projection','Avancée · mm',0,5,.1,0,'Correction manuelle de la projection centrale, aussi sur une image figée'],
  ['chin','Menton',0,3,.05,1.15,'Mouvement du coussinet du menton indépendant de la mandibule'],
  ['sad','Moue triste',0,2.5,.05,1.2,'Commissures tombantes et levée interne des sourcils'],
  ['nose','Nez',0,3,.05,1.25,'Remontée de la pointe et des deux ailes du nez'],
  ['frown','Froncement',0,3,.05,1.45,'Rapprochement et abaissement des sourcils'],
  ['puff','Gonflement',0,3,.05,1.55,'Volume des joues quand tu retiens l’air'],
  ['sustain','Maintien',0,2,.05,1,'Stabilité du gonflement des joues, zéro pour voir la mesure instantanée'],
  ['turn','Rotation',0,1.5,.05,1,'Orientation du visage'],
  ['shift','Translation',0,1.5,.05,.7,'Déplacement de la tête dans le cadre'],
  ['brows','Sourcils',0,2,.05,1,'Levée interne et externe des sourcils'],
  ['lids','Paupières',0,1.7,.05,1,'Clignement, plissement et ouverture'],
  ['look','Regard',0,2,.05,1,'Rotation locale des yeux']
]
const contour=[61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146]
const seam=[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95]

const rims=[
  [33,160,159,158,133,153,145,144],[263,387,386,385,362,380,374,373],
  [469,470,471,472],[474,475,476,477]
]
const features=[[70,63,105,66,107],[300,293,334,296,336],[234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454]]
const exercises={
  A:'Ouvre en hauteur et garde les coins détendus.',
  E:'Dis « eu » lentement. Rapproche légèrement les lèvres.',
  I:'Étire les lèvres de côté en laissant un petit jour.',
  O:'Arrondis la bouche en gardant une ouverture nette.',
  U:'Avance les lèvres et réduis le passage d’air.',
  Grande:'Ouvre grand. Le menton doit descendre sans tirer les coins vers le haut.',
  Bisou:'Projette les lèvres jointes. Vérifie leur avancée de profil.',
  Menton:'Garde la bouche fermée et fais remonter le coussinet du menton.',
  Nez:'Retrousse le nez en gardant la tête immobile.',
  Tristesse:'Relève le début de tes sourcils et laisse descendre les deux coins de la bouche.',
  Langue:'Active le suivi expérimental, ouvre la bouche et tire la langue face à la caméra.',
  Joues:'De face, garde les lèvres fermées et gonfle une joue, passe à l’autre, puis relâche.'
}
function aperture(points,aspect){
  const dist=(i,j)=>Math.hypot(points[i].x-points[j].x,(points[i].y-points[j].y)/aspect)
  return dist(13,14)/Math.max(.001,dist(61,291))
}
export function mountMirror(lab){
  const aside=document.querySelector('aside')
  const container=document.createElement('section')
  container.id='mirrorPanel'
  container.hidden=true
  container.innerHTML=`
    <div class="mirrorTitle"><h3>Miroir · 17</h3><button id="leaveMirror">Atelier ↗</button></div>
    <div class="row mirrorTools" id="mirrorViews" aria-label="Zone suivie">
      <button data-zone="face" title="Visage complet avec mouvement de tête">Visage</button>
      <button data-zone="eyes" title="Stabiliser la tête et cadrer les yeux">Regard</button>
      <button data-zone="lips" title="Isoler la bouche et les joues">Bouche</button>
    </div>
    <div id="mirrorPreview">
      <video playsinline muted disablepictureinpicture></video>
      <div id="mirrorFeed"><canvas></canvas>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><path/><path id="mirrorNet" visibility="hidden"/><ellipse id="mirrorCenter" visibility="hidden" fill="#77f2d6"/></svg></div>
      <div id="mirrorIdle"><svg width="42" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5">
        <path d="M17 6H9Q5 6 5 10v8M31 6h8q4 0 4 4v8M5 30v8q0 4 4 4h8m14 0h8q4 0 4-4v-8M14 26q10 13 20 0M16 16v4m16-4v4"/></svg>
        <span>Caméra éteinte</span></div>
      <span id="mirrorSpeed" hidden></span>
    </div>
    <div class="mirrorActions row"><button id="mirrorStart">Activer la caméra</button><button id="mirrorCal" disabled>Recalibrer</button></div>
    <div class="mirrorProgress"><i></i></div>
    <p id="mirrorStatus" role="status"></p>
    <div class="row mirrorTools">
      <button id="mirrorZoom" aria-pressed="true">Gros plan</button>
      <button id="mirrorOutline" aria-pressed="true">Contours</button>
      <button id="mirrorIris" aria-pressed="false" title="Yeux en couleur sur argile">Iris</button>
      <button id="mirrorBrows" aria-pressed="false" title="Sourcils en couleur sur argile">Sourcils</button>
      <button id="mirrorHold" aria-pressed="false" disabled>Figer</button>
    </div>
    <div class="mirrorExtras">
      <button id="mirrorNeck" aria-pressed="false" title="Garder le bas du cou sur place quand la tête tourne">Base du cou fixe</button>
      <button id="mirrorMesh" aria-pressed="false">Maillage des joues</button>
      <button id="mirrorTongue" aria-pressed="false" title="Estimer la langue par la couleur sous la lèvre inférieure">Langue · expérimental</button>
    </div>
    <div id="mirrorDemo">
      <p>Essais sans caméra</p>
      <div id="mirrorPoses"></div>
    </div>
    <div id="mirrorRead" hidden>
      <div><span>Ouverture</span><output id="mirrorGap"></output></div>
      <div><span>Joue G</span><output id="mirrorPuff"></output></div>
      <div><span>Joue D</span><output id="mirrorPuffR"></output></div>
      <div id="mirrorBrowRow"><span>Froncement</span><output id="mirrorFrown"></output></div>
      <small>Caméra → modèle · ouverture relative, joues et sourcils</small>
      <div><span>Lèvre haute · hauteur / avancée</span><output id="mirrorLip"></output></div>
      <div><span>Menton · haut / bas</span><output id="mirrorChin"></output></div>
      <div id="mirrorNoseRow"><span>Nez · remontée</span><output id="mirrorNose"></output></div>
      <div id="mirrorTongueRow" hidden><span>Langue · sortie</span><output id="mirrorOut"></output></div>
      <small>Commandes du modèle · le point vert suit le centre de la lèvre supérieure.</small>
    </div>
    <details id="mirrorTests"><summary>Exercices · voyelles et expressions</summary>
      <div id="mirrorSequence"></div>
      <p class="mirrorNote" id="mirrorPrompt">Choisis un geste, puis fige l’image pour comparer.</p>
    </details>
    <div id="mirrorSliders"></div>
    <p class="mirrorNote" id="mirrorHint"></p>
    <p class="mirrorNote">Traitement local · Sans micro ni enregistrement. La caméra s’arrête en quittant le miroir ou en masquant l’onglet.</p>`
  aside.append(container)
  const $=id=>document.getElementById(id)
  const toggle=$('mirrorToggle'),button=$('mirrorStart'),cal=$('mirrorCal')
  const camera=$('cameraToggle')
  function cameraState(mode){
    const live=mode==='live',pending=mode==='pending'
    const label=live?'Couper la caméra':pending?'Annuler':'Activer la caméra'
    button.textContent=label
    button.classList.toggle('live',live)
    camera.dataset.camera=mode
    camera.querySelector('span').textContent=label
    camera.querySelector('.cameraShort').textContent=live?'Couper':pending?'Annuler':'Caméra'
    camera.setAttribute('aria-label',pending?'Annuler l’activation de la caméra':label)
    camera.title=live?'Caméra active · Couper le suivi':pending?'Annuler la demande d’accès':'Activer la caméra pour le suivi du visage · Sans micro'
  }
  const state=$('mirrorStatus'),video=container.querySelector('video')
  const preview=container.querySelector('canvas'),context=preview.getContext('2d',{alpha:false,willReadFrequently:true})
  const line=container.querySelector('#mirrorFeed path')
  const mesh=$('mirrorMesh'),net=$('mirrorNet'),center=$('mirrorCenter')
  const tongue=createTongueTracking(),tongueButton=$('mirrorTongue')
  const enabled=button=>button.getAttribute('aria-pressed')==='true'
  const progress=container.querySelector('.mirrorProgress i')
  const fps=$('mirrorSpeed'),outline=$('mirrorOutline')
  const query=new URLSearchParams(location.search)
  let view=['eyes','lips'].includes(query.get('view'))?query.get('view'):'face'
  const hold=$('mirrorHold'),iris=$('mirrorIris'),zoom=$('mirrorZoom')
  const params={}
  const close=()=>zoom.getAttribute('aria-pressed')==='true'
  const framing=()=>!close()?1:({face:'portrait',eyes:'eyes',lips:'mirror'})[view]
  const mapper=createMirrorMotion()
  const guide='Regarde la caméra de face, yeux ouverts et bouche détendue, pendant une seconde.'
  let session=null,sample=null,drive=null,frozen=false,demo=null
  const compare=(a,b)=>Math.round(100*a)+' %  →  '+Math.round(100*b)+' %'
  function render(){
    // Keep the eye in frame during macro shots, even if the visitor leans.
    const framingView=session?.home==='mirror'
      ?(['eye','pair'].includes(lab.quickViews.current)?'eyes':'face'):view
    drive=sample?composeMirror(sample,framingView,params):null
    lab.refresh({})
    $('mirrorRead').hidden=!sample?.tracking||sample.progress<1
    if(!$('mirrorRead').hidden){
      const p=lab.face.geometry.attributes.position
      const [a,b]=lab.rig.cornerIds
      const gap=Math.max(0,p.getY(upperEdge)-p.getY(lowerEdge))
      const width=Math.max(1,Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b)))
      $('mirrorGap').textContent=compare(sample.ratio,gap/width)
      $('mirrorPuff').textContent=compare(sample.head.puffL??sample.head.puff,drive.pose.mimic.puffL)
      $('mirrorPuffR').textContent=compare(sample.head.puffR??sample.head.puff,drive.pose.mimic.puffR)
      const down=m=>Math.max(m.browDownL,m.browDownR)
      $('mirrorFrown').textContent=compare(down(sample.head),down(drive.pose.mimic))
      const q=drive.pose
      const signed=v=>(v>0?'+':'')+v.toFixed(1).replace('.',',')
      $('mirrorLip').textContent=signed(q.lipUpperY)+' / '+signed(q.lipUpperZ+q.lipAdvance)+' mm'
      $('mirrorChin').textContent=Math.round(100*q.chinLift)+' %'
      $('mirrorNose').textContent=Math.round(100*q.mimic.noseLift)+' %'
      $('mirrorOut').textContent=Math.round(100*q.tongueOut)+' %'
    }
  }
  for(const [key,name,min,max,step,initial,hint] of settings){
    const row=document.createElement('label')
    row.title=hint
    const input=document.createElement('input'),value=document.createElement('output')
    Object.assign(input,{id:'mirror-'+key,type:'range',min,max,step,value:initial})
    row.append(name,input,value)
    row.dataset.channel=key
    input.oninput=()=>{
      const v=params[key]=input.valueAsNumber
      if(sample)render()
      value.textContent=v.toFixed(step<1?2:0).replace('.',',')
      input.style.setProperty('--pos',(v-min)*100/(max-min)+'%')
    }
    input.ondblclick=()=>{input.value=initial;input.oninput()}
    input.oninput()
    $('mirrorSliders').append(row)
  }
  function freeze(value){
    frozen=value
    hold.textContent=value?'Reprendre':'Figer'
    hold.setAttribute('aria-pressed',String(value))
    if(value)report('Image figée · La caméra reste active.')
    else if(session){
      session.last=session.after=session.window=performance.now()
      session.count=0
    }
  }
  function report(text){
    if(state.textContent!==text)state.textContent=text
    if(session?.home)lab.home.status(text)
  }
  function stop(message=guide){
    const s=session
    session=null
    if(s){
      cancelAnimationFrame(s.next)
      clearTimeout(s.timer)
      s.worker?.terminate()
      s.stream?.getTracks().forEach(t=>t.stop())
      video.srcObject=null
      s.urls.forEach(url=>URL.revokeObjectURL(url))
    }
    const testing=demo
    demo=sample=drive=null
    $('mirror-projection').value=0
    $('mirror-projection').oninput()
    $('mirrorDemo').hidden=false
    for(const b of $('mirrorPoses').children)b.setAttribute('aria-pressed',String(!b.dataset.pose))
    freeze(false)
    hold.disabled=true
    $('mirrorRead').hidden=true
    mapper.reset()
    tongue.reset()
    center.setAttribute('visibility','hidden')
    line.removeAttribute('d')
    net.removeAttribute('d')
    $('mirrorFeed').style.transform=''
    progress.style.width='0%'
    preview.width=1
    $('mirrorIdle').hidden=false
    fps.hidden=true
    cameraState('off')
    cal.disabled=true
    if((s||testing)&&lab.handles.source==='mirror')lab.setInputSource('manual')
    report(message)
    if(s?.home)lab.home.stopped(message===guide?'':message)
  }
  function calibrate(){
    if(!session)return
    mapper.reset()
    tongue.reset()
    freeze(false)
    hold.disabled=true
    sample=mapper.sample(null,performance.now(),params)
    render()
    session.crop=session.anchor=null
    session.after=performance.now()
    $('mirrorFeed').style.transform=''
    progress.style.width='0%'
    report('Calibration · Regarde droit devant toi, visage au repos.')
  }
  // Match the magnification to the neutral mouth. Estimate camera motion
  // from the eyes, so the crop does not follow a smile or an opening jaw.
  function crop(s,points,calibrated){
    const feed=$('mirrorFeed')
    if(!points||!calibrated){
      feed.style.transform=''
      s.crop=null
      return
    }
    const a=points[33],b=points[263],dx=b.x-a.x,dy=(b.y-a.y)/s.aspect
    const width=Math.hypot(dx,dy)
    if(!s.anchor){
      const x=points[13].x-a.x,y=(points[13].y-a.y)/s.aspect
      s.anchor=[(x*dx+y*dy)/(width*width),(y*dx-x*dy)/(width*width)]
    }
    if(!close()){
      s.crop=null
      feed.style.transform=''
      return
    }
    const [u,v]=view==='eyes'?[.5,0]:view==='lips'?s.anchor:[.5,.21]
    const magnification=view==='eyes'?.76:view==='lips'?1.08:.46
    const target=[a.x+u*dx-v*dy,a.y+(v*dx+u*dy)*s.aspect,Math.max(1,Math.min(5,magnification/width))]
    s.crop=s.crop?target.map((n,i)=>s.crop[i]+.38*(n-s.crop[i])):target
    const [cx,cy,z]=s.crop
    const pan=x=>100*Math.max((1-z)/2,Math.min((z-1)/2,z*(.5-x)))
    feed.style.transform='translate('+pan(1-cx)+'%,'+pan(cy)+'%) scale('+z+')'
  }
  function drawContours(landmarks){
    if(!landmarks){
      center.setAttribute('visibility','hidden')
      line.removeAttribute('d')
      net.removeAttribute('d')
      return
    }
    const curve=(ids,loop=true)=>ids.every(i=>landmarks[i])?'M'+ids.map(i=>[landmarks[i].x*1000,landmarks[i].y*1000].join(',')).join('L')+(loop?'Z':''):''
    line.style.strokeWidth=String(1/(session.crop?.[2]||1))
    {
      net.style.strokeWidth=String(.72/(session.crop?.[2]||1))
      net.style.fillOpacity=String(.04+.27*(sample?.head.puff||0))
      net.setAttribute('d',cheekTriangles.map(t=>curve(t)).join(''))
    }
    center.setAttribute('visibility',enabled(outline)?'visible':'hidden')
    const r=6/(session.crop?.[2]||1)
    center.setAttribute('rx',r)
    center.setAttribute('ry',r*session.aspect)
    for(const k of ['x','y'])center.setAttribute('c'+k,500*(landmarks[0][k]+landmarks[13][k]))
    line.setAttribute('d',curve(contour)+curve(seam)+(view==='lips'?'':rims.map(r=>curve(r)).join('')+features.map(r=>curve(r,false)).join('')))
  }
  // Limit queue depth to one frame. A slow detector drops camera frames
  // instead of replaying late expressions after the person has stopped.
  function update(s,data){
    if(s!==session){data.preview?.close();return}
    if(data.error){
      console.warn('Analyse locale',data.error)
      stop('Le modèle local n’a pas pu analyser la vidéo. Essaie dans Chrome.')
      return
    }
    s.busy=false
    s.last=performance.now()
    if(data.ready){
      s.ready=true
      if(s.home==='follow')return report('Place ton visage devant la caméra.')
      cal.disabled=false
      calibrate()
      return
    }
    if(frozen||data.time<s.after){data.preview?.close();return}
    if(s.home==='follow'){
      // Only a position is needed. No pose mapping, preview or calibration.
      const points=data.result?.faceLandmarks?.[0]
      const found=lab.quickViews.followFace(points)
      report(found?'Suivi actif':'Place ton visage devant la caméra.')
      return
    }
    const frame=data.preview
    if(frame){
      if(preview.width!==frame.width||preview.height!==frame.height){
        preview.width=frame.width;preview.height=frame.height
      }
      context.drawImage(frame,0,0)
      frame.close()
      $('mirrorIdle').hidden=true
    }
    const {result,time}=data
    const output=sample=mapper.sample(result,time,{...params,aspect:s.aspect})
    if(output.tracking)sample.ratio=aperture(result.faceLandmarks[0],s.aspect)
    if(enabled(tongueButton))sample.tongue=tongue.sample(preview,
      frame&&output.progress===1&&output.tracking?result.faceLandmarks[0]:null,time)
    hold.disabled=!output.tracking||output.progress<1
    progress.style.width=output.progress*100+'%'
    crop(s,output.tracking&&result.faceLandmarks[0],output.progress===1)
    drawContours(output.tracking&&result.faceLandmarks[0])
    report(!output.tracking?'Visage perdu · Reviens face à la caméra.':
      output.progress<1?'Calibration · Regarde droit devant toi, visage au repos.':output.unstable?
        'Suivi actif · Neutre incertain. Recalibre de face, lèvres jointes, yeux ouverts.':'Suivi actif · '+(view==='lips'?'Bouche et joues.':view==='eyes'?'Regard stabilisé.':'Visage et regard.'))
    render()
    if(++s.count>=8){
      const now=performance.now()
      fps.textContent=Math.round(1000*s.count/(now-s.window))+' i/s'
      fps.hidden=false
      s.count=0;s.window=now
    }
  }
  async function pump(s,time){
    if(s!==session)return
    s.next=requestAnimationFrame(t=>pump(s,t))
    if(lab.handles.source!=='mirror'||lab.c.subject==='cyclops')return stop()
    if(frozen)return
    if(time-s.last>8000)return stop('Flux interrompu. Relance la caméra.')
    if(!s.ready||s.busy||video.readyState<2||s.stamp===video.currentTime)return
    s.busy=true
    s.stamp=video.currentTime
    try{
      const frame=await createImageBitmap(video)
      if(s!==session){frame.close();return}
      if(s.aspect!==frame.width/frame.height)s.anchor=s.crop=null
      s.aspect=frame.width/frame.height
      $('mirrorPreview').style.aspectRatio=String(s.aspect)
      s.worker.postMessage({frame,time,preview:s.home!=='follow'},[frame])
    }catch{if(s===session)stop('Lecture vidéo impossible. Essaie dans Chrome.')}
  }
  function startHome(mode){
    if(!lab.quickViews.current||!['follow','mirror'].includes(mode))return
    if(!session)return start(mode)
    if(!session.home||session.home===mode)return
    // Keep a single stream across the two modes. Discard frames that
    // predate the change, including the detector's one in-flight frame.
    session.home=mode
    session.after=performance.now()
    sample=drive=null
    lab.refresh({})
    if(!session.ready)return
    if(mode==='mirror')calibrate()
    else report('Place ton visage devant la caméra.')
  }
  async function start(home=null){
    if(session||(!home&&container.hidden)||document.hidden)return
    if(demo)stop()
    $('mirrorDemo').hidden=true
    const s=session={urls:[],stamp:-1,count:0,after:0,home}
    if(!navigator.mediaDevices?.getUserMedia||!window.Worker||!window.createImageBitmap)
      return stop('La caméra nécessite un navigateur compatible en HTTPS ou sur localhost.')
    cameraState('pending')
    report('Autorise la caméra dans ton navigateur.')
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:60,max:60}},audio:false})
      if(session!==s){stream.getTracks().forEach(t=>t.stop());return}
      s.stream=stream
      for(const track of stream.getVideoTracks())track.onended=()=>{if(s===session)stop('Caméra déconnectée.')}
      video.srcObject=stream
      video.muted=true
      s.timer=setTimeout(()=>{if(s===session&&!s.ready)stop('Chargement interrompu. Réessaie dans Chrome.')},15000)
      await video.play()
      if(s!==session)return
      cameraState('live')
      report('Préparation du suivi local…')
      const {worker,...resources}=paths(s.urls)
      s.worker=new Worker(worker)
      s.worker.onerror=()=>{if(s===session)stop('Analyse indisponible. Vérifie les fichiers locaux du miroir.')}
      s.worker.onmessage=e=>update(s,e.data)
      lab.setInputSource('mirror')
      s.worker.postMessage({files:resources})
      s.window=s.last=performance.now()
      s.next=requestAnimationFrame(t=>pump(s,t))
    }catch(e){
      if(s===session)stop(e.name==='NotAllowedError'?'Accès refusé. Autorise la caméra pour ce site ou ouvre le lien dans Chrome.':
        e.name==='NotFoundError'?'Aucune caméra détectée.':'Caméra indisponible. Ferme les autres applications vidéo et réessaie.')
    }
  }
  function frameView(){
    const active=document.querySelector('[data-view].active')
    lab.setView(Number(active?.dataset.view)||0,framing())
  }
  function selectView(key){
    view=key
    $('mirrorNeck').hidden=view!=='face'
    for(const b of container.querySelectorAll('[data-zone]'))b.setAttribute('aria-pressed',String(b.dataset.zone===view))
    zoom.setAttribute('aria-pressed',String(view!=='face'))
    iris.disabled=$('mirrorBrows').disabled=view==='lips'
    $('mirrorNoseRow').hidden=$('mirrorBrowRow').hidden=view==='lips'
    $('mirrorHint').textContent=view==='face'?'Tourne la tête en fixant un point. Puis garde la tête fixe et déplace seulement les yeux.':
      view==='eyes'?'La tête est stabilisée. Cligne d’un œil puis hausse un seul sourcil.':'Le haut du visage est au repos. Le profil permet de contrôler la projection des lèvres.'
    for(const el of container.querySelectorAll('[data-channel]')){
      const k=el.dataset.channel
      el.hidden=(view!=='face'&&['turn','shift'].includes(k))||(view==='lips'&&['look','brows','lids','frown','nose'].includes(k))
    }
    if(session){
      session.crop=null
      if(!frozen)$('mirrorFeed').style.transform=''
    }
    render()
    frameView()
  }
  for(const b of container.querySelectorAll('[data-zone]'))b.onclick=()=>selectView(b.dataset.zone)
  for(const [name,text] of Object.entries(exercises)){
    const b=document.createElement('button')
    b.textContent=name
    b.setAttribute('aria-pressed','false')
    b.onclick=()=>{
      for(const other of $('mirrorSequence').children)other.setAttribute('aria-pressed',String(other===b))
      $('mirrorPrompt').textContent=text
    }
    $('mirrorSequence').append(b)
  }
  function study(name){
    if(session)return
    if(!name)return stop()
    if((view==='lips'&&['triste','nez'].includes(name))||view==='eyes')selectView('face')
    demo=name
    sample=studyPose(name)
    lab.setInputSource('mirror')
    for(const b of $('mirrorPoses').children)b.setAttribute('aria-pressed',String(b.dataset.pose===name))
    render()
    report('Pose de référence · '+studies[name][0]+' · Caméra éteinte')
  }
  for(const [name,[label]] of Object.entries({'':['Repos'],...studies})){
    const b=document.createElement('button')
    b.dataset.pose=name
    b.textContent=label
    b.setAttribute('aria-pressed',String(!name))
    b.onclick=()=>study(name)
    $('mirrorPoses').append(b)
  }
  hold.onclick=()=>freeze(!frozen)
  $('mirrorNeck').onclick=()=>lab.toggleNeck()
  function syncClay(active){
    $('mirrorNeck').setAttribute('aria-pressed',String(lab.c.neckMode==='fixed'))
    iris.hidden=$('mirrorBrows').hidden=!active
    iris.setAttribute('aria-pressed',String(lab.clayColor.eyes))
    $('mirrorBrows').setAttribute('aria-pressed',String(lab.clayColor.brows))
  }
  syncClay(!$('clayOptions').hidden)
  iris.onclick=()=>lab.toggleClay('eyes')
  $('mirrorBrows').onclick=()=>lab.toggleClay('brows')
  function show(open){
    if(open&&lab.c.subject==='cyclops')return
    if(open){
      lab.stopGesture()
      if(lab.handles.active)lab.handles.disable()
      for(const b of document.querySelectorAll('[data-view]')){
        b.classList.toggle('active',b.dataset.view==='0')
        b.setAttribute('aria-pressed',String(b.dataset.view==='0'))
      }
      selectView(view)
      report(guide)
    }else stop()
    container.hidden=!open
    if(open)container.scrollTop=0
    document.body.classList.toggle('mirroring',open)
    toggle.setAttribute('aria-pressed',String(open))
  }
  toggle.onclick=()=>show(container.hidden)
  $('leaveMirror').onclick=()=>show(false)
  $('mirrorZoom').onclick=()=>{
    const zoom=$('mirrorZoom').getAttribute('aria-pressed')!=='true'
    $('mirrorZoom').setAttribute('aria-pressed',String(zoom))
    frameView()
  }
  mesh.onclick=()=>{
    mesh.setAttribute('aria-pressed',String(mesh.getAttribute('aria-pressed')!=='true'))
    net.setAttribute('visibility',enabled(mesh)?'visible':'hidden')
  }
  tongueButton.onclick=()=>{
    tongueButton.setAttribute('aria-pressed',String(!enabled(tongueButton)))
    $('mirrorTongueRow').hidden=!enabled(tongueButton)
    tongue.reset()
    if(session&&sample){sample.tongue=null;render()}
  }
  outline.onclick=()=>{
    outline.setAttribute('aria-pressed',String(outline.getAttribute('aria-pressed')!=='true'))
    center.setAttribute('visibility',enabled(outline)&&sample?.tracking?'visible':'hidden')
    line.setAttribute('visibility',enabled(outline)?'visible':'hidden')
  }
  // Both entry points share a single pending request, stream and teardown.
  // Opening the mirror alone (including a link) never requests permission.
  button.onclick=camera.onclick=()=>{
    if(session)return stop()
    if(lab.c.subject==='cyclops')return
    if(container.hidden)show(true)
    container.scrollTop=0
    return start()
  }
  cal.onclick=calibrate
  window.addEventListener('pagehide',()=>stop())
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&session)stop('Caméra coupée. Relance le suivi quand tu es prêt.')})
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!container.hidden)show(false)})
  if(query.get('lab')==='mirror'){
    show(true)
    const name=query.get('pose')
    if(Object.hasOwn(studies,name))queueMicrotask(()=>study(name))
  }
  return {stop,syncClay,startHome,get home(){return session?.home},get active(){return !!session},get pose(){return drive?.pose},get drive(){return drive},
    get zoom(){return framing()},get brows(){return lab.clayColor.brows},get iris(){return lab.clayColor.eyes}}
}
