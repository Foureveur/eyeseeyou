import {readMesh,MAX_MESH_BYTES} from './read-mesh.mjs'
import {projectField} from './import-field.mjs'
import {addBase} from '../src/cranial.js'
const el=id=>document.getElementById(id)
const rad=d=>d*Math.PI/180
function bounds(p){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<p.length;i++){
    const a=i%3
    min[a]=Math.min(min[a],p[i]);max[a]=Math.max(max[a],p[i])
  }
  return {min,max,span:Math.max(...max.map((v,i)=>v-min[i])),centre:max.map((v,i)=>(v+min[i])/2)}
}
function rotate(p,k){
  const box=bounds(p),span=box.span
  const centre=k.registered?[0,0,0]:box.centre
  if(!(span>0))throw Error('Échelle non mesurable')
  // Preserve the exact float32 vertices on an unchanged EyeSeeYou round trip.
  if(k.registered&&k.size===span&&!k.yaw&&!k.pitch&&!k.roll)return p
  const s=k.size/span,q=new Float32Array(p.length)
  const a=Math.sin(rad(k.yaw)),b=Math.cos(rad(k.yaw)),d=Math.sin(rad(k.pitch)),e=Math.cos(rad(k.pitch))
  const u=Math.sin(rad(k.roll)),v=Math.cos(rad(k.roll))
  for(let i=0;i<p.length;i+=3){
    const x=(p[i]-centre[0])*s,y=(p[i+1]-centre[1])*s,z=(p[i+2]-centre[2])*s
    const xx=b*x+a*z,zz=b*z-a*x,yy=e*y-d*zz
    q[i]=v*xx-u*yy;q[i+1]=u*xx+v*yy;q[i+2]=d*y+e*zz
  }
  return q
}
export function initialCalibration(mesh){
  const box=bounds(mesh.positions)
  if(!Number.isFinite(box.span)||box.span<1e-8)throw Error('Dimensions invalides')
  const registered=Number.isFinite(mesh.distance)
  const size=registered?box.span:box.span>=100&&box.span<=330?box.span:210
  const gap=registered?Math.min(160,Math.max(10,mesh.distance)):61
  const k={size,yaw:0,pitch:0,roll:0,gap,cx:0,cy:0,cz:0,registered}
  const oriented=rotate(mesh.positions,k)
  if(!registered){
    const orientedBox=bounds(oriented)
    k.cz=orientedBox.max[2]-22
    k.cy=orientedBox.max[1]-size*.44
  }
  return {k,oriented}
}
export function registerEyes(oriented,k){
  const p=new Float32Array(oriented.length)
  for(let i=0;i<p.length;i+=3){
    p[i]=oriented[i]-k.cx;p[i+1]=oriented[i+1]-k.cy;p[i+2]=oriented[i+2]-k.cz
  }
  return p
}
const controls=[
  ['size','Envergure',75,350,.1,'mm'],['yaw','Tourner',-180,180,.5,'°'],
  ['pitch','Basculer',-180,180,.5,'°'],['roll','Incliner',-180,180,.5,'°'],
  ['gap','Écart',10,160,.1,'mm'],['cx','Centrage',-150,150,.1,'mm'],
  ['cy','Hauteur',-160,160,.1,'mm'],['cz','Profondeur',-200,200,.1,'mm']
]
export function calibration({canvas,drawPreview,renderPose,restore,save,status}){
  let raw,oriented,k,viewport,points,requested=false
  const rows=[],note=s=>{el('calibrationNote').textContent=s}
  function eyes(){
    const pair=[-1,1].map(s=>[k.cx+s*k.gap/2,k.cy,k.cz,12])
    return points?points.map(([x,y])=>[x,y,k.cz,5]):pair
  }
  function preview(rebuild=false){
    requested=requested||rebuild
    renderPose()
  }
  function draw(){
    if(!raw)return false
    if(requested){
      oriented=rotate(raw.positions,k)
      requested=false
    }
    viewport=drawPreview(oriented,raw,eyes())
    return true
  }
  function pick(on){
    points=on?[]:null
    document.body.classList.toggle('picking',on)
    el('pick').textContent=on?'Annuler le pointage':'Placer les yeux'
    if(on){renderPose('front');note('Touche le centre de la première orbite.')}
    else note('')
    preview()
  }
  for(const [index,[id,label,min,max,step,unit]] of controls.entries()){
    const root=document.createElement('label')
    root.className='field'
    const text=document.createElement('span'),range=document.createElement('input'),input=document.createElement('input'),unitSpan=document.createElement('small')
    text.textContent=label;unitSpan.textContent=unit
    Object.assign(range,{id:'align-'+id,type:'range',min,max,step})
    Object.assign(input,{id:'exact-'+id,type:'text',inputMode:'decimal'})
    root.append(text,range,input,unitSpan);el('registration').append(root)
    const sync=()=>{range.value=k[id];input.value=String(+k[id].toFixed(3)).replace('.',',')}
    function set(value){
      if(Number.isFinite(value)){
        const n=Math.min(max,Math.max(min,value))
        if(id==='size'){
          for(const pos of ['cx','cy','cz','gap'])k[pos]*=n/k.size
          k.gap=Math.min(160,Math.max(10,k.gap))
        }
        k[id]=n
        if(points)pick(false)
        preview(index<4)
      }
      rows.forEach(update=>update())
    }
    rows.push(sync)
    range.oninput=()=>set(+range.value)
    input.onchange=()=>set(parseFloat(input.value.replace(',','.')))
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
  }
  function point(event){
    if(!raw||!points||!viewport)return false
    const r=canvas.getBoundingClientRect()
    const {cx,cy,sx,sy}=viewport
    const x=cx+sx*((event.clientX-r.left)/r.width-.5),y=cy+sy*(.5-(event.clientY-r.top)/r.height)
    points.push([x,y])
    if(points.length===1){note('Touche le centre de l’autre orbite.');preview();return true}
    const [[a,b],[d,e]]=points.sort((m,n)=>m[0]-n[0])
    const gap=Math.hypot(d-a,e-b)
    if(gap<10||gap>160){pick(true);note('Écart hors plage. Ajuste l’envergure et replace les points.');return true}
    const angle=Math.atan2(e-b,d-a)
    k.roll=((k.roll-angle*180/Math.PI+540)%360)-180
    k.cx=((a+d)*Math.cos(angle)+(b+e)*Math.sin(angle))/2
    k.cy=((b+e)*Math.cos(angle)-(a+d)*Math.sin(angle))/2
    k.gap=+gap.toFixed(2)
    pick(false)
    rows.forEach(sync=>sync())
    note('Vérifie la profondeur en vue de profil.')
    preview(true)
    return true
  }
  function close(id){
    raw=oriented=points=viewport=null
    document.body.classList.remove('calibrating','picking')
    el('calibrate').hidden=true
    if(id)save(id)
    restore()
  }
  el('importMesh').onclick=()=>el('meshFile').click()
  el('meshFile').onchange=async e=>{
    const f=e.target.files[0]
    if(!f)return
    e.target.value=''
    try{
      if(f.size>MAX_MESH_BYTES)throw Error('Fichier trop volumineux · limite 64 Mio')
      status('Lecture du maillage…')
      const mesh=readMesh(await f.arrayBuffer(),f.name)
      ;({k,oriented}=initialCalibration(mesh))
      raw={...mesh,ao:new Float32Array(mesh.positions.length/3).fill(.8)}
      el('localName').value=f.name.replace(/\.[^.]*$/,'').slice(0,54)
      el('calibrate').hidden=false
      el('calibrate').scrollTop=0
      document.body.classList.add('calibrating')
      status('');pick(false);rows.forEach(sync=>sync())
      if(k.registered&&k.gap!==mesh.distance)note('Écart importé hors plage. Valeur ramenée à '+k.gap+' mm.')
      renderPose('front')
    }catch(error){status(error.message)}
  }
  el('pick').onclick=()=>pick(!points)
  el('checkSide').onclick=()=>{pick(false);renderPose('side')}
  el('discard').onclick=()=>close()
  el('accept').onclick=async()=>{
    if(!raw)return
    if(points){note('Termine le placement des deux yeux.');return}
    const buttons=[el('accept'),el('discard')]
    for(const b of buttons)b.disabled=true
    try{
      const positions=registerEyes(oriented,k)
      const field=projectField(positions,raw.indices,raw.jawStart)
      let n=0
      for(let i=0;i<field.length;i+=2)if(field[i]>-54*128)n++
      if(n<100)throw Error('Appui insuffisant. Vérifie la face et la profondeur des yeux.')
      const id=await addBase(el('localName').value,k.gap,field,{...raw,positions},bounds(positions).centre[1])
      close(id)
    }catch(e){note('Import interrompu · '+e.message)}
    finally{for(const b of buttons)b.disabled=false}
  }
  return {draw,point,stopPicking(){if(points)pick(false)},get active(){return !!raw}}
}
