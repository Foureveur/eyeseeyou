import {Vector3} from 'three'
import {browGuide,browTangentPatch,browControls,browDefaults} from './brow-shape.js'
import {eyeRestControls,eyeRestDefaults} from './eye-rest.js'

export const anchorControls=[...browControls,...eyeRestControls]
const base={...browDefaults,...eyeRestDefaults}
const pairs=['L','R']
const clamp=(x,extent)=>Math.min(extent,Math.max(-extent,x))
const round=x=>Math.round(x*100)/100
const opposite=k=>k.slice(0,-1)+(k.endsWith('L')?'R':'L')

export function mountAnchors(lab,list,slider,edit){
  const {canvas,rig,c,face,controls}=lab
  const camera=controls.object
  const marks=document.createElement('div')
  marks.id='faceAnchors'
  canvas.parentNode.append(marks)
  const buttons=[],groups=[],curves=[]
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('aria-hidden','true')
  marks.append(svg)
  function line(name){
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('class',name)
    svg.append(path)
    return path
  }
  const button=(container,label,id,action)=>{
    const b=document.createElement('button')
    b.id=id;b.textContent=label;b.onclick=action;container.append(b)
    return b
  }
  const row=cls=>{
    const bar=document.createElement('div')
    bar.className=cls;list.append(bar)
    return bar
  }
  // Pair future edits only. Opening the editor or linking the two sides
  // again must leave any asymmetry in the saved character untouched.
  let drag=null,both=true,show=true,selected=null
  const paired=key=>both&&Object.hasOwn(base,key)?opposite(key):null
  const options=row('anchor-options')
  const syncOptions=()=>{
    symmetry.setAttribute('aria-pressed',String(both))
    display.setAttribute('aria-pressed',String(show))
    marks.hidden=!show
    display.textContent=show?'Masquer':'Points'
  }
  const symmetry=button(options,'Symétrie','anchorPair',()=>{both=!both;syncOptions()})
  symmetry.title='Appliquer les prochaines modifications aux deux côtés'
  const display=button(options,'Masquer','anchorDisplay',()=>{show=!show;syncOptions();project()})
  button(options,'De face','anchorFace',()=>lab.setView(0,'eyes'))
  button(options,'Remise à zéro','anchorReset',()=>{selected=null;edit(base)})
  syncOptions()
  const hint=document.createElement('p')
  hint.textContent='Pose neutre · Sélectionne un point du sourcil et tire sa poignée pour orienter la courbe. Double-clic sur la poignée pour la réinitialiser. Déplace l’œil par le centre et incline-le par les coins.'
  list.append(hint)
  const nav=row('vault-sections')
  const select=x=>{
    for(const [section,b] of groups){
      section.hidden=x!==section
      b.setAttribute('aria-pressed',String(section===x))
    }
  }
  for(const [label,keys] of [['Inclinaisons',anchorControls.filter(([k])=>k.includes('Tilt'))],
    ['Yeux',eyeRestControls.filter(([k])=>!k.includes('Tilt'))],
    ...pairs.map((side,j)=>['Sourcil '+(j?'D':'G'),browControls.filter(([k])=>k.endsWith(side)&&!k.includes('Tilt'))])]){
    const section=row('anchor-values')
    const b=button(nav,label,'anchorGroup'+groups.length,()=>select(section))
    for(const field of keys){
      const [k,label,...bounds]=field
      const title=k.includes('Tilt')?(k.startsWith('brow')?'Sourcil ':'Œil ')+(k.endsWith('L')?'G':'D')+' · °':label
      section.append(slider([k,title,...bounds]))
    }
    groups.push([section,b])
  }
  select(groups[0][0])
  const coords=e=>{
    const rect=canvas.getBoundingClientRect()
    const point=new Vector3(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height,drag.z)
    return face.worldToLocal(point.unproject(camera))
  }
  function change(delta){
    const patch={}
    for(const [k,v] of Object.entries(delta)){
      // Dragging a point along one axis must not copy the other one.
      if(drag&&Math.abs(v-drag.initial[k])<.005&&c[k]===drag.initial[k])continue
      const range=k.startsWith('brow')?(k.includes('Tilt')?35:8):k.includes('Tilt')?19:5.5
      patch[k]=round(k.includes('Reach')?Math.max(-80,Math.min(44,v)):k.includes('Angle')?clamp(v,150):clamp(v,range))
      const peer=paired(k)
      if(peer)patch[peer]=patch[k]
    }
    if(Object.keys(patch).length)edit(patch)
  }
  function move(e){
    if(!drag||drag.pointer!==e.pointerId)return
    const {side,knot,start,initial,s,origin,center}=drag
    const offset=coords(e).sub(start)
    if(drag.arm){
      change(browTangentPatch(drag.arm,s,offset.x/drag.scale,offset.y/drag.scale))
    }else if(knot==='Pivot'){
      change({['eyeShift'+side]:initial['eyeShift'+side]+s*offset.x,['eyeRise'+side]:initial['eyeRise'+side]+offset.y})
    }else if(knot.startsWith('Turn')){
      const x=origin.x-center[0],y=origin.y-center[1]
      const angle=Math.atan2(x*offset.y-y*offset.x,x*(x+offset.x)+y*(y+offset.y))
      change({['eyeTilt'+side]:initial['eyeTilt'+side]+s*angle*180/Math.PI})
    }else{
      const k='brow'+knot
      change({[k+'X'+side]:initial[k+'X'+side]+s*offset.x,[k+'Y'+side]:initial[k+'Y'+side]+offset.y})
    }
  }
  function release(){
    if(!drag)return
    drag.b.classList.remove('held')
    controls.enabled=drag.enabled
    drag=null
  }
  function bindDrag(pin,j,knot,arm=false){
    const {b,point}=pin
    const s=j?1:-1,side=pairs[j]
    b.onpointerdown=e=>{
      if(e.button!==0||drag)return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      drag={b,knot,side,s,pointer:e.pointerId,initial:{...c},origin:point.clone(),enabled:controls.enabled,
        arm:pin.arm,scale:pin.scale,center:[...rig.eyes[j].center],z:face.localToWorld(point.clone()).project(camera).z}
      drag.start=coords(e)
      controls.enabled=false
      b.classList.add('held')
      if(!arm)selected=b.classList.contains('brow')?b:null
      select(groups[knot==='Pivot'?1:knot.startsWith('Turn')?0:j+2][0])
      project()
    }
    b.onpointermove=move
    b.onpointercancel=b.onpointerup=b.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)release()}
  }
  for(const [j,side] of pairs.entries()){
    const s=j?1:-1
    for(const [knot,title] of [['Inner','Tête du sourcil'],['Peak','Sommet du sourcil'],['Tail','Queue du sourcil'],
      ['TurnIn','Inclinaison au coin interne'],['Pivot','Position de l’œil'],['TurnOut','Inclinaison au coin externe']]){
      const b=button(marks,'','pin'+knot+side,null)
      const point=new Vector3()
      const pin={b,point}
      buttons.push(pin)
      b.title=title+(j?' · droite':' · gauche')
      b.setAttribute('aria-label',b.title)
      b.className=knot==='Pivot'?'pivot':knot.startsWith('Turn')?'turn':'brow'
      bindDrag(pin,j,knot)
      if(b.className==='brow'){
        b.onfocus=b.onclick=()=>{
          selected=b
          select(groups[j+2][0])
          project()
        }
      }
      b.onkeydown=e=>{
        if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault()
        const horizontal=e.key==='ArrowLeft'||e.key==='ArrowRight',tilt=knot.startsWith('Turn')
        const step=(e.shiftKey?1:.25)*(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)
        const key=(tilt?'eyeTilt':knot==='Pivot'?(horizontal?'eyeShift':'eyeRise'):'brow'+knot+(horizontal?'X':'Y'))+side
        change({[key]:c[key]+step*(horizontal&&!tilt?s:1)})
      }
    }
    const curve={path:line('browPath'),arms:[]}
    curves.push(curve)
    for(const [knot,title] of [['Inner','Tête'],['Peak','Sommet, entrée'],['Peak','Sommet, sortie'],['Tail','Queue']]){
      const incoming=curve.arms.length%2
      const b=button(marks,'','tan'+knot+(incoming?'In':'Out')+side,null)
      const pin={b,point:new Vector3(),line:line('browLever')}
      curve.arms.push(pin)
      b.className='browHandle'
      b.hidden=true
      b.title=title+(j?' · droite':' · gauche')+' · Tangente. Double-clic pour réinitialiser.'
      b.setAttribute('aria-label',b.title)
      const prefix='brow'+knot,angle=prefix+'Angle'+side,reach=prefix+'Reach'+side
      bindDrag(pin,j,knot,true)
      b.ondblclick=()=>change({[angle]:0,[reach]:0})
      b.onkeydown=e=>{
        if(e.key==='Home'){e.preventDefault();b.ondblclick();return}
        if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault()
        const horizontal=e.key==='ArrowLeft'||e.key==='ArrowRight'
        const step=(e.shiftKey?5:1)*(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*pin.arm.dir
        if(horizontal)change({[reach]:c[reach]+step*s})
        else change({[angle]:c[angle]+step})
      }
    }
  }
  function screen(point){
    const q=face.localToWorld(point.clone()).project(camera)
    return [(q.x+1)*canvas.clientWidth/2,(1-q.y)*canvas.clientHeight/2,q.z]
  }
  function place(pin,offside){
    const {b,point}=pin
    const [x,y,z]=screen(point)
    b.hidden=drag?.b!==b&&(offside||x<0||x>canvas.clientWidth||y<0||y>canvas.clientHeight||Math.abs(z)>1)
    b.style.left=x+'px'
    b.style.top=y+'px'
    return [x,y]
  }
  function project(){
    if(!show)return
    const p=face.geometry.attributes.position
    for(const [j,eye] of rig.eyes.entries()){
      const {s,center,radius,upper}=eye
      const {anchors:knots,path,handles}=browGuide(p.array,c,s)
      const offside=camera.position.x*s<0&&Math.abs(camera.position.x)>Math.abs(camera.position.z)*.9
      const read=id=>[p.getX(id),p.getY(id),p.getZ(id)]
      knots.push(read(s<0?upper[upper.length-1]:upper[0]),[center[0],center[1],center[2]+radius],
        read(s<0?upper[0]:upper[upper.length-1]))
      for(const [k,v] of knots.entries()){
        const pin=buttons[6*j+k]
        pin.point.fromArray(v)
        place(pin,offside)
        if(k<3)pin.b.setAttribute('aria-pressed',String(selected===pin.b))
      }
      const curve=curves[j]
      const xy=v=>screen(new Vector3().fromArray(v)).slice(0,2).map(round).join(',')
      curve.path.setAttribute('d',offside?'':'M'+path.map(xy).join('L'))
      for(const [i,arm] of handles.entries()){
        const pin=curve.arms[i],knot=buttons[6*j+arm.index]
        pin.arm=arm
        if(selected!==knot.b||knot.b.hidden){
          pin.b.hidden=true
          pin.line.setAttribute('d','')
          continue
        }
        const [x,y]=screen(knot.point)
        const offset=new Vector3(s*arm.dir*arm.dx,arm.dir*arm.dy,0)
        const [u,v]=screen(pin.point.copy(knot.point).add(offset))
        // Keep small handles reachable on touch screens. Freeze the visual
        // multiplier for the whole drag, preserving the mathematical reach.
        pin.scale=drag?.b===pin.b?drag.scale:Math.max(1,22/Math.max(.5,Math.hypot(u-x,v-y)))
        pin.point.copy(knot.point).addScaledVector(offset,pin.scale)
        const [tx,ty]=place(pin,offside)
        pin.line.setAttribute('d','M'+x+','+y+'L'+tx+','+ty)
      }
    }
  }
  window.addEventListener('blur',release)
  return {active:true,project,paired,
    dispose(){window.removeEventListener('blur',release);release();marks.remove()}}
}
