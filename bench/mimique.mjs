import {makeRenderer} from '../src/render/renderer.js'
import {bounds,defaults,wrinkleKeys} from '../src/config.js'
import {express,studies,peak} from '../src/presence/mimic.js'
import {deformBrow,browShift} from '../src/render/brow-motion.js'
import {sequence} from './sequence.mjs'
import {sheetView} from './sheet-view.mjs'

const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),recording=sequence()
const configs=structuredClone(studies)
const keys=Object.keys(studies)
const query=new URLSearchParams(location.search)
const initialGesture=query.get('coins')==='front'?'hello':'focus'
let key=keys.includes(query.get('geste'))?query.get('geste'):initialGesture
// Macro views share the same eye, gesture and clock. The fold controls
// affect the two sides together and are scoped to this study.
const regions={
  tempe:{field:'temporalFolds',label:'Tempe',panX:12.5,panY:0,zoom:6.4},
  nez:{field:'nasalFolds',label:'Coin interne',panX:-14,panY:-1,zoom:6.4},
  bas:{field:'lowerFolds',label:'Sous l’œil',panX:1.6,panY:-5,zoom:5},
  haut:{field:'upperFolds',label:'Sous l’arcade',panX:.6,panY:7,zoom:4.15},
  front:{field:'foreheadFolds',label:'Front',panX:.6,panY:18,zoom:4.1},
  joue:{field:'cheekFolds',label:'Pommette',panX:4,panY:-7,zoom:4.6}
}
let region=Object.hasOwn(regions,query.get('coins'))?query.get('coins'):'tempe'
const skin={relief:1}
for(const field of [...wrinkleKeys,'skinTension','skinGravity','skinViscosity']){
  const value=Number(query.get(field)),[lo,hi]=bounds[field]
  skin[field]=query.get(field)?.trim()&&Number.isFinite(value)?Math.min(hi,Math.max(lo,value)):defaults[field]
}
for(const p of Object.values(configs))Object.assign(p,skin)
let mode='full',gain=1,now=0,playing=false,previous=0,renderer,dirty=true,blind=null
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
if(location.protocol==='file:'){
  $('films').href='./films.html#peau'
}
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
    if(parent==='cornerSliders'||parent==='material'){
      // Material edits must not move the playhead or alter the selected gesture.
      if(parent==='cornerSliders')pressed($('noCorner'),false)
      sync();dirty=true
      return
    }
    sync()
    if(!playing&&(name==='rise'||now<=current().onset||now>=current().duration-.1))summit()
    if(!playing&&(mode==='base'||name==='tight'))choose('full')
    dirty=true
  }
  sliders.push(sync)
}
for(const {field,label} of Object.values(regions))slider('cornerSliders',field,label,0,Math.max(150,Math.ceil(skin[field]*100)),1,'%',100)
slider('mix','gain','Intensité',0,150,1,'%',100)
slider('mix','asym','G ← biais → D',-100,100,1,'%')
slider('mix','delay','Décalage D',-30,30,1,'ms')
slider('zones','inner','Tête',-1.2,1.4,.01,'mm')
slider('zones','body','Milieu',-1.2,1.4,.01,'mm')
slider('zones','tail','Queue',-1.2,1.4,.01,'mm')
slider('folds','knit','Resserrement',0,1.2,.01,'mm')
slider('material','skinGravity','Gravité',0,Math.max(200,Math.ceil(skin.skinGravity*100)),1,'%',100)
slider('material','skinViscosity','Viscosité',0,100,1,'%',100)
slider('material','skinTension','Tension peau',0,100,1,'%',100)
$('skinTension').setAttribute('aria-label','Tension de la peau')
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
  describe()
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
$('reset').onclick=()=>{configs[key]={...studies[key],...skin};gain=1;pressed($('smooth'),false);pressed($('noCorner'),false);select(key);choose('full')}
$('again').onclick=replay
$('peak').onclick=summit
$('play').onclick=()=>{
  if(playing)return transport(false)
  if(now>=current().duration-.001||Math.abs(now-peak(current())-(key==='visit'?recording.arrival:0))<.001)now=0
  transport(true)
}
$('time').oninput=()=>{transport(false);now=+$('time').value/1000}
function describe(){
  const local=on('corners')&&!on('mesh')
  $('cornerPanel').hidden=!local
  $('lab').href=(location.protocol==='file:'?'./EyeSeeYou.html':'../v5.15/')+'?lab='+(local?'wrinkles':'glabella')
  $('about').textContent=local?
    'Compare les plis à l’arrêt. Pour la viscosité, lance la lecture au ralenti. Salutation soulève le front, Concentration resserre les paupières.':hints[key]
}
function focusRegion(id){
  region=id
  for(const [k,{field}] of Object.entries(regions)){
    pressed(regionButtons[k],id===k)
    $(field).closest('.param').classList.toggle('active',id===k)
  }
  dirty=true
}
const regionButtons={}
for(const [id,{label}] of Object.entries(regions)){
  const b=button('regions',label,()=>focusRegion(id))
  b.id=id==='front'?'forehead':id // #front already resets the mesh camera.
  regionButtons[id]=b
}
focusRegion(region)
const cameras=['zoom','bridge','corners']
for(const id of [...cameras,'hair','clay','smooth','raking','noCorner'])$(id).onclick=()=>{
  pressed($(id),!on(id))
  if(cameras.includes(id)){
    for(const other of cameras)if(other!==id)pressed($(other),false)
    describe()
  }
  dirty=true
}
if(query.has('coins'))pressed($('corners'),true)
else if(query.has('glabelle'))pressed($('bridge'),true)
const photoHelp=$('help').textContent
let mesh
function showMesh(){
  const visible=!blind&&on('mesh')
  describe()
  $('mesh').hidden=!!blind
  $('meshTools').hidden=$('meshHint').hidden=!visible
  $('photoTools').hidden=visible
  $('help').textContent=visible?'Glisse pour tourner la peau. Sélectionne un sommet pour le suivre ou le fond pour revenir au maximum.':photoHelp
  if(visible){
    mesh??=sheetView($('tools'),$('front'),$('depthScale'),$('event'),$('measure'))
    canvas.after(mesh.canvas)
  }else mesh?.canvas.remove()
  dirty=true
}
$('mesh').onclick=()=>{pressed($('mesh'),!on('mesh'));showMesh()}
if(query.has('maillage')){pressed($('mesh'),true);showMesh()}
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
  showMesh()
  document.querySelector('aside').scrollTop=0
}
$('reveal').onclick=()=>{$('result').textContent=blind.order.map((v,i)=>letters[i]+' · '+labels[v]).join('\n')}

function draw(){
  const visit=key==='visit',p=current()
  const base=recording.sample(now,visit)
  const frame=express(base,p,{mode,gain,arrival:visit?recording.arrival:null})
  const center=on('bridge'),close=on('zoom'),density=on('hair')?0:defaults.browHair
  const config={...defaults,quality:'max',grain:false,browHair:density,browHairR:density,
    skinGravity:p.skinGravity,skinViscosity:p.skinViscosity,skinTension:p.skinTension,
    glabellaGain:on('smooth')?0:p.relief,angle:on('raking')?68:defaults.angle,
    focus:close?1:0,zoom:center?2.19:close?2.36:1,panY:center?9.1:close?6.6:1,diagnostic:on('clay')?'clay':'beauty'}
  const local=on('corners')&&!on('mesh')
  if(local){
    const {panX,panY,zoom}=regions[region]
    Object.assign(config,{focus:1,panX,panY,zoom,inspectSkin:region==='front'})
    for(const {field} of Object.values(regions))config[field]=config[field+'R']=on('noCorner')?0:p[field]
  }
  const stats=renderer.render(frame,config,Math.min(2,window.devicePixelRatio,1550/canvas.clientWidth))
  const place=Math.round(now*1000)
  $('time').value=String(place)
  $('clock').value=now.toFixed(2).replace('.',',')+' s'
  if(!blind&&on('mesh')){
    mesh.draw(renderer.glabella)
    dirty=false
    return
  }
  $('event').textContent=blind?'Essai '+letters[blind.order.indexOf(mode)]:visit?base.state:'Fixation stable'
  const shift=e=>e.brow?browShift(2,0,e.brow).dy:0
  const mm=n=>(Math.abs(n)<.005?0:n).toFixed(2).replace('.',',')
  $('measure').textContent=blind?'':local?
    regions[region].label+' · '+Math.round(100*config[regions[region].field])+' %':center?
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
  renderer=await makeRenderer(canvas,deformBrow)
  select(key);choose(mode)
  draw()
  $('status').hidden=true
  requestAnimationFrame(tick)
}
start().catch(e=>{$('status').textContent=e.message;console.error(e)})
