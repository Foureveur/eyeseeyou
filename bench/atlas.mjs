import {atlasRenderer} from './atlas-gl.mjs'
import {base,hasBase,baseKeys,options,forgetBase,restoreBases,resetMissing} from '../src/cranial.js'
import {calibration} from './calibrate.mjs'
import {geometry,prepareMesh,available,releaseMesh} from './atlas-model.mjs'
import {exportOBJ} from './atlas-export.mjs'
import {choices,defaults,skulls,skullKeys,normalize,ranges,bounds,bySide} from '../src/config.js'
import {nativeDistance} from '../src/render/atlas.js'

const el=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),list=el('model')
const views={front:[0,0],three:[-.63,.085],side:[-Math.PI/2,0],rear:[Math.PI,0]}
const params=new URLSearchParams(location.search)
let selected='female',tool,lastPreview
let c=null,renderer,dirty=false,upload=false,view='three',focus=false,scale=1
const camera={wire:false,eyes:[],cutY:null}
function fail(e){el('error').hidden=false;el('error').textContent=e.message}
function pose(name){
  view=name
  if(name)[camera.yaw,camera.pitch]=views[name]
  for(const key of Object.keys(views))el(key).setAttribute('aria-pressed',String(name===key))
  invalidate()
}
function invalidate(){
  if(dirty)return
  dirty=true
  requestAnimationFrame(()=>{
    dirty=false
    // At most one geometry upload per frame during a slider gesture.
    if(tool?.draw())return
    if(upload){
      if(!available(selected)){
        const key=selected
        prepareMesh(key).then(()=>{if(key===selected)invalidate()}).catch(fail)
        return
      }
      const mesh=geometry(c,selected)
      el('count').textContent=(mesh[1].length/3).toLocaleString('fr-FR')+' triangles'
      renderer.upload(...mesh);upload=false
    }
    camera.zoom=scale*(focus?Math.min(2.48,1.3*Math.max(1,canvas.clientWidth/canvas.clientHeight)):1)
    camera.center=focus?[0,0,0]:null
    renderer.draw(camera)
  })
}
function eyes(){
  const show=el('globes').getAttribute('aria-pressed')==='true'
  el('markers').hidden=!show
  const gap=c?.distance??base(selected).distance
  camera.eyes=show?[-1,1].map(s=>{
    if(!c)return [s*gap/2,0,0,12]
    const eye=bySide(c,s)
    const drift=c.symmetry==='natural'?.1*c.asymmetry*s:0
    return [s*gap/2,eye.join[2]+drift,-eye.globeDepth,c.globeRadius]
  }):[]
  invalidate()
}
function toggle(key,initial,action){
  let on=initial
  const set=v=>{on=v;el(key).setAttribute('aria-pressed',String(on));action(on);invalidate()}
  el(key).onclick=()=>set(!on)
  set(on)
  return set
}
const groups=[
  ['Orbites et nez',{distance:'Écart',orbitScale:'Hauteur orbitale',orbitalRim:'Rebord osseux',noseWidth:'Largeur du nez',noseBridge:'Arête du nez'}],
  ['Tempes et pommettes',{faceCurve:'Courbure',templeStart:'Départ tempe',templeDepth:'Recul tempe',cheekVolume:'Pommettes',cheekHeight:'Hauteur joue'}],
  ['Voûte et front',{cranialWidth:'Largeur',vaultHeight:'Hauteur',vaultDepth:'Profondeur',foreheadSlope:'Pente du front',browProjection:'Arcades'}],
  ['Mandibule',{jawWidth:'Largeur',chinHeight:'Hauteur menton',chinDepth:'Saillie menton'}]
]
const mm=new Set(['distance','templeStart','cheekHeight','noseWidth','foreheadSlope','browProjection','chinHeight','chinDepth'])
let scan=sourceShape('female')
function sourceShape(id){return {...skulls.scan[1],baseId:id,donorId:id==='male'?'female':'male',boneBlend:0,boneZone:'brow',distance:base(id).distance}}
const values=config=>Object.fromEntries([...skullKeys,...baseKeys].map(k=>[k,config[k]]))
const format=x=>String(x).replace('.',',')
const status=message=>{el('status').textContent=message}

// The URL token is used only for the handshake. Profile storage, export
// parameters and messages back to the lab never contain the token.
function linkLab(token){
  if(typeof token!=='string'||!token||!('BroadcastChannel' in window))return
  const port=new BroadcastChannel('eye-section-'+token),apply=el('apply')
  apply.hidden=false
  let pending
  function wait(){
    apply.disabled=true
    pending=setTimeout(()=>status('Labo déconnecté. Rouvre le crâne depuis le labo.'),3000)
  }
  port.onmessage=({data})=>{
    if(!['connected','applied','locked','symmetry','missing'].includes(data))return
    clearTimeout(pending)
    apply.disabled=data==='symmetry'
    status({
      connected:'Crâne relié au labo',
      missing:'Stockage non partagé. Ouvre les deux fenêtres avec le serveur local.',
      applied:'Morphologie appliquée. Annulation dans le labo.',
      locked:'Le labo conserve les paramètres verrouillés.',
      symmetry:'Symétrie modifiée. Rouvre le crâne depuis le labo.'
    }[data])
  }
  apply.onclick=()=>{wait();port.postMessage(values(c??scan))}
  wait()
  port.postMessage('ready')
  window.addEventListener('pagehide',()=>{
    clearTimeout(pending)
    port.postMessage('close')
    port.close()
  },{once:true})
}

function createFields(adjust,reset){
  const updates=[]
  for(const [index,[title,fields]] of groups.entries()){
    const details=document.createElement('details'),summary=document.createElement('summary')
    details.open=index===0
    summary.textContent=title
    details.append(summary)
    for(const [key,name] of Object.entries(fields)){
      const [min,max,step]=ranges[key],[lo,hi]=bounds[key]
      const row=document.createElement('div'),label=document.createElement('label')
      const range=document.createElement('input'),input=document.createElement('input')
      const unit=document.createElement('small')
      row.className='field'
      label.textContent=name;label.htmlFor=key
      unit.textContent=mm.has(key)?'mm':'×'
      Object.assign(range,{id:key,type:'range',min,max,step})
      Object.assign(input,{id:'num-'+key,type:'text',inputMode:'decimal',autocomplete:'off',spellcheck:false})
      input.title='De '+format(lo)+' à '+format(hi)+' '+unit.textContent
      input.setAttribute('aria-label',title+' · '+name+' · '+unit.textContent)
      // Collapse a whole drag into one undo step. Separate keyboard
      // changes are independent even when the range keeps focus.
      let gesture
      range.oninput=()=>{gesture??={};adjust(key,+range.value,gesture)}
      range.onchange=range.onblur=()=>{gesture=null}
      const number=()=>{
        const raw=input.value.trim().replace(',','.')
        return raw?Number(raw):NaN
      }
      input.onfocus=()=>input.select()
      input.onblur=()=>{
        const x=number()
        if(Number.isFinite(x)){
          adjust(key,Math.max(lo,Math.min(hi,x)))
          if(x<lo||x>hi)status(name+' · '+input.title)
        }else status('Saisir une valeur numérique')
        input.value=format((c??scan)[key])
      }
      input.onkeydown=e=>{
        if(e.key==='Escape')input.value=format((c??scan)[key])
        if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();input.blur()}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault()
          const x=Number.isFinite(number())?number():(c??scan)[key]
          const delta=step*(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:e.altKey?.1:1)
          adjust(key,Math.max(lo,Math.min(hi,+(x+delta).toFixed(5))))
          input.value=format((c??scan)[key])
        }
      }
      updates.push((current,ref)=>{
        const value=current[key]
        range.value=value
        range.setAttribute('aria-valuetext',format(value)+' '+unit.textContent)
        if(input!==document.activeElement)input.value=format(value)
        row.classList.toggle('changed',value!==ref[key])
      })
      row.append(label,range,input,unit)
      details.append(row)
    }
    const restore=document.createElement('button')
    restore.className='restore';restore.textContent='Rétablir ce groupe'
    const keys=Object.keys(fields)
    restore.onclick=()=>reset(keys)
    updates.push((current,ref)=>{restore.disabled=keys.every(k=>current[k]===ref[k])})
    details.append(restore)
    el('fields').append(details)
  }
  return (current,ref)=>{for(const update of updates)update(current,ref)}
}

function editor(){
  let incoming,token
  if(location.hash.length>1)try{
    const options=JSON.parse(decodeURIComponent(location.hash.slice(1)))
    incoming=normalize(options)
    if(resetMissing(incoming))status("Base locale absente. Retour au scanner.")
    token=options.token
  }catch{status('Réglages illisibles. Retour au scanner.')}
  const storage='partiqle.eye5.skulls.1'
  const profiles=[]
  let draft
  function restore(raw){
    if(!raw||!skullKeys.every(k=>Number.isFinite(raw[k])))return
    const config=normalize({...defaults,...raw})
    if(resetMissing(config))return
    return values(config)
  }
  try{
    const stored=JSON.parse(localStorage.getItem(storage)||'{}')
    draft=restore(stored.draft)
    if(Array.isArray(stored.profiles))for(const entry of stored.profiles){
      const shape=restore(entry?.shape)
      if(shape&&typeof entry.name==='string')profiles.push({name:entry.name,shape})
    }
  }catch{status('Mémoire locale indisponible.')}
  function persist(){
    try{
      localStorage.setItem(storage,JSON.stringify({profiles,draft}))
    }catch{status('Copie en mémoire seulement. Le stockage local est indisponible.')}
  }
  if(incoming)list.add(new Option('Morphologie du labo','lab'))
  for(const [id,[label]] of Object.entries(skulls))if(id!=='scan')list.add(new Option(label+' · adaptation',id))
  const custom=new Option('Sur mesure','custom')
  const personal=document.createElement('optgroup')
  personal.label='Mes morphologies'
  list.append(custom,personal)
  function library(){
    personal.replaceChildren()
    profiles.forEach(({name},i)=>personal.append(new Option(name,'user'+i)))
    personal.hidden=!profiles.length
  }
  library()
  const undo=[],redo=[]
  let state,lastGesture
  const fields=createFields((key,x,gesture)=>{
    if(state.shape[key]!==x)change({...state,shape:{...state.shape,[key]:x}},gesture)
  },keys=>{
    const shape={...state.shape}
    for(const k of keys)shape[k]=state.ref[k]
    change({...state,shape})
  })
  // Each selection becomes the reference for per-group resets. Only the
  // untouched scanner uses the unwarped mesh, including after an undo.
  function selection(id){
    if(id==='custom')return {id:'source',ref:sourceShape(draft.baseId),shape:draft}
    const ref=id==='source'?scan:id==='lab'?values(incoming):
      id.startsWith('user')?profiles[Number(id.slice(4))].shape:{...scan,...skulls[id][1]}
    return {id,ref,shape:ref}
  }
  function show(next){
    state=next
    const {id,shape,ref}=state
    selected=shape.baseId
    scan=sourceShape(selected)
    const edited=[...skullKeys,...baseKeys].some(k=>shape[k]!==ref[k])
    const raw=!edited&&id==='source'
    c=raw?null:{...(incoming??defaults),...shape}
    if(edited){draft=shape;persist()}
    custom.hidden=custom.disabled=!draft
    custom.textContent=edited?'Sur mesure':'Dernière modification'
    list.value=edited?'custom':id
    fields(shape,ref)
    el('baseId').value=selected
    el('donorId').value=shape.donorId
    el('boneZone').value=shape.boneZone
    el('boneBlend').value=shape.boneBlend*100
    el('num-boneBlend').value=format(+(shape.boneBlend*100).toFixed(3))
    el('noBlend').disabled=shape.boneBlend===0
    el('blendNote').textContent=shape.donorId===selected?'Choisis une autre base pour voir un changement.':'Transfert du relief local sur le maillage et les appuis de la peau.'
    const record=base(selected)
    el('provenance').textContent=record.kind+' · écart estimé '+format(record.distance)+' mm'
    el('forgetBase').hidden=!selected.startsWith('local-')
    for(const k of ['jawWidth','chinHeight','chinDepth'])el(k).disabled=el('num-'+k).disabled=!record.jaw
    el('jawWidth').closest('details').hidden=!record.jaw
    el('source').disabled=raw
    el('undo').disabled=!undo.length
    el('redo').disabled=!redo.length
    el('remove').hidden=!list.value.startsWith('user')
    el('remove').textContent='Supprimer ce profil'
    el('caption').textContent=raw?(record.jaw?'Proportions conservées · mandibule séparée.':'Proportions conservées · sans mandibule séparée.'):
      'Étude artistique · écart des globes '+format(shape.distance)+' mm.'
    el('section').hash=encodeURIComponent(JSON.stringify(shape))
    upload=true
    eyes()
  }
  function change(next,gesture){
    if(!gesture||gesture!==lastGesture){
      undo.push(state)
      if(undo.length>80)undo.shift()
    }
    lastGesture=gesture
    redo.length=0
    status('')
    show(next)
  }
  function move(from,to){
    if(!from.length)return
    to.push(state)
    lastGesture=null
    status('')
    show(from.pop())
  }
  el('undo').onclick=()=>move(undo,redo)
  el('redo').onclick=()=>move(redo,undo)
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&e.target.type!=='text'){
      e.preventDefault()
      el(e.shiftKey?'redo':'undo').click()
    }
  })
  function refresh(){
    options(el('baseId'),selected)
    options(el('donorId'),state?.shape.donorId||scan.donorId)
  }
  refresh()
  function switchBase(id){
    const ref=sourceShape(id)
    change({id:'source',shape:ref,ref})
  }
  el('baseId').onchange=e=>switchBase(e.target.value)
  for(const [k,v] of Object.entries(choices.boneZone))el('boneZone').add(new Option(v,k))
  function adjust(k,value,gesture){change({...state,shape:{...state.shape,[k]:value}},gesture)}
  for(const id of ['boneZone','donorId'])el(id).onchange=e=>adjust(id,e.target.value)
  let mixDrag
  el('boneBlend').oninput=e=>adjust('boneBlend',+e.target.value/100,mixDrag??={})
  el('boneBlend').onchange=()=>{mixDrag=null}
  el('num-boneBlend').onchange=e=>{
    const v=Number(e.target.value.replace(',','.'))
    if(Number.isFinite(v))adjust('boneBlend',Math.max(0,Math.min(1.5,v/100)))
    e.target.value=format(+(state.shape.boneBlend*100).toFixed(3))
  }
  el('num-boneBlend').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  el('noBlend').onclick=()=>adjust('boneBlend',0)
  let removeId
  el('forgetBase').onclick=async()=>{
    const id=selected
    if(removeId!==id){
      removeId=id;status('Clique encore pour retirer ce modèle et ses morphologies locales.')
      setTimeout(()=>{if(removeId===id){removeId=null;status('')}},4200)
      return
    }
    try{
      await forgetBase(id);releaseMesh(id)
      const affected=s=>s?.baseId===id||s?.donorId===id
      for(let i=profiles.length-1;i>=0;i--)if(affected(profiles[i].shape))profiles.splice(i,1)
      if(affected(draft))draft=null
      if(affected(incoming)){incoming=null;list.querySelector('[value=lab]')?.remove()}
      persist();library();refresh()
      switchBase('female');undo.length=redo.length=0;show(state)
      status('Base retirée de cet appareil.')
    }catch(error){status(error.message)}
  }
  tool=calibration({canvas,status,
    drawPreview(p,mesh,eyes){
      if(lastPreview!==p){renderer.upload(p,mesh.indices,mesh.ao,mesh.jawStart);lastPreview=p}
      return renderer.draw({...camera,zoom:scale,center:null,eyes,cutY:null})
    },
    renderPose(name){if(name){scale=1;pose(name)}else invalidate()},
    restore(){
      lastPreview=null;upload=true;scale=1;focus=false;el('focus').setAttribute('aria-pressed','false')
      pose('three')
    },
    save(id){refresh();switchBase(id);status('Base enregistrée sur cet appareil.')}
  })
  list.onchange=()=>change(selection(list.value))
  el('source').onclick=()=>change(selection('source'))
  el('exportOBJ').onclick=async()=>{
    try{await exportOBJ(geometry(c,selected),c,selected)}catch(e){status(e.message)}
  }
  function form(open){
    el('saveForm').hidden=!open
    el('remember').setAttribute('aria-expanded',String(open))
    el('remember').textContent=open?'Annuler':'＋ Mémoriser'
    if(open)el('profileName').focus()
    else el('remember').focus({preventScroll:true})
  }
  el('remember').onclick=()=>form(el('saveForm').hidden)
  el('profileName').onkeydown=e=>{if(e.key==='Escape')form(false)}
  el('saveForm').onsubmit=e=>{
    e.preventDefault()
    const base=el('profileName').value.trim()||'Ma morphologie'
    let name=base,n=1
    while(profiles.some(profile=>profile.name===name))name=base+' · '+(++n)
    profiles.push({name,shape:values(state.shape)})
    el('profileName').value=''
    form(false)
    library()
    change(selection('user'+(profiles.length-1)))
    status(name+' · enregistré localement')
    persist()
  }
  let confirm
  el('remove').onclick=()=>{
    const button=el('remove')
    if(button.textContent!=='Confirmer la suppression'){
      button.textContent='Confirmer la suppression'
      clearTimeout(confirm)
      confirm=setTimeout(()=>button.textContent='Supprimer ce profil',3500)
      return
    }
    clearTimeout(confirm)
    profiles.splice(Number(state.id.slice(4)),1)
    // Keep the displayed shape in the editor even after deleting its name.
    undo.length=redo.length=0
    library()
    show({id:'source',ref:scan,shape:state.shape})
    status('Profil supprimé')
    persist()
  }
  const id=params.get('form')
  if(hasBase(params.get('base')))scan=sourceShape(params.get('base'))
  show(selection(incoming?'lab':Object.hasOwn(skulls,id)&&id!=='scan'?id:'source'))
  linkLab(token)
}

function main(){
  renderer=atlasRenderer(canvas)
  editor()
  for(const key of Object.keys(views))el(key).onclick=()=>{tool.stopPicking();pose(key)}
  pose(Object.hasOwn(views,params.get('view'))?params.get('view'):'three')
  const orbit=toggle('focus',params.has('orbits'),on=>{focus=on;scale=1})
  toggle('globes',params.has('eyes'),eyes)
  toggle('wire',false,on=>camera.wire=on)
  toggle('cut',false,on=>{
    el('plane').hidden=!on
    camera.cutY=on?+el('plane').querySelector('input').value:null
  })
  el('plane').querySelector('input').oninput=e=>{
    camera.cutY=+e.target.value;el('mm').textContent=camera.cutY.toLocaleString('fr-FR')+' mm';invalidate()
  }
  el('reset').onclick=()=>{orbit(false);pose('three')}
  function rotate(x,y){
    camera.yaw+=x;camera.pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,camera.pitch+y));pose(null)
  }
  function magnify(ratio){scale=Math.max(.45,Math.min(6,scale*ratio));invalidate()}
  const track=new Map()
  const span=()=>{const [a,b]=track.values();return Math.hypot(a.x-b.x,a.y-b.y)}
  canvas.onpointerdown=e=>{if(tool.point(e))return;canvas.setPointerCapture(e.pointerId);track.set(e.pointerId,e)}
  canvas.onlostpointercapture=e=>track.delete(e.pointerId)
  canvas.onpointermove=e=>{
    const old=track.get(e.pointerId)
    if(!old)return
    const d=track.size===2?span():0
    track.set(e.pointerId,e)
    if(track.size===1)rotate(.008*(e.x-old.x),.008*(e.y-old.y))
    else if(d>2)magnify(span()/d)
  }
  canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))}
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key]
    if(delta){e.preventDefault();rotate(...delta)}
    if(e.key==='Home')el('reset').click()
    if(e.key==='+'||e.key==='-')magnify(e.key==='+'?1.12:1/1.12)
  }
  canvas.onwebglcontextlost=e=>e.preventDefault()
  canvas.onwebglcontextrestored=()=>{renderer=atlasRenderer(canvas);upload=true;invalidate()}
  new ResizeObserver(invalidate).observe(canvas)
}
restoreBases().then(main).catch(e=>{fail(e);console.error(e)})
