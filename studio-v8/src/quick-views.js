import {mapOutput} from './presence/performance.js'
import {frames,frameCamera,registerEyes,matchEye,reference515,
  readCamera,fitViewport,mixShots,projectCamera,shotFor} from './framing.js'
import {installSequence} from './sequence.js'

// Presentation only. Preserve the editable character and orbit, and never
// request camera access or start a second simulation when changing shots.
export function installQuickViews(lab){
  const {controls,canvas,c}=lab
  const get=id=>document.getElementById(id)
  const entry=get('framingEntry'),tray=get('framingTray')
  const ids=Object.keys(frames),buttons=[]
  const params=new URLSearchParams(location.search)
  let current='',before=null,saved=null
  const compare=get('referenceEye')
  const pointer=get('pointerGaze')
  // Static until the first intentional movement, so the opening frame
  // is reproducible. The display and EyeMech then use the same snapshot.
  let follow=!params.has('peau')&&!params.has('ref')&&!params.has('compare')&&!c.motion&&!!c.originEye
  let target=null,aimX=0,aimY=0
  function setFollow(value){
    target=null
    follow=value
    pointer.setAttribute('aria-pressed',String(value))
    if(value&&c.motion)get('play').click()
    if(!value)lab.refresh({})
  }
  pointer.setAttribute('aria-pressed',String(follow))
  pointer.onclick=()=>setFollow(!follow)
  get('autoGaze').onclick=()=>{setFollow(false);get('play').click()}
  // Pause an existing gaze target as well as ignoring new drag samples.
  const canTrack=()=>current&&!c.motion&&!lab.sequence?.active&&!lab.closeup.sculpture.active&&
    !lab.closeup.turn&&!traveling&&(lab.mirror?.home==='follow'||(follow&&!lab.mirror?.active))
  function point(e){
    if(!follow||!canTrack()||!e.isPrimary)return
    if(!target){aimX=lab.frame.x;aimY=lab.frame.y}
    const b=canvas.getBoundingClientRect()
    target={kind:'pointer',near:.15,x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height}
  }
  canvas.addEventListener('pointermove',point)
  canvas.addEventListener('pointerdown',point)
  // The visitor's left is screen left, as in a mirrored webcam preview.
  // Use the outer eye corners to avoid turning the avatar when the visitor
  // merely moves their own pupils or speaks.
  function followFace(points){
    if(lab.mirror?.home!=='follow')return false
    const a=points?.[33],b=points?.[263]
    if(![a?.x,a?.y,b?.x,b?.y].every(Number.isFinite)){
      if(target){target=null;lab.refresh({})}
      return false
    }
    if(!target){aimX=lab.frame.x;aimY=lab.frame.y}
    const axis=t=>Math.max(-1,Math.min(1,t))
    target={kind:'face',near:.3,x:axis(1-a.x-b.x),y:axis(1-a.y-b.y)}
    return true
  }
  function track(dt){
    const settings={...c,motion:c.amplitude,pupilGain:c.pupil/.385}
    const {engine}=lab
    engine.step(dt,{target,light:c.lightLevel},settings)
    const gain=-Math.expm1(-dt/.055)
    aimX+=(target.x-aimX)*gain
    aimY+=(target.y-aimY)*gain
    engine.motor.commonX=aimX
    engine.motor.commonY=engine.motor.lidY=aimY
    engine.motor.near=target.near
    const frame=engine.snapshot(null,settings)
    frame.output=mapOutput(frame.mech,c)
    return frame
  }
  function match(active){
    if(lab.sequence?.active)return
    if(current)lab.closeup.stopTurn()
    if(active&&!saved){
      const keys=[...Object.keys(matchEye()),'subject','mode','motion','strainMap','slipMap','referenceLight','originEye']
      saved=Object.fromEntries(keys.map(k=>[k,c[k]]))
      registerEyes(lab)
      lab.refresh({referenceLight:reference515.elevation})
    }else if(!active&&saved){
      lab.refresh(saved)
      saved=null
    }
    compare.setAttribute('aria-pressed',String(!!saved))
    compare.textContent=saved?'Réglages 5.15':'Réglages V6'
    if(current)frameCamera(lab,current)
  }
  compare.onclick=()=>match(!saved)
  function select(id,animate=false){
    if(!ids.includes(id)||c.subject==='cyclops'||(lab.mirror?.active&&!lab.mirror.home))return
    lab.sequence?.stop()
    let from=readCamera(lab)
    if(!current){
      const source=canvas.getBoundingClientRect()
      before={shot:from,enabled:controls.enabled}
      controls.enabled=false
      document.body.classList.add('presenting')
      tray.hidden=false
      compare.hidden=params.get('ref')!=='515'
      from=fitViewport(from,source,canvas.getBoundingClientRect())
    }
    if(id!==current){lab.closeup.sculpture.stop();lab.closeup.reset()}
    else lab.closeup.stopTurn()
    current=id
    lab.home?.sync()
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.frame===id))
    move(from,()=>shotFor(lab,id),animate)
  }

  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let request=null,traveling=false
  function cancel(){
    if(request!==null)cancelAnimationFrame(request)
    request=null
    traveling=false
  }
  // Start every move at the current optical pose, including when a second
  // command interrupts a move. A wheel gesture owns the requested crop
  // immediately, but the lens catches up over a few frames.
  function move(from,destination,animate,finish=null){
    cancel()
    const to=destination()
    if(!animate||reduced.matches){
      projectCamera(lab,to)
      if(finish)finish()
      else lab.draw()
      return
    }
    const fast=animate==='wheel',start=performance.now()
    const duration=fast?94:animate==='side'?1100:Math.min(1170,460+290*Math.abs(Math.log(to.h/from.h)))
    function step(now){
      const u=Math.min(1,Math.max(0,(now-start)/duration))
      const mix=fast?1-(1-u)**3:u*u*(3-2*u)
      request=u===1?null:requestAnimationFrame(step)
      traveling=!fast&&request!==null
      let shot=mixShots(from,destination(),mix)
      if(animate==='side')shot=mixShots(shot,shotFor(lab,'pair'),4*mix*(1-mix))
      projectCamera(lab,shot)
      if(u===1&&finish)finish()
      else lab.draw()
    }
    step(start)
  }
  function reframe(animate=false){
    if(!current||lab.sequence?.active)return
    move(readCamera(lab),()=>shotFor(lab,current),animate)
  }
  function restore(animate=false){
    lab.sequence?.stop()
    if(!current)return
    if(lab.mirror?.home)lab.mirror.stop()
    lab.closeup.sculpture.stop()
    lab.closeup.reset()
    const from=readCamera(lab)
    document.body.classList.remove('presenting')
    const editor=canvas.getBoundingClientRect()
    document.body.classList.add('presenting')
    // Animate in the full canvas up to the exact pixels of the editor
    // rectangle. The last layout change only removes the surrounding area.
    move(from,()=>fitViewport(before.shot,editor,canvas.getBoundingClientRect()),animate,()=>{
      // A late tap during the transition must not leave video running
      // after its stop button disappears.
      if(lab.mirror?.home)lab.mirror.stop()
      current=''
      target=null
      document.body.classList.remove('presenting')
      tray.hidden=true
      compare.hidden=true
      controls.enabled=before.enabled
      projectCamera(lab,before.shot)
      before=null
      match(false)
      lab.refresh({})
      entry.focus({preventScroll:true})
      if(location.search.includes('frame=')){
        const url=new URL(location.href)
        url.searchParams.delete('frame')
        try{history.replaceState(null,'',url)}catch{}
      }
    })
  }
  function suspend(){
    if(c.subject==='cyclops'||lab.mirror?.active||lab.closeup.sculpture.active||lab.anchorEditor?.active)return null
    const entered=!current
    if(entered)select('eye')
    const interrupted=request!==null
    cancel()
    const shot=readCamera(lab),enabled=controls.enabled,aspect=canvas.clientWidth/canvas.clientHeight
    const exact=()=>!interrupted&&(lab.closeup.turn||aspect===canvas.clientWidth/canvas.clientHeight)
    const previous=()=>exact()?shot:shotFor(lab,current)
    return {shot,interrupted,previous,restore(){
      if(entered)return restore()
      controls.enabled=enabled
      projectCamera(lab,previous())
      lab.refresh({})
    }}
  }
  for(const [index,id] of ids.entries()){
    const button=document.createElement('button')
    button.dataset.frame=id
    button.textContent=({eye:'Œil',close:'Rapproché',neck:'Cou'})[id]||frames[id]
    button.title=frames[id]+' · '+(index+1)
    button.setAttribute('aria-label',frames[id])
    button.setAttribute('aria-keyshortcuts',String(index+1))
    button.onclick=()=>select(id,true)
    buttons.push(button)
    tray.insertBefore(button,get('exitFrame'))
  }
  entry.onclick=()=>{select('pair',true);buttons[1].focus({preventScroll:true})}
  get('exitFrame').onclick=()=>restore(true)
  document.addEventListener('keydown',e=>{
    if(!current||e.metaKey||e.altKey||e.ctrlKey)return
    if(lab.sequence?.active&&e.code==='Space'){
      if(!e.repeat)lab.sequence.paused?lab.sequence.resume():lab.sequence.pause()
    }else if(lab.sequence?.active&&e.key==='Escape')lab.sequence.stop(true)
    else if(e.key==='Escape'&&lab.closeup.sculpture.active)lab.closeup.sculpture.stop()
    else if(e.key==='Escape'||e.code==='KeyH')restore(true)
    else if(/^[1-5]$/.test(e.key))select(ids[Number(e.key)-1],true)
    else return
    e.preventDefault()
    e.stopPropagation()
  },true)
  new ResizeObserver(()=>{
    if(lab.sequence?.active)lab.sequence.resize()
    else if(current&&request===null&&!lab.closeup.turn)frameCamera(lab,current)
  }).observe(canvas)
  lab.quickViews={match,select,track,suspend,reframe,setFollow,followFace,get following(){return follow},
    get tracking(){return !!(target&&canTrack())},
    get current(){return current},get moving(){return request!==null},get traveling(){return traveling},restore}
  lab.sequence=installSequence(lab,tray)
  const id=params.get('frame')??(params.has('peau')?'pair':!params.size&&c.originEye?'eye':null)
  if(ids.includes(id)&&!params.has('lab')){
    lab.refresh({mode:'skin',subject:'face',strainMap:false,slipMap:false})
    if(params.get('ref')==='515')match(true)
    select(id)
  }
}
