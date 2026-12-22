import {detectPortrait} from './portrait-detect.js'
import {fitPortrait} from './portrait-fit.js'
import {neutral} from './rig.js'

const width=640,height=800
const guides=[10,67,297,127,356,234,454,172,397,136,365,152,33,133,362,263,
  70,105,107,336,334,300,168,1,98,327,61,291,0,17]

// Both previews use the eye line as a reference. Keep an undistorted
// image even if a close crop leaves part of the background uncovered.
function paint(target,source,x,y,unit){
  target.width=width
  target.height=height
  const ctx=target.getContext('2d',{willReadFrequently:true})
  ctx.imageSmoothingQuality='high'
  const scale=height/Math.max(1,unit*2.15)
  const dx=width*.5-x*scale,dy=height*.47-y*scale
  ctx.drawImage(source,dx,dy,source.width*scale,source.height*scale)
  return {ctx,dx,dy,scale}
}
function photoView(target,{canvas,points},indices,marked){
  const x=.5*(points[33].x+points[263].x)*canvas.width
  const y=.5*(points[33].y+points[263].y)*canvas.height
  const unit=Math.max(points[152].y*canvas.height-y,.72*Math.abs(points[33].x-points[263].x)*canvas.width)
  const {ctx,dx,dy,scale}=paint(target,canvas,x,y,unit)
  if(!marked)return
  ctx.lineWidth=2.5
  ctx.strokeStyle='#321e13ca'
  ctx.fillStyle='#ffdaa7'
  for(const id of indices){
    const p=points[id]
    if(!p)continue
    ctx.beginPath()
    ctx.arc(dx+p.x*canvas.width*scale,dy+p.y*canvas.height*scale,5,0,2*Math.PI)
    ctx.fill()
    ctx.stroke()
  }
}
function modelView(target,{controls,canvas}){
  const camera=controls.object
  const point=camera.position.clone()
  const y=h=>(1-point.set(0,h,0).project(camera).y)*.5*canvas.height
  const line=y(0)
  paint(target,canvas,.5*canvas.width,line,y(-104)-line)
}

export function mountPortrait(lab,commit){
  const {c,controls}=lab,camera=controls.object
  const dialog=document.createElement('dialog')
  dialog.id='portraitDialog'
  dialog.setAttribute('aria-labelledby','portraitTitle')
  dialog.innerHTML=`
    <div class="portraitTop">
      <h2 id="portraitTitle">Créer depuis une photo</h2>
      <button id="portraitClose" aria-label="Fermer" title="Fermer">×</button>
    </div>
    <div id="portraitContent">
      <p class="portraitIntro">Choisis un seul visage de face, bien éclairé, avec une expression neutre.</p>
      <div class="portraitPair">
        <div class="portraitPane" id="portraitDrop">
          <div class="portraitTools"><span>Photo</span><button id="portraitMarks" aria-pressed="true" disabled>Repères</button></div>
          <div class="portraitFrame">
            <canvas id="portraitPhoto" aria-label="Portrait importé et repères du visage" hidden></canvas>
            <input id="portraitFile" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" hidden>
            <button id="portraitChoose">
              <svg width="35" height="35" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M24 13v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3h12M24 2v10m-5-5h10M3 23l7-7 6 6 4-4 4 4"/>
                <circle cx="15" cy="13" r="1.5"/>
              </svg>
              <span>Choisir une photo</span><small>JPEG, PNG ou WebP · 25 Mio max.</small>
            </button>
            <button id="portraitReplace" hidden>Changer de photo</button>
          </div>
        </div>
        <div class="portraitPane">
          <div class="portraitTools"><span>Argile</span><div class="portraitCompare" role="group" aria-label="Comparer les formes">
            <button id="portraitBefore" aria-pressed="true" disabled>Avant</button>
            <button id="portraitAfter" aria-pressed="false" disabled>Après</button>
          </div></div>
          <div class="portraitFrame"><canvas id="portraitModel" aria-label="Aperçu de la forme en argile"></canvas></div>
        </div>
      </div>
      <label class="portraitBlend" for="portraitMix">Influence de la photo
        <input type="range" min="0" max="100" step="1" value="100" id="portraitMix" disabled>
        <output for="portraitMix" id="portraitLevel">100 %</output>
      </label>
    </div>
    <p id="portraitStatus" role="status" aria-live="polite"></p>
    <div class="portraitFoot">
      <span>Traitement local. Seuls les réglages sont conservés.</span>
      <button id="portraitCancel">Annuler</button>
      <button id="portraitApply" disabled>Appliquer</button>
    </div>`
  document.body.append(dialog)
  const get=id=>dialog.querySelector('#portrait'+id)
  const file=get('File'),mix=get('Mix'),image=get('Photo'),model=get('Model'),status=get('Status')
  const before=get('Before'),after=get('After'),marks=get('Marks'),apply=get('Apply')
  let session=null

  function report(text,kind=''){
    status.textContent=text
    status.dataset.kind=kind
  }
  function forgetImage(){
    session?.task?.abort()
    if(session?.detection){
      session.detection.canvas.width=session.detection.canvas.height=1
      session.detection=null
    }
    file.value=''
    get('Drop').classList.remove('receiving')
    image.width=image.height=1
    image.hidden=true
    get('Choose').hidden=false
    get('Replace').hidden=true
    marks.disabled=true
    marks.setAttribute('aria-pressed','true')
  }
  function drawPhoto(){
    const {detection,indices}=session
    photoView(image,detection,indices,marks.getAttribute('aria-pressed')==='true')
    image.hidden=false
    get('Choose').hidden=true
    get('Replace').hidden=marks.disabled=false
  }

  // Keep the accepted patch separate from the neutral pose used to view it.
  function blended(){
    const amount=mix.valueAsNumber/100
    const values={}
    for(const [key,value] of Object.entries(session.patch)){
      const start=session.original[key]
      values[key]=amount===1?value:start+(value-start)*amount
    }
    return values
  }
  function sync(){
    const hasFit=!!session?.patch
    before.disabled=after.disabled=mix.disabled=!hasFit
    before.setAttribute('aria-pressed',String(!hasFit||session.before))
    after.setAttribute('aria-pressed',String(hasFit&&!session.before))
    apply.disabled=!hasFit||session.before||!mix.valueAsNumber
    get('Level').textContent=mix.value+' %'
    mix.style.setProperty('--pos',mix.value+'%')
  }
  function preview(){
    const {original,patch}=session
    const next=patch&&!session.before?blended():{}
    lab.refresh({...original,...next,...neutral,subject:'face',mode:'clay',
      motion:false,mouthOpen:0,x:0,y:0,near:0,bokeh:0,focal:23,strainMap:false,slipMap:false})
    modelView(model,lab)
  }
  function compare(old){
    if(!session?.patch)return
    session.before=old
    sync()
    cancelAnimationFrame(session.redraw)
    session.redraw=requestAnimationFrame(preview)
  }
  async function load(photo){
    if(!photo||!session)return
    const s=session
    cancelAnimationFrame(s.redraw)
    forgetImage()
    s.task=new AbortController()
    const {signal}=s.task
    s.patch=null
    s.before=false
    s.indices=guides
    mix.value=100
    sync()
    preview()
    report('Détection du visage…','busy')
    try{
      const data=await detectPortrait(photo,signal)
      if(signal.aborted){data.canvas.width=data.canvas.height=1;return}
      s.detection=data
      drawPhoto()
      report('Ajustement des proportions…','busy')
      const result=await fitPortrait(data,{...s.original,subject:'face'},signal)
      if(signal.aborted)return
      const entries=Object.entries(result.patch).filter(([key,value])=>
        Number.isFinite(value)&&Number.isFinite(s.original[key]))
      if(!entries.length)throw Error('Proportions illisibles. Essaie une photo plus nette et de face.')
      s.patch=Object.fromEntries(entries)
      if(result.landmarks?.length)s.indices=result.landmarks
      drawPhoto()
      preview()
      sync()
      report(result.warning||'Compare les deux formes et ajuste le mélange. Le teint et la texture restent inchangés.',result.warning?'warning':'')
    }catch(error){
      if(signal.aborted)return
      s.patch=null
      sync()
      preview()
      report(error.message||'Cette photo ne peut pas être analysée. Essaie une autre image.','error')
    }
  }
  function finish(accept=false){
    const s=session
    const patch=accept&&s?.patch?blended():null
    if(s){
      cancelAnimationFrame(s.redraw)
      forgetImage()
      model.width=model.height=1
      session=null
      lab.refresh(s.original)
      controls.enabled=s.enabled
      controls.minDistance=s.min
      controls.target.copy(s.target)
      camera.position.copy(s.position)
      controls.update()
      // OrbitControls rounds through a spherical representation.
      camera.position.copy(s.position)
      camera.quaternion.copy(s.quaternion)
      if(s.phase!=null)lab.previewSmile(s.phase)
      lab.draw()
      if(s.playing)document.getElementById('smilePlay')?.click()
    }
    dialog.close()
    if(patch)commit(patch)
  }

  function open(){
    if(dialog.open)return
    document.getElementById('config')?.close()
    const blocked=document.body.classList.contains('mirroring')||lab.handles.active
    get('Content').hidden=apply.hidden=blocked
    get('Cancel').textContent=blocked?'Fermer':'Annuler'
    if(blocked){
      report('Quitte le miroir ou désactive les poignées avant d’importer une photo.','warning')
      dialog.showModal()
      return
    }
    const play=document.getElementById('smilePlay')
    session={original:{...c},target:controls.target.clone(),position:camera.position.clone(),
      quaternion:camera.quaternion.clone(),enabled:controls.enabled,min:controls.minDistance,
      phase:lab.smilePhase,playing:play?.textContent==='Pause'}
    if(session.playing)play.click()
    if(session.phase!=null)lab.previewSmile(null)
    controls.enabled=false
    mix.value=100
    sync()
    report('La photo sert à estimer les proportions du visage. Tu pourras corriger la forme à la main.')
    dialog.showModal()
    lab.refresh({subject:'face',mode:'clay',motion:false,focal:23})
    lab.setView(0)
    preview()
  }

  get('Choose').onclick=get('Replace').onclick=()=>file.click()
  file.onchange=()=>load(file.files[0])
  const drop=get('Drop')
  dialog.ondragover=e=>{e.preventDefault();if(session)drop.classList.add('receiving')}
  dialog.ondragleave=e=>{if(!dialog.contains(e.relatedTarget))drop.classList.remove('receiving')}
  dialog.ondrop=e=>{e.preventDefault();drop.classList.remove('receiving');load(e.dataTransfer?.files[0])}
  marks.onclick=()=>{
    marks.setAttribute('aria-pressed',String(marks.getAttribute('aria-pressed')!=='true'))
    drawPhoto()
  }
  mix.oninput=()=>compare(false)
  before.onclick=()=>compare(true)
  after.onclick=()=>compare(false)
  get('Cancel').onclick=get('Close').onclick=()=>finish()
  apply.onclick=()=>finish(true)
  dialog.oncancel=e=>{e.preventDefault();finish()}
  dialog.onclose=()=>{if(session&&!dialog.open)finish()}
  window.addEventListener('pagehide',()=>{if(dialog.open)finish()})
  return {open}
}
