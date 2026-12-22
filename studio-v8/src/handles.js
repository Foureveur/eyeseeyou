import {lipControls,limitLip} from './lip-controls.js'
import {lipActive,lipDefaults} from './lip-pose.js'
import {Plane,Raycaster,Vector3} from 'three'
import {cornerControls,cornerDefaults,depthSlope,gather,tractionActive} from './traction.js'

// The editor owns transient constraints. Do not copy them into the character,
// the gaze engine, captured performances or the hardware calibration.
export function mountHandles(lab,prepare,reframe){
  const rest={...cornerDefaults,...lipDefaults}
  const {c,canvas,controls,face,rig}=lab
  const camera=controls.object
  const $=id=>document.getElementById(id)
  const toggle=$('rigToggle'),mirror=$('rigMirror'),marks=$('rigMarks'),hint=$('rigHint'),trace=$('rigTrace')
  const buttons=[$('cornerLeft'),$('cornerRight')]
  const restHint=hint.textContent
  const ray=new Raycaster()
  let active=false,source='manual',both=false,drag=null,pose={...rest}
  let follow=null,animation=null,time=0
  let detail=false,lastProfile=false
  const lip=lipControls(marks,(key,value)=>change({[key]:value}))
  const available=()=>source==='manual'&&c.subject!=='cyclops'
  const compatible=()=>available()&&c.mode==='clay'&&!c.motion&&!c.slipMap&&!c.strainMap&&lab.smilePhase==null
  function state(){
    toggle.disabled=!available()
    toggle.setAttribute('aria-pressed',String(active))
    mirror.setAttribute('aria-pressed',String(both))
    $('rigDetail').setAttribute('aria-pressed',String(detail))
    lip.fine.hidden=marks.hidden=$('rigBar').hidden=!active
  }
  function display(){
    lip.sync(pose)
    const pair=side=>[pose[side+'X'],pose[side+'Y']].map(x=>x.toFixed(1).replace('.',',')).join(' / ')
    const axis=drag?.grip
    if(axis){
      const k=axis.tilt||axis.id
      const amount=v=>v.toFixed(1).replace('.',',')
      hint.textContent=axis.tilt?('Inclinaison  '+Math.round(pose[k])+'°'):axis.center?
        'X '+amount(pose[k+'X'])+'   Y '+amount(pose[k+'Y'])+'   Z '+amount(pose[k+'Z'])+' mm':
        'Hauteur  '+amount(pose[k])+' mm'
      return
    }
    if(Math.abs(camera.getWorldDirection(new Vector3()).x)>.79){
      hint.textContent='Glisse une lèvre vers l’avant ou l’arrière'
      return
    }
    hint.textContent=Object.keys(cornerDefaults).some(k=>pose[k])?'G  '+pair('cornerL')+'     D  '+pair('cornerR')+'  mm':restHint
  }
  function stopFollow(){
    if(animation!==null)cancelAnimationFrame(animation)
    follow=null
    animation=null
  }
  function settle(now){
    animation=null
    if(!follow)return
    const tau=Math.min(170,Math.max(0,c.fatViscosity*.66))
    const retain=tau?Math.exp(-Math.max(0,now-time)/tau):0
    time=now
    let peak=0
    for(const key in pose){
      const offset=(follow[key]-pose[key])*retain
      follow[key]=pose[key]+offset
      peak=Math.max(peak,Math.abs(offset))
    }
    if(peak<.01)stopFollow()
    else animation=requestAnimationFrame(settle)
    lab.refresh({})
  }
  function setPose(values){
    if(!active)return
    stopFollow()
    pose={...rest}
    for(const k in pose)if(Number.isFinite(values[k]))pose[k]=values[k]
    display()
    lab.refresh({})
  }
  function change(values){
    const next={...pose}
    for(const [key,value] of Object.entries(values)){
      next[key]=limitLip(key,value)
      if(!both)continue
      if(key.endsWith('Tilt'))next[key==='cornerLTilt'?'cornerRTilt':'cornerLTilt']=next[key]
      else if(/[LR]$/.test(key))next[key.slice(0,-1)+(key.endsWith('L')?'R':'L')]=next[key]
    }
    setPose(next)
  }
  function edit(side,x,y,animate){
    const limit=(v,[,,a,b])=>Math.min(b,Math.max(a,v))
    const k=side?'cornerR':'cornerL',opposite=side?'cornerL':'cornerR'
    const next={...pose,[k+'X']:limit(x,cornerControls[side*2]),[k+'Y']:limit(y,cornerControls[side*2+1])}
    if(both){
      next[opposite+'X']=-next[k+'X']
      next[opposite+'Y']=next[k+'Y']
    }
    if(!animate||c.fatViscosity<=0||c.bypassFat||c.fatMobility<=0||c.bypassTissue)return setPose(next)
    // Keep contact instant. Only a fraction of the distant cheek drive lags.
    const previous=follow??pose
    follow={}
    for(const key in next)follow[key]=previous[key]+.58*(next[key]-pose[key])
    pose=next
    if(animation===null){
      time=performance.now()
      animation=requestAnimationFrame(settle)
    }
    display()
  }
  function release(){
    if(!drag)return
    const {button,id,enabled}=drag
    drag=null
    controls.enabled=enabled
    button.classList.remove('held')
    trace.hidden=true
    if(button.hasPointerCapture(id))button.releasePointerCapture(id)
    display()
  }
  function cancel(){
    if(!drag)return
    const before=drag.before
    release()
    setPose(before)
  }
  function clear(){
    release()
    stopFollow()
    pose={...rest}
    active=false
    detail=false
    display()
    state()
  }
  function disable(){
    clear()
    lab.refresh({})
  }
  function enable(){
    if(!available()||active)return
    prepare()
    active=true
    display()
    state()
    lab.refresh({})
    lab.setView(0)
  }
  lab.setInputSource=value=>{
    if(!['manual','mirror','autonomous'].includes(value))throw new Error('Source de pose inconnue')
    if(value===source)return
    source=value
    disable()
  }
  function compose(sampled){
    if(active&&!compatible())clear()
    if(!active)return (tractionActive(sampled)||lipActive(sampled))?{...sampled,...rest,cornerFollow:null}:sampled
    return {...sampled,...pose,cornerFollow:follow}
  }
  const vertex=i=>face.localToWorld(new Vector3().fromBufferAttribute(face.geometry.attributes.position,i))
  const position=i=>vertex(rig.cornerIds[i])
  const normal=i=>new Vector3((i?1:-1)*depthSlope.lateral,depthSlope.vertical,1).normalize()
  function project(){
    if(toggle.disabled===available())toggle.disabled=!available()
    if(!active)return
    const w=canvas.clientWidth,h=canvas.clientHeight
    const projected=[]
    for(const [side,button] of buttons.entries()){
      const point=position(side)
      const facing=camera.position.clone().sub(point).normalize().dot(normal(side))
      point.project(camera)
      button.hidden=drag?.side!==side&&(facing<.22||Math.abs(point.x)>1||Math.abs(point.y)>1||Math.abs(point.z)>1)
      const x=(1+point.x)*w/2,y=(1-point.y)*h/2
      projected.push({x,y})
      button.style.left=x+'px'
      button.style.top=y+'px'
      if(drag?.side===side){
        const dx=x-drag.x,dy=y-drag.y
        trace.hidden=Math.hypot(dx,dy)<10
        trace.style.width=Math.hypot(dx,dy)+'px'
        trace.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
      }
    }
    const profile=Math.abs(camera.getWorldDirection(new Vector3()).x)>.79
    if(profile!==lastProfile){
      lastProfile=profile
      display()
    }
    const roll=g=>pose[g.tilt]*Math.PI/180
    const lipPoints=lip.grips.filter(g=>!g.tilt)
    const points=lipPoints.map(g=>vertex(g.index).project(camera))
    // Separate the two pick areas at portrait scale. Fine leaders keep
    // each point attached to the vermilion even when the lips meet.
    for(const [i,g] of lipPoints.entries()){
      const partner=g.id.replace(g.upper?'Upper':'Lower',g.upper?'Lower':'Upper')
      const p=points[i],other=points[lipPoints.findIndex(h=>h.id===partner)]
      const x=(p.x+1)*w/2,y=(1-p.y)*h/2
      const gap=(g.upper?1:-1)*(p.y-other.y)*h/4
      const dy=Math.max(0,19-gap)*(g.upper?-1:1)
      const offscreen=Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1
      const rear=camera.position.z<controls.target.z-15
      lip.locate(g,x,y,0,dy,drag?.grip!==g&&(offscreen||rear||(!g.center&&(!detail||profile))))
    }
    for(const g of lip.grips)if(g.tilt){
      const {x,y}=projected[g.side],s=g.side?1:-1
      const len=Math.min(48,Math.max(33,w*.058))
      lip.locate(g,x,y,s*len*Math.cos(roll(g)),-len*Math.sin(roll(g)),
        drag?.grip!==g&&(buttons[g.side].hidden||profile))
    }
  }
  function start(e,side,grip){
    if(drag||!active||e.button!==0||!e.isPrimary||!compatible())return
    e.preventDefault()
    const button=grip?.button??buttons[side]
    const origin=grip&&!grip.tilt?vertex(grip.index):position(grip?.side??side)
    const pt=origin.clone().project(camera)
    const look=camera.getWorldDirection(new Vector3())
    const profile=Math.abs(look.x)>.79
    const axis=grip?new Vector3(profile?1:0,0,profile?0:1):normal(side)
    const w=canvas.clientWidth,h=canvas.clientHeight
    const x=(pt.x+1)*w/2,y=(1-pt.y)*h/2
    drag={button,side,grip,profile,origin,x,y,w,h,clientX:e.clientX,clientY:e.clientY,id:e.pointerId,
      before:{...pose},enabled:controls.enabled,plane:new Plane().setFromNormalAndCoplanarPoint(axis,origin)}
    button.focus({preventScroll:true})
    button.setPointerCapture(e.pointerId)
    button.classList.add('held')
    trace.style.left=x+'px'
    trace.style.top=y+'px'
    controls.enabled=false
  }
  function move(e){
    if(!drag||e.pointerId!==drag.id)return
    const {side,x,y,w,h,clientX,clientY,origin,plane,before}=drag
    // Include the initial pointer offset inside the hit area. Inverse
    // perspective on the dental tangent works at any zoom and yaw.
    ray.setFromCamera({x:(x+e.clientX-clientX)*2/w-1,y:1-(y+e.clientY-clientY)*2/h},camera)
    if(drag.grip){
      const {id,tilt,center}=drag.grip
      if(tilt){
        const len=Math.min(48,Math.max(33,w*.058))
        const rise=Math.sin(before[tilt]*Math.PI/180)+(clientY-e.clientY)/len
        change({[tilt]:Math.asin(Math.max(-1,Math.min(1,rise)))*180/Math.PI})
        return
      }
      const hit=ray.ray.intersectPlane(plane,new Vector3())
      if(!hit)return
      const vertical=center?id+'Y':id
      const delta={[vertical]:before[vertical]+hit.y-origin.y}
      if(center){
        const key=id+(drag.profile?'Z':'X')
        delta[key]=before[key]+(drag.profile?hit.z-origin.z:hit.x-origin.x)
      }
      change(delta)
      return
    }
    const k=side?'cornerR':'cornerL',s=side?1:-1
    const x0=before[k+'X'],y0=before[k+'Y'],point=new Vector3()
    const offset=gather(s,x0,y0)
    const tangent=plane.clone()
    // Refine along the ray when the lips roll forward over the canines.
    let dx=x0,dy=y0
    for(let i=0;i<5;i++){
      tangent.constant=plane.constant-(gather(s,dx,dy)-offset)*plane.normal.z
      if(!ray.ray.intersectPlane(tangent,point))return
      dx=x0+point.x-origin.x
      dy=y0+point.y-origin.y
      if(!offset&&!gather(s,dx,dy))break
    }
    edit(side,dx,dy,true)
  }
  for(const [side,button] of buttons.entries()){
    button.title='Glisser ou utiliser les flèches · Double-clic pour relâcher'
    button.onpointerdown=e=>start(e,side)
    button.onpointermove=move
    button.onpointerup=e=>{if(e.pointerId===drag?.id)release()}
    button.onlostpointercapture=button.onpointercancel=e=>{if(e.pointerId===drag?.id)cancel()}
    button.ondblclick=()=>edit(side,0,0,false)
    button.onkeydown=e=>{
      if(!active||drag)return
      if(['Backspace','Delete','Home'].includes(e.key)){e.preventDefault();edit(side,0,0,false);return}
      if(!e.key.startsWith('Arrow'))return
      e.preventDefault()
      const unit=e.shiftKey?1:.25,k=side?'cornerR':'cornerL'
      edit(side,pose[k+'X']+unit*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),
        pose[k+'Y']+unit*((e.key==='ArrowUp')-(e.key==='ArrowDown')),false)
    }
  }
  for(const g of lip.grips){
    const {button,id,tilt,center}=g
    button.onpointerdown=e=>start(e,null,g)
    button.onpointermove=move
    button.onpointerup=e=>{if(e.pointerId===drag?.id)release()}
    button.onlostpointercapture=button.onpointercancel=e=>{if(e.pointerId===drag?.id)cancel()}
    button.ondblclick=()=>change(center?{[id+'X']:0,[id+'Y']:0,[id+'Z']:0}:{[tilt||id]:0})
    button.onkeydown=e=>{
      if(!active||drag)return
      if(['Backspace','Delete','Home'].includes(e.key)){e.preventDefault();button.ondblclick();return}
      if(!e.key.startsWith('Arrow'))return
      e.preventDefault()
      const horizontal=e.key==='ArrowRight'||e.key==='ArrowLeft'
      const key=center?id+(horizontal?(e.altKey?'Z':'X'):'Y'):tilt||id
      const direction=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1
      change({[key]:pose[key]+direction*(e.shiftKey?4:1)*(tilt?1:.25)})
    }
  }
  $('rigDetail').onclick=()=>{
    cancel()
    detail=!detail
    state()
    reframe()
  }
  window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()})
  window.addEventListener('blur',cancel)
  window.addEventListener('resize',cancel)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  toggle.onclick=()=>active?disable():enable()
  mirror.onclick=()=>{cancel();both=!both;state()}
  $('rigReset').onclick=()=>{release();setPose({})}
  state()
  return {enable,disable,compose,project,setPose,attach:list=>list.append(lip.fine),get detail(){return detail},get active(){return active},get source(){return source},get values(){return {...pose}}}
}
