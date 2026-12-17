import { restoreBases } from './cranial.js'
import { makeRenderer } from './render/renderer.js'
import { stream } from './presence/math.js'
import { Presence } from './presence/index.js'
import { frown } from './presence/mimic.js'
import { deformBrow } from './render/brow-motion.js'
import { VisitorCamera } from './vision/index.js'
import { defaults, lights, normalize } from './config.js'
import { laboratory, notify } from './lab.js?home=1'
import { sculptureConfig, sculptureFrame } from './workspace.js'
import { Rhythm } from './rhythm.js'
import { visitorTarget } from './calibration.js'

const query=new URLSearchParams(location.search)
const bench=query.has('bench')
const home=!bench&&!query.has('lab')&&!query.has('installation')
const compare=home&&query.has('compare')
const center={x:0,y:0,kind:'pointer',near:.15}
let aimX=0,aimY=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const canvas=document.getElementById('scene')
const rhythm=new Rhythm(devicePixelRatio)
const engine=new Presence()
const c={...defaults,reduced:reduced.matches}
let lab, renderer, frame=engine.frame
let paused=false, sculpting=false
let dirty=true, lost=false, last=0, updated=0, pointer=null
let source='Autonome', cpu=0, submissions=0
let seed=bench?431:crypto.getRandomValues(new Uint32Array(1))[0]
const cam=new VisitorCamera({random:stream(seed ^ 0x9e3779b9),mind:()=>frame,onStatus:({state,message})=>{
  if(home&&state==='error')notify(message)
  if(state!=='live'){
    cam.setReflection(false)
    c.reflection=false
  }
  lab?.sync()
  dirty=true
}})
function observation(){
  const active=c.mode==='interactive'
  const visitor=active?cam.sample():null
  const mouse=app.followPointer?(pointer??center):active&&pointer&&performance.now()-pointer.at<4500?pointer:null
  const target=visitor?visitorTarget(visitor,c):mouse
  source=c.mode==='manual'?'Manuel':visitor?'Visiteur':mouse?'Pointeur':'Autonome'
  const light=cam.metrics.brightness??Math.min(1,.45*2**c.ev)
  return {target,light}
}
function advance(dt=1/60){
  if(sculpting)return
  const input=observation()
  let pose=engine.step(dt,input,{...c,manual:c.mode==='manual'?c:null})
  if(compare&&paused&&!app.editing)pose=engine.snapshot({x:0,y:0,near:0,blink:0,pupil:c.pupil},c)
  else if(app.followPointer){
    // Pin only the binocular target. The regular snapshot keeps convergence,
    // blinks, lid motion, tremor and the pupillary response alive.
    const gain=-Math.expm1(-dt/.055)
    aimX+=(input.target.x-aimX)*gain
    aimY+=(input.target.y-aimY)*gain
    const motor=engine.motor
    motor.commonX=aimX
    motor.commonY=motor.lidY=aimY
    motor.near=center.near
    pose=engine.snapshot(null,c)
  }else{
    aimX=pose.x
    aimY=pose.y
  }
  frame=frown(pose,c)
  dirty=true
}
function draw(){
  if(lost||!renderer)return
  const renderConfig=sculpting?sculptureConfig(c):c
  if(!app.stage?.render(app.frame)){
    renderer.render(app.frame,app.stage?.framed(renderConfig)??renderConfig,bench?1:rhythm.ratio(c.quality),sculpting?null:cam)
  }
  submissions++
  dirty=false
}
function stats(){
  const pose=app.frame
  return {...renderer.stats,fps:Math.round(rhythm.fps),cpu:cpu.toFixed(2),submissions,
    source:sculpting?'Sculpture':source,paused:app.paused,sculpting,
    x:pose.x,y:pose.y,near:pose.near,pupil:pose.pupil,blink:pose.blink,breath:pose.breath,
    left:{...pose.left},right:{...pose.right},state:pose.state,focus:pose.focus,time:pose.time}
}
function syncCamera(){
  cam.setTracking(!sculpting&&c.tracking)
  cam.setReflection(!sculpting&&c.reflection&&cam.status.state==='live')
}
const app={
  config:c,cam,draw,advance,bench,home,compare,preset:'atelier',
  get followPointer(){
    return home&&!this.editing&&c.mode==='interactive'&&!['live','starting'].includes(cam.status.state)
  },
  get frame(){return sculpting?sculptureFrame:frame},
  get paused(){return sculpting||paused},
  get sculpting(){return sculpting},
  get reduced(){return reduced.matches},
  sculpt(value){
    if(sculpting===value)return
    sculpting=value
    syncCamera()
    // Drop wall time spent editing, including the last interval before exit.
    last=0
    dirty=true
    if(!sculpting)advance(0)
  },
  pause(value){if(sculpting)return;paused=value;last=0;dirty=true},
  point(x,y){if(!sculpting)pointer={x,y,kind:'pointer',near:.15,at:performance.now()}},
  blink(){if(!sculpting)engine.blink()},
  restart(){if(sculpting)return;engine.reset(seed);advance(0)},
  invalidate(){dirty=true},
  configure(params,preset){
    Object.assign(c,normalize({...c,...params}))
    this.preset=preset
    if(c.mode!=='interactive' && ['starting','live'].includes(cam.status.state))cam.stop()
    cam.configureReflection(c)
    syncCamera()
    if(c.mode!=='interactive')pointer=null
    if(sculpting)dirty=true
    else advance(0)
  }
}
window.addEventListener('atlaserror',()=>notify('Atlas indisponible · vérifie le chargement du crâne'))
window.addEventListener('atlasready',()=>{dirty=true})
function tick(t){
  requestAnimationFrame(tick)
  if(document.hidden||lost)return
  const dt=last?Math.max(0,Math.min(.1,(t-last)/1000)):0
  last=t
  rhythm.tick(t,!bench&&!app.paused&&c.quality==='auto')
  const start=performance.now()
  if(!app.paused)advance(dt*c.speed)
  if(dirty||!sculpting&&app.paused&&cam.reflection)draw()
  cpu+=.05*(performance.now()-start-cpu)
  if(t-updated>85){
    updated=t
    lab.refresh(app.frame,stats())
  }
}
function attachBench(){
  window.eyeBench={
    pose({x=0,y=0,blink=0,zoom=1,light='soft',mode='still',...rest}={}){
      if(sculpting)return
      seed=431
      cam.stop()
      pointer=null
      app.pause(mode==='still')
      app.configure(normalize({...lights[light],quality:'high',zoom,focus:zoom>1?-1:0,
        x,y,blink,mode:mode==='still'?'manual':mode==='pointer'?'interactive':'auto',...rest}))
      app.restart()
      lab.sync()
      draw()
    },stats
  }
}

async function start(){
  ;[renderer]=await Promise.all([makeRenderer(canvas,deformBrow),restoreBases()])
  lab=laboratory(app)
  app.restart()
  if(bench)attachBench()
  else if(query.has('lab'))lab.openTab(query.get('lab'),query.has('advanced'))
  else if(home)lab.show(false)
  if(!bench&&query.has('max'))app.configure({quality:'max'})
  reduced.addEventListener('change',()=>{app.configure({reduced:reduced.matches});lab.sync()})
  new ResizeObserver(()=>app.invalidate()).observe(canvas)
  document.addEventListener('visibilitychange',()=>{
    last=0;rhythm.reset();pointer=null;dirty=true
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();lost=true;cam.stop()
    notify('Contexte graphique interrompu. Restauration en attente…',true)
  })
  canvas.addEventListener('webglcontextrestored',async()=>{
    try{
      renderer=await makeRenderer(canvas,deformBrow)
      lost=false;last=0;dirty=true
      notify('Contexte graphique restauré')
    }catch(error){notify(error.message,true)}
  })
  requestAnimationFrame(tick)
}
start().catch(error=>{console.error(error);notify(error.message,true)})
