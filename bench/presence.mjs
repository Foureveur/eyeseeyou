import {base} from '../src/cranial.js'
import {defaults} from '../src/config.js'
import {eyeStyles} from '../src/eye-styles.js'
import {Presence} from '../src/presence/index.js'
import {frown} from '../src/presence/mimic.js'
import {deformBrow} from '../src/render/brow-motion.js'
import {makeRenderer} from '../src/render/renderer.js'

const find=selector=>document.querySelector(selector)
const canvas=find('canvas'),status=find('.status'),controls=find('fieldset')
const choices=[...document.querySelectorAll('#choices button')]
const play=find('#play'),seek=find('#seek'),reveal=find('#reveal'),bare=find('#bare'),note=find('#note')
const length=Number(seek.max)
const models=['female','male','neanderthal','erectus'].map(base)
for(let i=models.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[models[i],models[j]]=[models[j],models[i]]
}
const notes=models.map(()=>'')
const scene={...defaults,...eyeStyles.find(s=>s.id==='sienne').params,
  distance:62,boneBlend:0,quality:'high',grain:false,muscles:true,faceReveal:1,
  zoom:.96,panY:3.7,mode:'manual',tracking:false}
const engine=new Presence({seed:431})
let renderer,index=0,phase=0,playing=false,exposed=false,uncovered=false
let origin,request,atlasReady=false

// The score specifies the same target, eyelid and muscle commands on every
// anatomy. A still pose always starts the solver at rest (snapshot time zero).
// Consequently A → B → A and a backwards seek don't inherit skin velocity.
function score(t){
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
  const pulse=(a,b,c,d)=>smooth((t-a)/(b-a))*smooth((d-t)/(d-c))
  const glance=pulse(.58,.68,1.52,1.64)
  const contact=pulse(1.59,1.93,4.76,5.22)
  const away=pulse(4.86,5,5.84,5.99)
  const lift=pulse(1.66,1.9,2.04,2.67)
  const knit=pulse(3.08,3.69,4.14,4.92)
  const soften=pulse(5.96,6.42,6.77,7.93)
  const blink=pulse(1.45,1.546,1.566,1.74)+pulse(4.8,4.91,4.93,5.13)
  const x=-.49*glance+.037*pulse(2.64,2.7,3.66,3.72)+.32*away-.018*soften
  const y=.12*glance-.23*away+.011*contact-.06*blink
  const pupil=scene.pupil+.037*contact+.022*soften
  const muscles={browLift:1.04*lift-.31*knit+.23*soften,browKnit:.83*knit,
    cheekLift:.086*knit+.126*soften,frontalis:.13*lift,
    orbicularis:.05+.17*knit+.19*soften,corrugator:.17*knit}
  const config={...scene,...muscles,baseId:models[index].id,bareSkull:uncovered}
  const motor=engine.snapshot({x,y,blink,pupil,near:.11*contact},scene)
  return [frown(motor,config),config]
}
function paint(){
  const [pose,config]=score(phase/1000)
  renderer.render(pose,config,Math.min(2,devicePixelRatio))
  seek.value=phase
  find('#time').textContent=(phase/1000).toFixed(2).replace('.',',')+' / 8 s'
}
function tick(now){
  request=undefined
  if(!playing||controls.disabled||document.hidden)return
  // Sample an absolute clock to avoid a speed bias from rounding each
  // individual inter-frame interval to the 10 ms slider grid.
  origin??=now-phase
  const next=(Math.round((now-origin)/10)*10)%length
  if(next!==phase){phase=next;paint()}
  request=requestAnimationFrame(tick)
}
function playback(active){
  playing=active
  play.setAttribute('aria-pressed',String(playing))
  play.title=playing?'Pause':'Lire'
  play.setAttribute('aria-label',play.title)
  origin=undefined
  cancelAnimationFrame(request)
  if(playing&&!controls.disabled&&!document.hidden)request=requestAnimationFrame(tick)
}
function labels(){
  const letter='ABCD'[index],current=models[index]
  choices.forEach((button,i)=>{
    button.setAttribute('aria-pressed',String(index===i))
    button.querySelector('small').textContent=exposed?models[i].name:''
  })
  find('#identity').textContent=letter+' · '+(exposed?current.name:'À l’aveugle')
  find('#source').textContent=exposed?' — '+current.kind:''
  find('#letter').textContent=letter
  find('#interpretation').hidden=!exposed
  reveal.textContent=exposed?'Masquer les origines':'Révéler les origines'
  bare.setAttribute('aria-pressed',String(uncovered))
  bare.textContent=uncovered?'Revoir la peau':'Voir sans peau'
  note.value=notes[index]
}
function unavailable(error){
  console.error(error)
  controls.disabled=true
  playback(false)
  status.textContent='Rendu indisponible. Vérifie WebGL 2 puis recharge la page.'
  status.hidden=false
}
function ready(){
  labels()
  paint()
  status.hidden=true
  controls.disabled=false
  playback(playing)
}
function meshError(){
  uncovered=false
  bare.disabled=true
  find('#warning').textContent='Ossature indisponible. La comparaison avec peau reste accessible.'
  find('#warning').hidden=false
  ready()
}

// The skin uses small height fields. Request a full mesh only when needed.
// The first plate also imports the viewer asynchronously. Keep that first
// empty pass masked, even with playback paused or reduced motion enabled.
async function show(i,withoutSkin){
  if(controls.disabled)return
  index=i
  uncovered=withoutSkin
  if(uncovered){
    controls.disabled=true
    status.textContent='Préparation de l’ossature…'
    status.hidden=false
    try{
      const model=await import('./atlas-model.mjs')
      await model.prepareMesh(models[index].id)
    }catch{
      meshError()
      return
    }
    if(!atlasReady){
      paint()
      return
    }
  }
  ready()
}
async function start(){
  renderer=await makeRenderer(canvas,deformBrow)
  window.addEventListener('atlasready',()=>{
    atlasReady=true
    if(uncovered)ready()
  })
  window.addEventListener('atlaserror',()=>queueMicrotask(meshError))
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    unavailable(new Error('WebGL context lost'))
  })
  new ResizeObserver(()=>{if(!controls.disabled)paint()}).observe(canvas)
  document.addEventListener('visibilitychange',()=>playback(playing))
  play.onclick=()=>playback(!playing)
  find('#replay').onclick=()=>{phase=0;paint();playback(true)}
  seek.oninput=()=>{playback(false);phase=Number(seek.value);paint()}
  choices.forEach((button,i)=>{button.onclick=()=>show(i,uncovered)})
  bare.onclick=()=>show(index,!uncovered)
  reveal.onclick=()=>{exposed=!exposed;labels()}
  note.oninput=()=>{notes[index]=note.value}
  window.addEventListener('keydown',event=>{
    if(controls.disabled||event.target===note||event.ctrlKey||event.metaKey||event.altKey)return
    if(/^[1-4]$/.test(event.key))choices[Number(event.key)-1].click()
    if(event.code==='Space'&&event.target===document.body){
      event.preventDefault()
      playback(!playing)
    }
  })
  playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
  ready()
}
start().catch(unavailable)
