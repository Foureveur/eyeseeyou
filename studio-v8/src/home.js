import {createHumanGenerator} from './random-human.js'

// Full-screen controls share the existing camera, light and animation.
// Leave the comparison tools and their keyboard shortcuts in place.
export function installHome(lab){
  const params=new URLSearchParams(location.search)
  if(params.has('peau')||params.has('ref')||params.has('compare'))return
  const get=id=>document.getElementById(id)
  const {quickViews:views,mirror,closeup,c}=lab
  const generator=createHumanGenerator(lab)
  const top=get('homeTop'),modes=get('homeModes'),tray=get('studyTray')
  const pointer=get('pointerGaze'),animate=get('autoGaze'),play=get('play')
  const follow=get('followFace'),reflect=get('homeMirror')
  const feedback=get('homeFeedback'),message=feedback.querySelector('span'),stop=get('homeCameraStop')
  const undo=get('originalHuman')
  const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
  modes.prepend(pointer)
  modes.append(animate)
  pointer.innerHTML=icon('M4 3l16 9-7 1.4L10 21z')+'Pointeur'
  const startIcon=icon('M7 4v16l13-8z'),pauseIcon=icon('M8 5v14m8-14v14')
  animate.title='Animer le regard de façon autonome · Espace'
  // Reuse both lighting buttons, so E/F, the panel and saved preferences
  // always agree with the state shown here.
  tray.querySelector('[data-skin=E]').textContent='Normal'
  tray.querySelector('[data-skin=F]').textContent='Spot'
  const adjust=get('spotToggle')
  adjust.title='Réglages du spot'
  adjust.setAttribute('aria-label',adjust.title)
  adjust.innerHTML=icon('M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0')
  // Keep the popover outside the filtered toolbar so its containing
  // block is the viewport-wide row, including in mobile Safari.
  top.append(get('spotPanel'))
  top.insertBefore(tray,get('homeIdentity'))
  const bottom=document.createElement('div')
  bottom.id='homeBottom'
  get('framingTray').after(bottom)
  bottom.append(get('eyeTools'),get('framingTray'))
  top.hidden=false
  const pressed=(btn,on)=>btn.setAttribute('aria-pressed',String(on))
  function sync(){
    pressed(pointer,views.following&&!c.motion&&!mirror.home)
    pressed(follow,mirror.home==='follow')
    pressed(reflect,mirror.home==='mirror')
    pressed(animate,!!c.motion)
    animate.innerHTML=c.motion?pauseIcon+'Pause':startIcon+'Animer'
    undo.hidden=!generator.canRestore
    get('sequenceToggle').hidden=!!mirror.home
  }
  let timeout
  function status(text){
    clearTimeout(timeout)
    const active=!!mirror.home
    const pending=get('cameraToggle').dataset.camera==='pending'
    const label=text.includes('incertain')?'Reviens de face et relance le miroir.'
      :text.startsWith('Suivi actif')?(mirror.home==='follow'?'Suivi actif':'Miroir actif'):text
    if(message.textContent!==label)message.textContent=label
    feedback.hidden=!text
    feedback.classList.toggle('capturing',active)
    stop.hidden=!active
    const action=pending?'Annuler':'Couper la caméra'
    if(stop.textContent!==action)stop.textContent=action
    if(text&&!active)timeout=setTimeout(()=>{feedback.hidden=true},5500)
  }
  function stopped(text){
    views.setFollow(true)
    status(text)
    closeup.updateTools()
    sync()
  }
  function stopCamera(){
    if(mirror.home)mirror.stop()
    else status('')
  }
  function camera(mode){
    if(mode===mirror.home)return stopCamera()
    if(adjust.getAttribute('aria-expanded')==='true')adjust.click()
    if(closeup.turn)closeup.stopTurn()
    if(c.motion)play.click()
    views.setFollow(false)
    mirror.startHome(mode)
    closeup.updateTools()
    sync()
  }
  follow.onclick=()=>camera('follow')
  reflect.onclick=()=>camera('mirror')
  stop.onclick=stopCamera
  pointer.onclick=()=>{
    const enabled=views.following&&!c.motion&&!closeup.turn
    stopCamera()
    if(closeup.turn)closeup.stopTurn()
    views.setFollow(!enabled)
    closeup.updateTools()
    sync()
  }
  animate.onclick=()=>{
    if(lab.sequence.active||closeup.sculpture.active)return
    stopCamera()
    views.setFollow(false)
    play.click()
    sync()
  }
  get('newHuman').onclick=()=>{generator.generate();sync()}
  undo.onclick=()=>{generator.restore();sync();get('newHuman').focus({preventScroll:true})}
  sync()
  return {sync,status,stopped}
}
