import {mountStage} from './home.js?v=1'
import {resetMissing} from './cranial.js'
import {installDrawing} from './drawing.js'
import {controls} from './controls.js'
import {Workspace} from './workspace.js'
import {eyeStyles,eyeDesign,fits} from './eye-styles.js'
import {gallery} from './gallery.js'
import {handles} from './handles.js'
import {pupilAmount} from './pupils.js'
import { ranges, defaults, presets, encode, decode, lights, copyShape, localKeys, browKeys, wrinkleKeys, keyFor, normalize } from './config.js'

const el=id=>document.getElementById(id)
const selectAll=s=>[...document.querySelectorAll(s)]
const visible=id=>!el(id).hidden
const click=(id,fn)=>el(id).addEventListener('click',fn)
const fixed=n=>n.toFixed(2)
const clamp=x=>Math.max(0,Math.min(1,x))
function download(blob,name){
  if(!blob) return
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function option(parent,value,text){
  parent.append(new Option(text,value))
}
let timer
export function notify(message,keep=false){
  clearTimeout(timer)
  el('message').textContent=message
  el('message').hidden=false
  if(!keep)timer=setTimeout(()=>el('message').hidden=true,3200)
}

export function laboratory(app){
  const c=app.config,cam=app.cam, canvas=el('scene')
  let captured=null, cut=.5, focusTab='mind', lastTap=-Infinity
  const history=[],ws=new Workspace(app.bench)
  let side=-1,syncDrawing,tool
  const draft=app.compare?null:ws.restore()
  if(draft&&resetMissing(draft))notify('Base locale absente · retour au scanner de référence')
  if(draft)app.configure({...draft,reduced:app.reduced||draft.reduced})
  if(app.home&&c.mode!=='interactive')app.configure({mode:'interactive'},app.preset)
  function selectSide(s){side=s;sync()}
  function focusBrow(s){
    if(tool.mode==='shape')return tool.brow(s)
    if(c.focus&&c.focus!==s)change({focus:s})
    selectSide(s)
  }
  function sculptBrow(){
    if(tool.mode==='shape')return endTool()
    toggleTool('shape')
    tool.brow(side)
  }
  const renderFields=controls({c,change,ws,side:()=>side,sync,save,notify,selectSide,focusBrow,sculptBrow})
  const selectPupil=gallery(el('shapes'),change)
  tool=handles(app,change,selectSide)
  syncDrawing=installDrawing(el('drawPanel'),drawing=>change({drawing,pupilShape:'custom'}))
  function updateStatus(){
    el('saved').textContent=app.bench?'Banc de poses':ws.failed?'Stockage indisponible':'Enregistré localement'
    el('storageNote').textContent=ws.failed?'Stockage local indisponible. Exporte un fichier JSON pour conserver cette étude.':'Dernier état sauvegardé dans ce navigateur. Exporte un JSON pour le transférer.'
    el('undo').disabled=!ws.undo.length
    el('redo').disabled=!ws.redo.length
    el('unlock').textContent='Tout déverrouiller · '+ws.locked.size
  }
  function save(){
    ws.save(c)
    updateStatus()
  }
  function sync(){
    renderFields()
    selectPupil(c.pupilShape)
    updateStatus()
    el('lab').classList.toggle('expert',ws.expert)
    el('expert').setAttribute('aria-pressed',String(ws.expert))
    el('drawPanel').hidden=!(c.pupilShape==='custom'||c.pupilOther==='custom')
    if(!el('drawPanel').hidden)syncDrawing(c.drawing)
    el('originalNotice').hidden=!c.legacy||app.sculpting
    el('compareLegacy').textContent=c.legacy?'Revenir au rendu V5.15.0':'Voir le rendu V5 à pose identique'
    el('sides').hidden=c.symmetry!=='free'
    el('leftEye').setAttribute('aria-pressed',String(side===-1))
    el('rightEye').setAttribute('aria-pressed',String(side===1))
    for(const k of ['tissueDepth','volumeRigidity','skinGravity','skinViscosity']){
      el('set-'+k).closest('.field').hidden=!c.skinContact||!c.volumetric
    }
    el('set-volumetric').disabled=!c.skinContact
    el('set-noseReveal').disabled=el('num-noseReveal').disabled=!c.showNose
    el('set-asymmetry').closest('.field').hidden=c.symmetry!=='natural'
    el('set-pupilDelay').closest('.field').hidden=c.pupilReact!=='contact'
    el('set-pupilGain').closest('.field').hidden=c.mode==='manual'
    el('manual').hidden=c.mode!=='manual'
    el('visitor').hidden=c.mode!=='interactive'
    el('behaviour').hidden=c.mode==='manual'
    el('dynamics').hidden=c.mode==='manual'
    el('play').disabled=el('step').disabled=app.sculpting
    el('blink').disabled=app.sculpting||c.mode==='manual'
    el('play').textContent=app.paused?'Lecture':'Pause'
    el('hold').textContent=captured?'Libérer A':'Figer A'
    el('hold').setAttribute('aria-pressed',String(!!captured))
    const {state,message}=cam.status
    const cameraOn=['live','starting'].includes(state)
    el('pointerMode').setAttribute('aria-pressed',String(app.followPointer&&!app.paused))
    el('pointerMode').lastChild.textContent=app.paused?'Reprendre':'Pointeur'
    el('autoMode').setAttribute('aria-pressed',String(c.mode==='auto'))
    el('cameraMode').setAttribute('aria-pressed',String(cameraOn))
    el('cameraMode').querySelector('span').textContent=cameraOn?'Couper':'Caméra'
    document.body.classList.toggle('using-pointer',app.followPointer)
    el('cam').textContent=['live','starting'].includes(state)?'Couper la caméra':'Activer la caméra'
    el('cameraNote').textContent=state==='off'?'Sans caméra, le regard suit le pointeur puis retrouve son autonomie.':message
    el('optical').hidden=state!=='live'
    el('set-reflection').disabled=state!=='live'
    el('align').disabled=!c.tracking
    syncLooks()
    if(!captured)el('baseline').hidden=el('divider').hidden=true
    tool.render()
  }
  function change(params,preset,key=''){
    ws.before(c,key)
    if(params.diagnostic==='fibres')Object.assign(params,{muscles:true,skinContact:true,volumetric:true,bareSkull:false,legacy:false})
    if(c.diagnostic==='fibres'&&(params.muscles===false||params.skinContact===false||params.volumetric===false))params.diagnostic='beauty'
    if(params.zoom>1.65 && (params.focus??c.focus)===0)params.focus=-1
    if(params.focus===0 && (params.zoom??c.zoom)>1.65)params.zoom=1
    if(params.zoom<=1.05 && !('focus' in params))params.focus=0
    if(params.symmetry==='free'&&c.symmetry!=='free'&&Object.keys(params).length===1){
      // A paired edit never overwrites an existing independent right eye.
      // In Natural mode point edits already belong to their own eye.
      const fields=localKeys.filter(k=>!k.startsWith('knot')&&!browKeys.includes(k)&&!wrinkleKeys.includes(k))
      if(wrinkleKeys.every(k=>c[k+'R']===defaults[k]))for(const k of wrinkleKeys)params[k+'R']=c[k]
      if(c.symmetry==='mirror'&&browKeys.every(k=>c[k+'R']===defaults[k]))for(const k of browKeys)params[k+'R']=c[k]
      if(fields.every(k=>c[k+'R']===defaults[k+'R']))for(const k of fields)params[k+'R']=c[k]
    }
    if(!('legacy' in params)&&c.legacy)params.legacy=false
    const checked={...c,...params}
    if(resetMissing(checked)){params=checked;notify('Base locale absente · retour au scanner de référence')}
    app.configure(params,preset)
    sync()
    save()
  }
  function goBack(back){
    const previous=ws.move(c,back)
    if(previous){
      if(resetMissing(previous))notify('Modèle retiré de la bibliothèque · ossature actualisée')
      app.configure(previous);sync();save()
    }
  }
  function endTool(){tool.set('');sync()}
  function toggleTool(name){
    if(captured)clearComparison()
    if(c.legacy&&name!=='shape')change({legacy:false})
    tool.set(tool.mode===name?'':name)
    sync()
  }
  click('sculpt',()=>toggleTool('shape'))
  click('moveLight',()=>toggleTool('light'))
  click('leftEye',()=>{side=-1;sync()})
  click('rightEye',()=>{side=1;sync()})
  click('copyRight',()=>change(copyShape(c)))
  click('copyLeft',()=>change(copyShape(c,true)))
  click('expert',()=>{
    ws.expert=!ws.expert
    if(!ws.expert)endTool()
    sync();save()
  })
  click('compareLegacy',()=>change({legacy:!c.legacy}))
  click('upgrade',()=>change({legacy:false}))
  click('undo',()=>goBack(true))
  click('redo',()=>goBack(false))
  click('unlock',()=>{ws.locked.clear();sync();save()})
  click('randomize',()=>{
    const result={}
    for(const k of ['width','opening','tilt','upperArc','lowerArc','peak','nasal','temporal','foldHeight','foldDepth','pouch','lidThickness','wrapGlobe','browPad','radius','length','skinFlush']){
      const [a,b]=ranges[k]
      const target=keyFor(c,k,side)
      if(!ws.locked.has(target))result[target]=+(defaults[k]+(Math.random()-.5)*(b-a)*.47).toFixed(3)
    }
    change(result)
  })
  click('align',()=>{
    const face=cam.sample()
    if(!face)return notify('Aucun visage visible')
    change({zeroX:+fixed(face.x),zeroY:+fixed(face.y)})
    notify('Axe centré sur le visage suivi')
  })
  click('uncenter',()=>{change({zeroX:0,zeroY:0,gain:1});notify('Axe de la caméra rétabli')})
  click('seeCamera',()=>{showTab('mind');if(c.mode!=='interactive')change({mode:'interactive'});el('cam').scrollIntoView({block:'center'})})
  for(const [id,k] of [['inner',-1],['outer',1]])click(id,()=>{
    const s=c.focus||side
    change({focus:s,zoom:5.25,panX:k*s*10.1,panY:-1})
  })
  function showTab(tab){
    if(focusTab!==tab&&tool.mode)endTool()
    focusTab=tab
    // Share each control and its lock across both places where it appears.
    if(tab==='body')el('set-noseBridge').closest('.groupBody').prepend(el('cutout'))
    if(tab==='view')el('cutoutSlot').append(el('cutout'))
    if(tab==='mind')el('optical').append(el('videoControls'))
    if(tab==='light')el('videoPanel').prepend(el('videoControls'))
    selectAll('[data-tab]').forEach(node=>{
      const active=node.dataset.tab===tab
      node.setAttribute('aria-pressed',String(active));el(node.dataset.tab).hidden=!active
    })
    document.querySelector('.scroll').scrollTop=0
  }
  selectAll('[data-tab]').forEach(node=>node.onclick=()=>showTab(node.dataset.tab))
  selectAll('[data-light]').forEach(node=>node.onclick=()=>change({...lights[node.dataset.light]}))
  selectAll('[data-zoom]').forEach(node=>node.onclick=()=>{
    const zoom=Number(node.dataset.zoom)
    change({zoom,focus:zoom===1?0:c.focus||-1,panX:0,panY:0})
  })
  const cards=eyeStyles.map(({id,label,description})=>{
    const button=document.createElement('button')
    button.dataset.eyeStyle=id
    button.title=description
    button.setAttribute('aria-label',label)
    button.setAttribute('aria-description',description)
    const caption=document.createElement('span')
    caption.textContent=label
    button.append(caption)
    button.onclick=()=>applyPreset('style:'+id)
    el('lookGrid').append(button)
    return button
  })
  function syncLooks(){
    // The displayed look follows actual values, even after undo, a locked
    // partial application, or a fresh page load without a preset name.
    const look=!c.legacy&&eyeStyles.find(s=>fits(c,s.params))
    for(const card of cards)card.setAttribute('aria-pressed',String(card.dataset.eyeStyle===look?.id))
    let active=app.preset
    if(!active&&!c.legacy){
      const personal=ws.profiles.findIndex(row=>row.kind==='eyes'&&fits(c,row.config,true))
      if(personal>=0)active='user'+personal
      else if(look)active='style:'+look.id
    }
    el('preset').value=active||'custom'
  }
  function listProfiles(){
    const select=el('preset')
    select.replaceChildren()
    el('library').replaceChildren()
    const group=label=>{
      const node=document.createElement('optgroup')
      node.label=label
      select.append(node)
      return node
    }
    const looks=group('Regards'),scenes=group('Scènes')
    for(const style of eyeStyles)option(looks,'style:'+style.id,style.label)
    for(const [key,[name]] of Object.entries(presets))option(scenes,key,name)
    ws.profiles.forEach(({name,kind,config},i)=>{
      const personal=kind==='eyes'
      option(personal?looks:scenes,'user'+i,'★ '+name)
      const row=document.createElement('div')
      row.className='profileRow'
      const button=(text,title,action)=>{
        const b=document.createElement('button')
        b.textContent=text;b.title=title;b.onclick=action;row.append(b)
        return b
      }
      button((personal?'Regard · ':'Scène · ')+name,'Charger '+name,()=>applyPreset('user'+i))
      button('＋','Dupliquer '+name,()=>{
        ws.duplicate(name,config,kind);listProfiles();sync();save()
      })
      const del=button('×','Supprimer '+name,()=>{
        if(del.textContent==='×'){
          del.textContent='Supprimer ?'
          setTimeout(()=>del.textContent='×',3000)
          return
        }
        ws.profiles.splice(i,1)
        app.preset=null;listProfiles();sync();save()
      })
      el('library').append(row)
    })
    option(el('preset'),'custom','Personnalisé')
    el('preset').lastChild.disabled=true
  }
  function applyPreset(k){
    const style=eyeStyles.find(s=>'style:'+s.id===k)
    const user=k.startsWith('user')?ws.profiles[Number(k.slice(4))]:null
    if(style||user?.kind==='eyes'){
      const patch=eyeDesign(c,style?.params??user.config,!style)
      let partial=false
      for(const field of ws.locked)if(Object.hasOwn(patch,field)){
        if(patch[field]!==c[field])partial=true
        delete patch[field]
      }
      change(patch,partial?null:k)
      if(partial)notify('Regard adapté aux réglages verrouillés')
      return
    }
    endTool()
    const base=user?user.config:normalize({...presets[k][1],reduced:app.reduced})
    change(ws.merge(c,{...base,reduced:base.reduced||app.reduced,reflection:c.reflection}),k)
    app.restart()
  }
  listProfiles()
  el('preset').onchange=e=>applyPreset(e.target.value)
  function editStyle(open){
    el('styleEditor').hidden=!open
    el('rememberStyle').setAttribute('aria-expanded',String(open))
    el('rememberStyle').textContent=open?'Annuler':'＋ Mémoriser'
    if(open){
      el('styleEditor').scrollIntoView({block:'nearest'})
      el('styleName').focus()
    }else el('rememberStyle').focus({preventScroll:true})
  }
  click('rememberStyle',()=>editStyle(!visible('styleEditor')))
  el('styleName').onkeydown=e=>{if(e.key==='Escape')editStyle(false)}
  el('styleEditor').onsubmit=e=>{
    e.preventDefault()
    const name=ws.duplicate(el('styleName').value,c,'eyes')
    app.preset='user'+(ws.profiles.length-1)
    el('styleName').value=''
    editStyle(false)
    listProfiles();sync();save()
    notify(ws.failed?'Copie en mémoire · exporter le JSON':name+' · ajouté aux regards')
  }
  click('bank',()=>{showTab('view');el('name').focus();el('name').scrollIntoView({block:'center'})})
  click('store',()=>{
    const name=ws.duplicate(el('name').value,c)
    app.preset='user'+(ws.profiles.length-1)
    el('name').value=''
    listProfiles();sync();save()
    notify(ws.failed?'Copie en mémoire · exporter le JSON':name+' · enregistré')
  })
  el('name').onkeydown=e=>{if(e.key==='Enter')el('store').click()}
  click('reset',()=>{endTool();change({...defaults,reduced:app.reduced},'atelier');app.restart()})
  click('save',()=>download(new Blob([encode(c)],{type:'application/json'}),'eyeseeyou-v5.15.0.json'))
  click('load',()=>el('file').click())
  el('file').onchange=async e=>{
    const f=e.target.files[0];if(!f)return
    try {
      if(f.size>64000)throw Error()
      const config=decode(await f.text())
      if(resetMissing(config)){notify('Crâne local absent · importer le maillage sur cet appareil');return}
      config.reduced ||= app.reduced
      endTool()
      cam.stop()
      change(config)
      app.restart()
      notify('Configuration chargée')
    } catch {notify('Configuration V5 invalide')}
    e.target.value=''
  }

  function show(value){
    app.stage?.closeMenu()
    app.editing=value
    el('quick').hidden=value||!app.home
    el('hud').hidden=el('lab').hidden=!value
    document.body.classList.toggle('editing',value)
    if(!value){endTool();clearComparison()}
    app.invalidate()
    sync()
  }
  function toggle(){
    if(app.stage?.six){el('openSix').click();return}
    show(!visible('lab'))
  }
  function pause(){if(app.sculpting)return;if(tool.mode)endTool();else app.pause(!app.paused);sync()}
  function step(){if(app.sculpting)return;app.pause(true);app.advance();sync()}
  function blink(){if(!app.sculpting&&c.mode!=='manual'){app.blink();if(app.paused)app.advance()}}
  async function fullscreen(){
    try{
      if(document.fullscreenElement) await document.exitFullscreen()
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
      else throw Error()
    }catch{notify('Plein écran indisponible sur ce navigateur')}
  }
  function split(x){
    cut=clamp(x)
    el('baseline').style.clipPath='inset(0 '+(100-100*cut)+'% 0 0)'
    el('divider').style.left=(100*cut)+'%'
  }
  function clearComparison(){
    captured=null
    el('baseline').removeAttribute('src')
    sync()
  }
  function hold(){
    if(captured) return clearComparison()
    app.draw()
    captured=document.createElement('canvas')
    captured.width=canvas.width;captured.height=canvas.height
    captured.getContext('2d').drawImage(canvas,0,0)
    if(tool.mode)endTool()
    el('baseline').src=captured.toDataURL()
    el('baseline').hidden=el('divider').hidden=false
    sync();split(.5);notify('Glissez sur l’image pour comparer A et B')
  }
  function snap(){
    app.draw()
    const out=captured?document.createElement('canvas'):canvas
    if(captured){
      const w=out.width=canvas.width,h=out.height=canvas.height
      const ctx=out.getContext('2d')
      ctx.drawImage(canvas,0,0)
      ctx.save();ctx.beginPath();ctx.rect(0,0,cut*w,h);ctx.clip();ctx.drawImage(captured,0,0,w,h);ctx.restore()
      ctx.fillStyle='#eee';ctx.fillRect(cut*w,0,1,h)
    }
    const name='eyeseeyou-'+(captured?'AB-':'')+Date.now()+'.png'
    out.toBlob(blob=>download(blob,name))
  }
  click('play',pause);click('step',step);click('blink',blink);click('full',fullscreen)
  click('hold',hold);click('snap',snap); click('close',toggle)
  function choose(mode,camera=false){
    if(!camera&&['live','starting'].includes(cam.status.state))cam.stop()
    app.pause(false)
    app.configure(camera?{mode,tracking:true}:{mode},app.preset)
    sync()
  }
  click('pointerMode',()=>choose('interactive'))
  click('autoMode',()=>choose('auto'))
  click('cameraMode',()=>{
    if(['live','starting'].includes(cam.status.state))choose('interactive')
    else{choose('interactive',true);cam.start()}
  })
  click('advanced',()=>{
    ws.expert=true
    show(true)
    el('close').focus({preventScroll:true})
  })
  click('cam',()=>{
    if(['live','starting'].includes(cam.status.state))cam.stop()
    else cam.start()
  })
  document.addEventListener('keydown',e=>{
    if(e.target.matches('input[type=text],input[type=number]'))return
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&visible('lab')){
      e.preventDefault();goBack(!e.shiftKey);return
    }
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(app.stage&&!app.editing&&app.stage.shortcut(e.key)){e.preventDefault();return}
    // Space must not re-activate a still-focused sculpture button either.
    if(app.sculpting&&e.key===' '&&e.target===el('sculpt')){e.preventDefault();return}
    if(e.repeat)return
    if(e.target.matches('button,input,select,a') && [' ','Enter'].includes(e.key))return
    const action={l:toggle,escape:()=>show(false),f:fullscreen,' ':pause,'.':step,b:blink,s:snap}[e.key.toLowerCase()]
    if(action){e.preventDefault();action()}
  })
  function point(e){
    const x=e.clientX/canvas.clientWidth,y=e.clientY/canvas.clientHeight
    if(captured){if(e.buttons||e.type==='pointerdown')split(x);return}
    if(tool.move(e)||app.sculpting)return
    if(c.mode==='manual'&&e.buttons)change({x:2*x-1,y:1-2*y},null,'pointer')
    else if(c.mode==='interactive'){
      if(app.compare&&app.paused&&e.type==='pointerdown'){app.pause(false);sync()}
      app.point(2*x-1,1-2*y)
    }
  }
  canvas.addEventListener('pointermove',point)
  canvas.addEventListener('pointerdown',e=>{
    const t=performance.now()
    if(t-lastTap<310 && e.pointerType!=='mouse'){toggle();lastTap=-Infinity;return}
    lastTap=t;point(e)
  })
  canvas.addEventListener('dblclick',e=>{if(!captured&&!e.sourceCapabilities?.firesTouchEvents&&matchMedia('(pointer:fine)').matches)toggle()})
  function refresh(frame,stats){
    if(!visible('lab'))return
    const m=frame.mech
    el('status').textContent=app.sculpting?'Sculpture · pose neutre':(app.paused?'Pause':stats.source)+' · '+frame.time.toFixed(2)+' s'
    el('perf').textContent=(stats.fps&&!app.paused?stats.fps+' i/s · ':'')+stats.width+' × '+stats.height
    el('glabellaReading').textContent=app.sculpting?'Sculpture · pose neutre':
      'Rapprochement '+(stats.convergence??0).toFixed(2).replace('.',',')+' mm · Compression '+(100*(stats.compression??0)).toFixed(1).replace('.',',')+' %'+
      ' · Creux '+(stats.furrow??0).toFixed(2).replace('.',',')+' mm · Saillie '+(stats.bulge??0).toFixed(2).replace('.',',')+' mm'
    el('metrics').textContent=stats.draws+' appels GPU · '+stats.textureMiB+' Mio de textures fixes · '+stats.cpu+' ms de calcul et soumission CPU'
    el('mech').innerHTML='EyeMech '+['TL','TR','BL','BR'].map(k=>'<span>'+k+' '+fixed(m[k])+'</span>').join('')
    const live=cam.status.state==='live',mtr=cam.metrics
    el('live').textContent=live?'● Caméra active':''
    if(focusTab==='pupil')el('morphInfo').textContent=c.mode==='manual'?'Pose manuelle · diamètre dans Présence':c.reduced?'Mouvement réduit · transformation fixe':'Transformation effective · '+Math.round(pupilAmount(c,frame)*100)+' %'
    if(focusTab==='light')el('videoStatus').textContent=!live?'Caméra coupée':!c.reflection?'Reflet désactivé':
      !c.videoMix||!c.videoPower?'Reflet à zéro':!c.glints?'Reflets globaux à zéro':
      'Vidéo locale · '+Math.round(mtr.videoFps)+' Hz'
    if(focusTab!=='mind')return
    el('state').textContent=frame.state
    el('target').textContent=frame.focus
    el('vitals').innerHTML=['Éveil '+fixed(frame.arousal),'Hab. '+fixed(frame.habituation),'Pup. '+fixed(frame.pupil)].map(s=>'<span>'+s+'</span>').join('')
    if(live)el('cameraNote').textContent=(!c.tracking?'Suivi coupé':mtr.tracking==='error'?'Suivi indisponible':
      'Local · '+mtr.count+' visage(s) · '+Math.round(mtr.fps)+' Hz · '+Math.round(mtr.latencyMs)+' ms')+
      (c.reflection?' · Reflet '+Math.round(mtr.videoFps)+' Hz':'')
    if(history.at(-1)?.time!==frame.time) history.push(frame)
    if(history.length>81)history.shift()
    selectAll('#scope polyline').forEach((line,i)=>line.setAttribute('points',history.map((f,j)=>
      (300-3.75*(history.length-j-1))+','+(24-23*f[i?'x':'y'])).join(' ')))
  }
  if(app.home)app.stage=mountStage(app,notify)
  showTab('mind')
  sync()
  return {show,refresh,sync,openTab(tab,expert){
    if(expert||['shadows','lower','closed','upper','contact','volume','brow','depth','nose','glabella','wrinkles','strain','face','muscles','corners'].includes(tab))ws.expert=true
    show(true)
    if(tab==='eyes'){
      showTab('body')
    }else if(tab==='cut'){
      showTab('view')
      el('cutout').scrollIntoView({block:'center'})
    }else if(tab==='video'){
      showTab('light')
      el('videoPanel').scrollIntoView({block:'nearest'})
    }else if(['lower','closed','upper','contact','volume','brow','depth','nose','glabella','wrinkles','strain','face','muscles','corners'].includes(tab)){
      showTab('body')
      const field={lower:'lowerGap',closed:'closedDome',upper:'upperSoftness',contact:'elasticity',volume:'volumetric',brow:'browHeight',depth:'globeDepth',nose:'noseBridge',glabella:'browKnit',wrinkles:'temporalFolds',strain:'browLift',face:'faceCurve',muscles:'muscles',corners:'cornerPad'}[tab]
      const details=el('set-'+field).closest('details')
      details.open=true
      details.scrollIntoView({block:tab==='face'||tab==='muscles'||tab==='corners'?'start':'nearest'})
    }else if(tab==='shadows'){
      showTab('light')
      el('upperShadows').querySelector('details').open=true
    }else if(['body','pupil','light','mind','view'].includes(tab))showTab(tab)
  }}
}
