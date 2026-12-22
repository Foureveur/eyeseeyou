import {Raycaster,Vector3} from 'three'
import {upperEdge} from '../mouth.js'
import {lensDefaults} from './aperture.js'

// Fixed vertical 24 mm gate at every aspect ratio. Keep the saved FOV
// as the source of truth so existing V6 portraits retain their framing.
export const millimeters=fov=>12/Math.tan(fov*Math.PI/360)
export const fieldAngle=mm=>360/Math.PI*Math.atan(12/mm)
export {lensDefaults}
export const lensControls=[
  'Caméra · focale',
  ['focal','Champ vertical · °',10,55,.1],
  'Profondeur de champ',
  ['bokeh','Bokeh',0,2,.01],
  ['fStop','Ouverture · ƒ/',.7,22,.1],
  ['focusTarget','Mise au point',{eyes:'Les deux yeux',left:'Œil gauche',right:'Œil droit',nose:'Pointe du nez',mouth:'Lèvre supérieure',pivot:'Pivot caméra',manual:'Distance fixe'}],
  ['focusDistance','Distance · mm',50,1250,.5],
  ['focusOffset','Décalage · mm',-100,100,.5],
  ['focusBand','Zone nette · mm',0,35,.25],
  ['apertureBlades','Diaphragme',{round:'Circulaire',five:'5 lamelles',six:'6 lamelles',seven:'7 lamelles',eight:'8 lamelles',nine:'9 lamelles'}],
  ['bokehLimit','Flou max. · px',2,26,.5]
]
const blades={round:0,five:5,six:6,seven:7,eight:8,nine:9}
const clamp=(a,b,x)=>Math.min(b,Math.max(a,x))
export function lensMeter(camera,controls,face,eyes){
  const point=new Vector3()
  const ref=face.geometry.attributes.reference
  let tip=0,front=-Infinity
  for(let i=0;i<ref.count;i++)if(Math.abs(ref.getX(i))<6&&ref.getY(i)<-15&&ref.getY(i)>-40&&ref.getZ(i)>front){
    tip=i;front=ref.getZ(i)
  }
  function depth(){
    return -point.applyMatrix4(face.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z
  }
  function eye(i){
    const e=eyes[i]
    point.fromArray(e.center)
    return depth()-e.radius
  }
  function distance(c){
    if(c.focusTarget==='manual')return c.focusDistance
    if(c.focusTarget==='pivot')return camera.position.distanceTo(controls.target)
    if(c.subject==='cyclops'||c.focusTarget==='left')return eye(0)
    if(c.focusTarget==='right')return eye(1)
    if(c.focusTarget==='nose'||c.focusTarget==='mouth'){
      point.fromBufferAttribute(face.geometry.attributes.position,c.focusTarget==='nose'?tip:upperEdge)
      return depth()
    }
    return (eye(0)+eye(1))*.5
  }
  return c=>{
    camera.updateMatrixWorld()
    face.updateWorldMatrix(true,false)
    const focus=clamp(camera.near+.01,camera.far,distance(c)+c.focusOffset)
    return {focus,amount:clamp(0,2,c.bokeh),fStop:clamp(.4,64,c.fStop),band:clamp(0,200,c.focusBand),
      blades:blades[c.apertureBlades]??0,limit:clamp(.5,32,c.bokehLimit)}
  }
}

// A clicked point locks an absolute optical distance. The named targets
// above instead follow the character and the camera on every redraw.
export function mountLensPanel(lab,list,apply){
  const {c,canvas,controls}=lab
  const camera=controls.object
  const root=document.createElement('section')
  root.className='lens'
  root.innerHTML=`<label><span>Focale · mm</span><input type="range" min="24" max="135" step=".1" aria-label="Focale en millimètres" id="range-mm"><input id="num-mm" type="number" step="any" min="0.01" aria-label="Focale en millimètres · valeur"></label>
    <div class="lensStops"></div>
    <div class="lensTools"><button id="bokehToggle"></button><button id="pickFocus">Viser un point</button><button id="lensReset">Réinitialiser</button></div>
    <output id="lensNote"></output>`
  list.append(root)
  const find=s=>root.querySelector(s)
  const mm=find('#num-mm'),track=find('#range-mm'),toggle=find('#bokehToggle'),pick=find('#pickFocus')
  const note=find('#lensNote')
  let aiming=false
  const setMm=v=>{
    if(v>0&&Number.isFinite(v))apply({focal:clamp(.01,179.99,fieldAngle(v))})
    else sync()
  }
  track.oninput=()=>setMm(track.valueAsNumber)
  mm.onchange=()=>setMm(mm.valueAsNumber)
  mm.onblur=()=>sync()
  mm.onkeydown=e=>{
    if(e.key==='Escape')mm.value=millimeters(c.focal).toFixed(2)
    if(['Escape','Enter'].includes(e.key))mm.blur()
  }
  for(const n of [35,50,85,105]){
    const b=document.createElement('button')
    b.textContent=n+' mm';b.dataset.mm=n
    b.onclick=()=>setMm(n)
    find('.lensStops').append(b)
  }
  function aim(next){
    aiming=next
    pick.setAttribute('aria-pressed',String(next))
    canvas.classList.toggle('aiming',next)
    pick.textContent=next?'Annuler':'Viser un point'
    report()
  }
  function capture(e){
    if(!aiming||e.button!==0||!e.isPrimary)return
    e.preventDefault()
    e.stopImmediatePropagation()
    const rect=canvas.getBoundingClientRect(),ray=new Raycaster()
    const x=2*(e.clientX-rect.left)/rect.width-1,y=1-2*(e.clientY-rect.top)/rect.height
    ray.setFromCamera({x,y},camera)
    const objects=[]
    lab.head.traverseVisible(o=>{if(o.isMesh&&o.parent!==lab.hairs)objects.push(o)})
    const hit=ray.intersectObjects(objects,false).find(h=>
      !h.object.material.clippingPlanes?.some(plane=>plane.distanceToPoint(h.point)<0))
    if(!hit){note.textContent='Vise une surface du personnage.';return}
    const d=-hit.point.applyMatrix4(camera.matrixWorldInverse).z
    aim(false)
    apply({focusDistance:Math.round(d*10)/10,focusTarget:'manual',focusOffset:0,bokeh:c.bokeh>0?c.bokeh:1})
  }
  function key(e){if(e.key==='Escape')aim(false)}
  canvas.addEventListener('pointerdown',capture,true)
  document.addEventListener('keydown',key)
  toggle.onclick=()=>apply({bokeh:c.bokeh>0?0:1})
  pick.onclick=()=>aim(!aiming)
  find('#lensReset').onclick=()=>{aim(false);apply({...lensDefaults,focal:23})}
  function report(){
    const d=lab.lens?.focus
    const text=aiming?'Clique sur le visage pour fixer la distance.':
      (c.focusTarget==='manual'?'Point fixe':'Suivi')+' · '+(d??0).toFixed(1).replace('.',',')+' mm · capteur 24 mm de haut'
    if(note.textContent!==text)note.textContent=text
  }
  function sync(){
    const f=millimeters(c.focal)
    if(document.activeElement!==mm)mm.value=Number(f.toFixed(2))
    track.value=f
    track.style.setProperty('--pos',((track.valueAsNumber-24)/111*100)+'%')
    for(const el of root.querySelectorAll('[data-mm]'))el.setAttribute('aria-pressed',String(Math.abs(f-Number(el.dataset.mm))<.01))
    toggle.setAttribute('aria-pressed',String(c.bokeh>0))
    toggle.textContent=c.bokeh>0?'Bokeh actif':'Activer le bokeh'
    const manual=document.getElementById('num-focusDistance')
    if(manual)manual.parentNode.hidden=c.focusTarget!=='manual'
    report()
  }
  return {sync,report,cancel:()=>aim(false),dispose(){
    canvas.removeEventListener('pointerdown',capture,true)
    document.removeEventListener('keydown',key)
    aim(false)
  }}
}
