import {makeRenderer} from '../src/render/renderer.js'
import {defaults} from '../src/config.js'
import {express,studies,peak} from '../src/presence/mimic.js'
import {deformBrow,browShift} from '../src/render/brow-motion.js'
import {sequence} from './sequence.mjs'

const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),recording=sequence()
const configs=structuredClone(studies)
const keys=Object.keys(studies)
const query=new URLSearchParams(location.search)
let key=keys.includes(query.get('geste'))?query.get('geste'):'focus'
for(const p of Object.values(configs))p.relief=1
let mode='full',gain=1,now=0,playing=false,previous=0,render,dirty=true,blind=null
const current=()=>configs[key]
const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value))
const on=id=>$(id).getAttribute('aria-pressed')==='true'
const labels={base:'Regard seul',brows:'Regard et sourcils',full:'Regard, sourcils et paupières'}
const hints={
  hello:'Un bref relèvement des deux côtés. Observe la tête du sourcil au retour.',
  query:'Le milieu et la queue montent davantage à droite. Les yeux restent fixés sur toi.',
  focus:'Fais varier le resserrement. Passe en vue Glabelle pour suivre la formation des plis entre les sourcils.',
  visit:'Un visiteur simulé apparaît à 0,48 s et repart à 4,04 s. Le geste répond au moteur d’attention.'
}
if(location.protocol==='file:')$('lab').href='./EyeSeeYou.html?lab=glabella'
function button(parent,text,click){
  const b=document.createElement('button')
  b.textContent=text;b.onclick=click;$(parent).append(b)
  return b
}
const sliders=[]
function slider(parent,name,title,min,max,step,unit,scale=1){
  const row=document.createElement('label')
  row.className='param'
  const input=document.createElement('input'),out=document.createElement('output')
  Object.assign(input,{id:name,type:'range',min,max,step})
  input.setAttribute('aria-label',title)
  out.htmlFor.add(name)
  row.append(title,input,out);$(parent).append(row)
  function sync(){
    const n=(name==='gain'?gain:current()[name])*scale
    input.value=String(n)
    out.value=n.toFixed(unit==='mm'?2:0).replace('.',',')+' '+unit
  }
  input.oninput=()=>{
    if(name==='gain')gain=+input.value/scale
    else current()[name]=+input.value/scale
    if(name==='relief')pressed($('smooth'),false)
    sync()
    if(!playing&&(name==='rise'||now<=current().onset||now>=current().duration-.1))summit()
    if(!playing&&(mode==='base'||name==='tight'))choose('full')
    dirty=true
  }
  sliders.push(sync)
}
slider('mix','gain','Intensité',0,150,1,'%',100)
slider('mix','asym','G ← biais → D',-100,100,1,'%')
slider('mix','delay','Décalage D',-30,30,1,'ms')
slider('zones','inner','Tête',-1.2,1.4,.01,'mm')
slider('zones','body','Milieu',-1.2,1.4,.01,'mm')
slider('zones','tail','Queue',-1.2,1.4,.01,'mm')
slider('folds','knit','Resserrement',0,1.2,.01,'mm')
slider('folds','relief','Relief des plis',0,150,1,'%',100)
slider('zones','tight','Paupière',0,28,1,'%',100)
$('tight').setAttribute('aria-label','Tension de la paupière inférieure')
$('tight').title='Part de la course restante du bord inférieur'
$('delay').title='Valeur positive, la droite suit. Valeur négative, la gauche suit.'
slider('speed','rise','Montée',90,800,5,'ms',1000)

const gestureButtons=keys.map(k=>button('gestures',studies[k].name,()=>select(k)))
function select(k){
  key=k
  gestureButtons.forEach((b,i)=>pressed(b,keys[i]===key))
  $('about').textContent=hints[key]
  $('time').max=Math.round(current().duration*1000)
  for(const sync of sliders)sync()
  summit()
}
function transport(go){
  playing=go;previous=performance.now()
  $('play').textContent=go?'Pause':'Lecture'
  dirty=true
}
function summit(){
  transport(false)
  now=peak(current())+(key==='visit'?recording.arrival:0)
}
function choose(next){
  mode=next
  for(const b of $('modes').children)pressed(b,b.dataset.mode===mode)
  dirty=true
}
function replay(){now=0;transport(true)}
for(const b of $('modes').children)b.onclick=()=>choose(b.dataset.mode)
$('reset').onclick=()=>{configs[key]={...studies[key],relief:1};gain=1;pressed($('smooth'),false);select(key);choose('full')}
$('again').onclick=replay
$('peak').onclick=summit
$('play').onclick=()=>{
  if(playing)return transport(false)
  if(now>=current().duration-.001||Math.abs(now-peak(current())-(key==='visit'?recording.arrival:0))<.001)now=0
  transport(true)
}
$('time').oninput=()=>{transport(false);now=+$('time').value/1000}
for(const id of ['hair','clay','zoom','bridge','smooth','raking'])$(id).onclick=()=>{
  pressed($(id),!on(id))
  if(id==='zoom')pressed($('bridge'),false)
  if(id==='bridge')pressed($('zoom'),false)
  dirty=true
}
if(query.has('glabelle'))pressed($('bridge'),true)
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&e.target===document.body){e.preventDefault();$('play').click()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)transport(false)})
new ResizeObserver(()=>{dirty=true}).observe(canvas)

const letters=['A','B','C']
function trial(i){
  choose(blind.order[i])
  for(const [j,b] of [...$('letters').children].entries())pressed(b,i===j)
  replay()
}
$('blind').onclick=()=>{
  if(blind){
    const keep=blind.saved
    blind=null;choose(keep);summit()
  }else{
    const order=Object.keys(labels)
    for(let i=2;i>=1;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[order[i],order[j]]=[order[j],order[i]]
    }
    blind={order,saved:mode}
    $('letters').replaceChildren()
    letters.forEach((name,i)=>button('letters',name,()=>trial(i)))
    $('result').textContent=''
    trial(0)
  }
  pressed($('blind'),!!blind)
  $('blind').textContent=blind?'Quitter l’essai':'Essai à l’aveugle'
  $('trial').hidden=!blind
  $('editor').hidden=$('modes').hidden=$('help').hidden=!!blind
  document.querySelector('aside').scrollTop=0
}
$('reveal').onclick=()=>{$('result').textContent=blind.order.map((v,i)=>letters[i]+' · '+labels[v]).join('\n')}

function draw(){
  const visit=key==='visit',p=current()
  const base=recording.sample(now,visit)
  const frame=express(base,p,{mode,gain,arrival:visit?recording.arrival:null})
  const center=on('bridge'),close=on('zoom'),density=on('hair')?0:defaults.browHair
  const config={...defaults,quality:'max',grain:false,browHair:density,browHairR:density,
    glabellaGain:on('smooth')?0:p.relief,angle:on('raking')?68:defaults.angle,
    focus:close?1:0,zoom:center?2.19:close?2.36:1,panY:center?9.1:close?6.6:1,diagnostic:on('clay')?'clay':'beauty'}
  const stats=render(frame,config,Math.min(2,window.devicePixelRatio,1550/canvas.clientWidth))
  const place=Math.round(now*1000)
  $('time').value=String(place)
  $('clock').value=now.toFixed(2).replace('.',',')+' s'
  $('event').textContent=blind?'Essai '+letters[blind.order.indexOf(mode)]:visit?base.state:'Fixation stable'
  const shift=e=>e.brow?browShift(2,0,e.brow).dy:0
  const mm=n=>(Math.abs(n)<.005?0:n).toFixed(2).replace('.',',')
  $('measure').textContent=blind?'':center?
    'Compression '+(100*stats.compression).toFixed(1).replace('.',',')+' % · '+mm(stats.convergence)+' mm':
    'Milieu visé · G '+mm(shift(frame.left))+' / D '+mm(shift(frame.right))+' mm'
  dirty=false
}
function tick(t){
  if(playing){
    const dt=Math.max(0,Math.min(.1,(t-previous)/1000))
    now=Math.min(current().duration,now+dt*Number($('rate').value))
    previous=t
    if(now>=current().duration)transport(false)
    dirty=true
  }
  if(dirty)draw()
  requestAnimationFrame(tick)
}
async function start(){
  const renderer=await makeRenderer(canvas,deformBrow)
  render=renderer.render
  select(key);choose(mode)
  draw()
  $('status').hidden=true
  requestAnimationFrame(tick)
}
start().catch(e=>{$('status').textContent=e.message;console.error(e)})
