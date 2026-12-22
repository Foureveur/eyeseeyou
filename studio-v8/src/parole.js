import {score} from './speech-fr.js'
import {profiles} from './panel.js'
import {sampleSmile,brightSmile} from './smile-cycle.js'
import {neutral} from './rig.js'

const defaultLine='Papa boit un café. Maman me fait un bisou.'
const tests={
  texte:defaultLine, voyelles:'A, E, I, O, U. Ou, oui, au revoir.',
  contact:'Bébé ferme sa bouche. Philippe veut voir maman.',
  tension:'Bisou → sourire fermé → bisou',sourire:'Repos → sourire éclatant → repos'
}
const clamp=v=>Math.max(0,Math.min(1,v))
function ease(t){const u=clamp(t);return u*u*(3-2*u)}
const idle=score('a').sample(-1).pose
// Exercise the actual rig. The first and last 0.3 s share the same pose.
export function gesture(kind,speed=1){
  const duration=4/speed
  const sample=t=>{
    const f=clamp(t/duration)
    if(kind==='sourire')return {word:-1,viseme:'Éclat',pose:{...brightSmile,...sampleSmile(brightSmile,f)}}
    const smile=ease((f-.09)/.34)*ease((.91-f)/.34)
    const kiss=1-smile
    return {word:-1,viseme:smile>.55?'Sourire':'Bisou',pose:{
      smile:.72*smile,cheek:.11*smile,lipSeal:.47+.18*kiss,
      lipAdvance:4.15*kiss,lipFunnel:1.04*kiss,cornerLX:3.57*kiss,cornerRX:-3.57*kiss,
      lipUpperZ:1.04*kiss,lipLowerZ:.64*kiss,rollUpper:-.18*kiss,rollLower:-.22*kiss
    }}
  }
  return {duration,words:[],sample}
}
export function mountSpeech(lab){
  document.body.classList.add('speech')
  const main=document.querySelector('main'),side=document.querySelector('aside')
  for(const el of [...document.body.children])if(![side,main].includes(el))el.hidden=true
  for(const el of [...main.children])if(el!==lab.canvas&&el.id!=='wait')el.remove()
  const $=key=>document.getElementById('say-'+key)
  main.insertAdjacentHTML('beforeend',`
    <div class="sTag">EYESEEYOU　<span>19 / PAROLE</span></div>
    <div class="sAngles"><button data-shot="0">Bouche</button><button data-shot="-40">Trois quarts</button><button data-shot="portrait">Visage</button><button id="say-clay" aria-pressed="false">Argile</button></div>`)
  side.innerHTML=`<div class="sHead"><label for="say-profile">Modèle</label><select id="say-profile"></select><a href="?lab=smile&pose=eclat&view=mouth">Atelier ↗</a></div>
  <h1>Articulation</h1>
  <div class="sCases"><button data-case="texte">Phrase</button><button data-case="voyelles">Voyelles</button><button data-case="contact">Contacts</button><button data-case="tension">Bisou / sourire</button><button data-case="sourire">Éclat</button></div>
  <textarea id="say-line" maxlength="225" spellcheck="false" aria-label="Phrase à prononcer"></textarea>
  <div class="sHead"><label for="say-speed">Vitesse</label><select id="say-speed"><option value=".5">× 0,5</option><option value=".75">× 0,75</option><option value="1" selected>× 1</option><option value="1.25">× 1,25</option></select>
  <label class="sSound"><input id="say-audio" type="checkbox" checked> Voix locale</label></div>
  <div class="sHead" style="margin-top:10px"><label for="say-tone">Expression</label>
    <select id="say-tone"><option value="repos">Neutre</option><option value="tendre">Souriante</option><option value="trouble">Inquiète</option><option value="doute">Dubitative</option></select>
  </div>
  <div class="sActions"><button id="say-play">▶　Lire</button><button id="say-stop">Arrêter</button></div>
  <div class="sHead"><b id="say-token"></b><output id="say-time"></output></div>
  <input id="say-seek" aria-label="Parcourir au ralenti" type="range" min="0" max="1" step=".001" value="0">
  <div id="say-info" role="status"></div>
  <p>Déplace le curseur pour examiner une pose. La voix française, si elle est installée, donne le rythme des mots quand le navigateur le permet. Les sons sont estimés à partir du texte.</p>`
  for(const name of Object.keys(profiles))$('profile').add(new Option(name,name))
  $('profile').value='Nova'
  const synth=window.speechSynthesis
  const voice=()=>synth?.getVoices().filter(v=>v.localService&&/^fr(-|_|$)/i.test(v.lang))
    .sort((a,b)=>Number(/FR$/i.test(b.lang))-Number(/FR$/i.test(a.lang)))[0]
  let mode='texte',track,utter,offset=0,last=0,frame,watch,run=0
  let shot='0',clay=false
  const status=t=>$('info').textContent=t
  const speed=()=>Number($('speed').value)
  const time=t=>t.toFixed(2).replace('.',',')
  function view(){
    const a=lab.controls.object,orbit=lab.controls
    if(shot==='portrait'){lab.setView(0,'portrait');return}
    const ang=Number(shot)*Math.PI/180,r=137*Math.max(1,1.42/a.aspect)
    orbit.target.set(0,-59-5*lab.c.masculine,22)
    a.position.set(Math.sin(ang)*r,0,Math.cos(ang)*r).add(orbit.target)
    orbit.update();lab.draw()
  }
  function show(t){
    last=Math.min(track.duration,Math.max(0,t))
    const {viseme,word,pose}=track.sample(last)
    // The emotion is a persistent expression, not a second set of
    // visemes. Relax the mouth corners for bilabial and rounded sounds.
    const give=1-.86*Math.max(pose.lipFunnel||0,pose.lipSeal||0,pose.lipBite||0)
    const tone=track.words.length?$('tone').value:'repos'
    const base=tone==='tendre'?{cheek:.18,smile:.30*give,lift:.065}:
      tone==='trouble'?{frown:.39,chinLift:.12*give}:
      tone==='doute'?{lift:.26,smile:.23*give,smileTracks:{left:{smile:.40*give},right:{smile:.06*give}}}:{}
    lab.refresh({...neutral,...idle,smileTracks:null,...pose,...base})
    $('seek').value=last/(track.duration||1)
    $('seek').style.setProperty('--pos',(100*$('seek').value)+'%')
    $('token').textContent=[track.words[word]?.text,viseme].filter(Boolean).join(' · ')||'Repos'
    $('time').textContent=time(last)+' / '+time(track.duration)+' s'
  }
  function stop(){
    ++run;clearTimeout(watch);cancelAnimationFrame(frame);frame=0
    if(utter){utter=null;synth.cancel()}
    $('play').textContent='▶　Lire'
  }
  function ready(){
    stop()
    const silent=mode==='tension'||mode==='sourire'
    track=silent?gesture(mode,speed()):score($('line').value,speed())
    $('audio').disabled=silent
    $('tone').disabled=silent
    $('play').disabled=!track.duration
    show(0)
    status(silent?'Étude du mouvement · sans voix':voice()?'Prêt · '+voice().name:'Mode visuel · voix française locale indisponible')
  }
  function play(){
    if(utter||frame){stop();status('Arrêt sur image · relire depuis le début');return}
    const id=++run,local=voice(),talk=local&&$('audio').checked&&track.words.length
    let start,anchored=false,phase=0,previous=0
    $('play').textContent='Ⅱ　Figer'
    function animate(now){
      if(id!==run)return
      // Some voices deliver a whole batch of word marks late. Slew
      // towards the score rather than replaying a syllable backwards.
      const dt=Math.max(0,(now-previous)*.001)
      previous=now
      const error=offset+(now-start)*.001-(phase+dt)
      phase+=dt*(1+Math.max(-.55,Math.min(.6,error*8)))
      show(phase)
      if(phase<track.duration||utter)frame=requestAnimationFrame(animate)
      else{frame=0;$('play').textContent='▶　Relire'}
    }
    function launch(){
      if(id!==run)return
      clearTimeout(watch)
      start=previous=performance.now();offset=phase=0;frame=requestAnimationFrame(animate)
    }
    if(!talk){status('Lecture visuelle · sans audio');launch();return}
    const phrase=new SpeechSynthesisUtterance($('line').value)
    phrase.voice=local;phrase.lang=local.lang;phrase.rate=speed();utter=phrase
    status('Préparation de la voix locale…')
    phrase.onstart=()=>{if(id===run){launch();status('Voix locale · rythme estimé')}}
    phrase.onboundary=e=>{
      if(id!==run||!start||e.name!=='word')return
      const point=track.words.find(w=>e.charIndex>=w.index&&e.charIndex<w.index+w.text.length)
      if(!point)return
      const now=performance.now()
      if(point.end<phase-.1)return
      offset=point.start;start=now;anchored=true
      status('Recalage au mot · sons estimés')
    }
    phrase.onend=()=>{
      if(id!==run)return
      utter=null;stop();frame=0;show(track.duration)
      status(anchored?'Terminé · recalage au mot':'Terminé · rythme estimé')
    }
    const fallback=()=>{
      if(id!==run)return
      stop();$('audio').checked=false;play()
      status('Voix indisponible · lecture visuelle')
    }
    phrase.onerror=fallback
    watch=setTimeout(fallback,3000)
    try{synth.speak(phrase)}catch{fallback()}
  }
  for(const button of side.querySelectorAll('[data-case]'))button.onclick=()=>{
    mode=button.dataset.case
    for(const b of side.querySelectorAll('[data-case]'))b.setAttribute('aria-pressed',String(b===button))
    $('line').value=tests[mode];$('line').readOnly=['tension','sourire'].includes(mode);ready()
  }
  for(const button of main.querySelectorAll('[data-shot]'))button.onclick=()=>{
    shot=button.dataset.shot
    for(const b of main.querySelectorAll('[data-shot]'))b.setAttribute('aria-pressed',String(b===button))
    view()
  }
  $('profile').onchange=()=>{
    lab.refresh({...profiles[$('profile').value],mode:clay?'clay':'skin',motion:false})
    if(track)show(last)
    view()
  }
  $('clay').onclick=()=>{clay=!clay;$('clay').setAttribute('aria-pressed',String(clay));lab.refresh({mode:clay?'clay':'skin'})}
  $('line').oninput=ready;$('speed').onchange=ready;$('play').onclick=play
  $('audio').onchange=ready
  $('tone').onchange=()=>show(last)
  synth?.addEventListener('voiceschanged',()=>{
    if(!frame&&!utter&&voice()&&track?.words.length)status('Prêt · '+voice().name)
  })
  $('seek').oninput=()=>{stop();show(+$('seek').value*track.duration);status('Examen manuel · sans audio')}
  $('stop').onclick=()=>{stop();show(0);status('Retour au début')}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  window.addEventListener('pagehide',stop)
  $('profile').onchange()
  side.querySelector('[data-case]').click()
  main.querySelector('[data-shot]').click()
  new ResizeObserver(view).observe(main)
}
