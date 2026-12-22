import {defaults,keyFor,pointKeys,bounds,tangents} from './config.js'
import {browProfile,headX,tailX} from './render/brow.js'
function viewport(w,h,c){
  const span=Math.max(109,44*w/h)/c.zoom
  return [span,span*h/w,c.focus*c.distance/2+c.panX,c.panY]
}
import {outline,contour,names} from './render/contour.js'
export {outline} from './render/contour.js'

const pointNames=[...names,'Tête du sourcil','Sommet du sourcil','Queue du sourcil']
const ns='http://www.w3.org/2000/svg'
const round=n=>+n.toFixed(4)
const byId=id=>document.getElementById(id)
const arcKeys=['','','upperArc','lowerArc','foldHeight','lowerGap']

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function browArms(c,s,i,arch){
  const peak=arch.arc[0],x=[headX,peak,tailX][i-6]
  const y=arch.column(x).y
  const baseline=-2*arch.arc[2]*(x-peak)
  const left=i===7?peak-headX:tailX-peak,right=i===6?peak-headX:tailX-peak
  return [-1,1].map((dir,j)=>{
    const index=(i-6)*2-1+j
    if(index<0||index>3)return null
    const dx=dir*(j?right:left)*.31,dy=dx*(baseline+arch.slopes[index])
    return {x:x+dx,y:y+dy,index,dx,dy,baseline}
  })
}
// All displacements are relative to the gesture's initial state. Moving a
// corner leaves the other corner and the globe centre exactly where they were.
export function movePoint(c,s,i,j,dx,dy,linked=false){
  if(i>=6){
    const patch={}
    const add=(name,delta)=>{
      const key=keyFor(c,name,s),[lo,hi]=bounds[key]
      patch[key]=round(Math.min(hi,Math.max(lo,c[key]+delta)))
    }
    if(j>=0){
      const a=browArms(c,s,i,browProfile(c,s))[j]
      if(!a)return patch
      const x=Math.sign(a.dx)*Math.max(.5,Math.abs(a.dx)+Math.sign(a.dx)*s*dx)
      const r=clamp((a.dy+dy)/x-a.baseline,-1.7,1.7)
      patch[keyFor(c,tangents[a.index],s)]=round(r)
      if(linked&&i===7)patch[keyFor(c,tangents[j?1:2],s)]=round(r)
    }else if(i===7){
      add('browPeak',s*dx)
      add('browHeight',dy)
      // Moving the crest does not pull the two ends of the eyebrow.
      const a=browProfile(c,s),b=browProfile({...c,...patch},s)
      add('browHead',a.column(headX).y-b.column(headX).y)
      add('browTail',a.column(tailX).y-b.column(tailX).y)
    }else add(i===6?'browHead':'browTail',dy)
    return patch
  }
  const k=part=>keyFor(c,'knot'+i+part,s)
  const out={}
  const update=(part,dist)=>{if(dist)out[k(part)]=round(c[k(part)]+dist)}
  const arm=j<0?'':j===0?'A':'B'
  update(arm+'X',s*dx)
  if(j<0&&i===5&&dx){
    // Horizontal dragging follows the cursor even on a sloped lid.
    dy+=contour(c,s).knots[5].y-contour({...c,...out},s).knots[5].y
  }
  if(j<0&&i>=2&&c.symmetry!=='natural'){
    // In independent/mirror mode the existing arc sliders also report Y.
    const yKey=keyFor(c,arcKeys[i],s),opening=c[keyFor(c,'opening',s)]
    const gain=i===5?-1:i===4?1:opening*(i===2?.88:-.92*.66)
    if(dy&&gain){
      const [min,max]=bounds[yKey]
      const raw=c[yKey]+dy/gain
      out[yKey]=round(Math.min(max,Math.max(min,raw)))
      if(raw<min||raw>max)update('Y',dy-(out[yKey]-c[yKey])*gain)
    }else update('Y',dy)
  }else update(arm+'Y',dy)
  if(linked&&i>=2&&j>=0){
    const knot=contour(c,s).knots[i],a=knot.arms[j],b=knot.arms[1-j]
    const vx=(a.x-knot.x)+s*dx,vy=(a.y-knot.y)+dy
    const ratio=Math.hypot(b.x-knot.x,b.y-knot.y)/Math.max(.06,Math.hypot(vx,vy))
    const opposite=j===0?'B':'A'
    update(opposite+'X',knot.x-b.x-vx*ratio)
    update(opposite+'Y',knot.y-b.y-vy*ratio)
  }
  return out
}

export function handles(app,change,selectSide){
  const svg=byId('handles'),note=byId('toolNote'),scene=byId('scene')
  const c=app.config
  let tool='',drag=null,selected=null,gesture=0
  const make=(tag,attrs,parent=svg)=>{
    const node=document.createElementNS(ns,tag)
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
    parent.append(node)
    return node
  }
  const link=byId('smoothHandles')
  function choose(s,i){
    selected={s,i}
    selectSide(s)
  }
  function bind(node,selection){
    node.onpointerdown=e=>{
      if(drag||!e.isPrimary||e.button!==0)return
      e.preventDefault()
      const {s,i,j}=selection()
      choose(s,i)
      node.focus({preventScroll:true})
      const ratio=viewport(scene.clientWidth,scene.clientHeight,c)[0]/scene.clientWidth
      drag={s,i,j,start:{...c},x:e.clientX,y:e.clientY,id:e.pointerId,ratio,key:'gesture'+ ++gesture}
      svg.setPointerCapture(e.pointerId)
    }
    node.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
      const {s,i,j}=selection()
      if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();choose(s,i)}
      if(!delta)return
      e.preventDefault()
      choose(s,i)
      const step=e.shiftKey?.5:.05
      change(movePoint(c,s,i,j,delta[0]*step,delta[1]*step,link.checked&&!e.altKey),null,'keys'+s+i+j)
    }
  }
  const nodes=[-1,1].map(s=>{
    const line=make('path',{class:'contour'}),fold=make('path',{class:'contour fold'})
    const lower=make('path',{class:'contour fold under'})
    const brow=make('path',{class:'contour fold brow'})
    const dots=pointNames.map((name,i)=>{
      const group=make('g',{class:'control'+(i>=6?' brow':i>=4?' fold':''),role:'button',tabindex:0,
        'aria-label':name+(s<0?' · gauche':' · droite'),'data-eye':s,'data-point':i})
      make('circle',{r:12,class:'hot'},group)
      make('circle',{r:5},group)
      make('title',{},group).textContent=name
      bind(group,()=>({s,i,j:-1}))
      return group
    })
    return {line,fold,lower,brow,dots,s}
  })
  const levers=[0,1].map(j=>{
    const line=make('path',{class:'arm-line'})
    const knob=make('g',{class:'tangent',role:'button',tabindex:0,'aria-label':'Poignée de Bézier '+(j+1)})
    make('circle',{r:11,class:'hot'},knob)
    make('rect',{x:-4.3,y:-4.3,width:8.6,height:8.6,rx:1},knob)
    make('title',{},knob).textContent='Poignée de Bézier · '+(j+1)
    bind(knob,()=>({...selected,j}))
    return {line,knob}
  })
  function render(){
    if(tool!=='shape')return
    const w=scene.clientWidth,h=scene.clientHeight
    const [span,,x,y]=viewport(w,h,c),factor=w/span
    const px=u=>w/2+(u-x)*factor,py=v=>h/2-(v-y)*factor
    const pos=p=>px(p.x)+','+py(p.y)
    const showArms=!!selected&&(!c.focus||c.focus===selected.s||c.zoom<1.6)
    for(const {line,knob} of levers)line.style.display=knob.style.display=showArms?'':'none'
    for(const {line,fold,lower,brow,dots,s} of nodes){
      for(const node of [line,fold,lower,brow,...dots])node.style.display=c.focus&&c.focus!==s?'none':''
      const o=outline(c,app.frame,s)
      const active=selected?.s===s?selected.i:-1
      line.classList.toggle('selected',active>=0&&active<4)
      fold.classList.toggle('selected',active===4)
      lower.classList.toggle('selected',active===5)
      const curve=Array.from({length:181},(_,i)=>o.at(-Math.cos(Math.PI*i/180)))
      lower.setAttribute('d','M'+curve.map(p=>px(p.x)+','+py(p.under)).join(' L'))
      line.setAttribute('d','M'+curve.map(p=>px(p.x)+','+py(p.up)).join(' L')+
        ' L'+curve.reverse().map(p=>px(p.x)+','+py(p.low)).join(' L')+'Z')
      const fpos=p=>pos({x:o.cx+s*p.x,y:o.cy+p.y})
      const [a,b]=o.curves[2]
      fold.setAttribute('d','M'+fpos(a[0])+' C'+a.slice(1).map(fpos).join(' ')+' C'+b.slice(1).map(fpos).join(' '))
      const arch=browProfile(c,s)
      const curvePoint=x=>({x:o.cx+s*x,y:o.cy+arch.column(x).y})
      brow.classList.toggle('selected',active>=6)
      const ridge=Array.from({length:91},(_,i)=>curvePoint(headX+i*(tailX-headX)/90))
      brow.setAttribute('d','M'+ridge.map(pos).join(' L'))
      o.handles.push(...[headX,arch.arc[0],tailX].map((x,i)=>({
        ...curvePoint(x),arms:browArms(c,s,i+6,arch).map(a=>a&&{x:o.cx+s*a.x,y:o.cy+a.y})
      })))
      dots.forEach((g,i)=>{
        const h=o.handles[i],active=s===selected?.s&&i===selected?.i
        g.setAttribute('transform','translate('+pos(h)+')')
        g.setAttribute('aria-pressed',String(active))
        if(!active||!showArms)return
        levers.forEach(({line,knob},j)=>{
          line.style.display=knob.style.display=h.arms[j]?'':'none'
          if(!h.arms[j])return
          const dst=pos(h.arms[j])
          line.setAttribute('d','M'+pos(h)+' L'+dst)
          knob.setAttribute('transform','translate('+dst+')')
        })
      })
    }
    const mirror=app.mirrored
    const label=selected?(selected.s<0?'Gauche':'Droite')+' · '+pointNames[selected.i]:'Sélectionne un point'
    note.textContent='Regard neutre  ·  '+(mirror?'Miroir':'Points indépendants')
    byId('selection').textContent=label
    byId('resetPoint').disabled=!selected
    link.disabled=!selected||selected.i<2||selected.i===6||selected.i===8
    link.parentElement.hidden=false
    if(selected?.i>=6){
      byId('sculptHelp').textContent='Glisse un carré pour orienter le sourcil. Au sommet, décoche « Tangentes liées » pour dissocier les deux côtés.'
      return
    }
    byId('sculptHelp').textContent=mirror?'Glisse un rond ou une poignée carrée. Désactive la symétrie pour ne modifier qu’un œil.':
      'Glisse un rond pour déplacer le point, un carré pour régler sa courbe. Les flèches affinent la sélection.'
  }
  function brow(s){
    const ratio=scene.clientWidth/scene.clientHeight
    // Leave room for the neutral-pose label and playback controls on phones.
    const bottom=scene.clientHeight<520?16:12
    const height=c[keyFor(c,'browHeight',s)]+bottom+9
    const zoom=Math.min(3,109/Math.max(bottom===16?47:43,ratio*height))
    change({zoom,focus:s,panX:0,panY:height*.5-bottom})
    choose(s,7)
  }
  for(const [id,s] of [['sculptLeft',-1],['sculptPair',0],['sculptRight',1]]){
    byId(id).onclick=()=>{
      if(s&&selected?.i>=6)return brow(s)
      if(s&&selected?.s!==s)selected=null
      if(s)selectSide(s)
      const ratio=scene.clientWidth/scene.clientHeight
      const zoom=s?Math.min(3.15,109/Math.max(39,ratio*28)):1
      change({zoom,focus:s,panX:0,panY:0})
    }
  }
  byId('resetPoint').onclick=()=>{
    if(!selected)return
    const {s,i}=selected
    if(i>=6){
      const clear={}
      for(const arm of browArms(c,s,i,browProfile(c,s)))if(arm)clear[keyFor(c,tangents[arm.index],s)]=0
      if(i===7)Object.assign(clear,movePoint(c,s,i,-1,s*(defaults.browPeak-c[keyFor(c,'browPeak',s)]),defaults.browHeight-c[keyFor(c,'browHeight',s)]))
      else {const k=i===6?'browHead':'browTail';clear[keyFor(c,k,s)]=defaults[k]}
      change(clear)
      return
    }
    const keys=pointKeys.slice(i*6,i*6+6)
    if(i>=2&&c.symmetry!=='natural')keys.push(arcKeys[i])
    change(Object.fromEntries(keys.map(k=>[keyFor(c,k,s),defaults[k]])))
  }
  svg.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const {s,i,j,start,x,y,ratio,key}=drag
    const out=movePoint(start,s,i,j,(e.clientX-x)*ratio,(y-e.clientY)*ratio,link.checked&&!e.altKey)
    // Moving back to the press position also restores the original values.
    const values={}
    for(const k of Object.keys(start))if(start[k]!==c[k])values[k]=start[k]
    Object.assign(values,out)
    if(Object.keys(values).some(k=>values[k]!==c[k]))change(values,null,key)
  }
  svg.onpointerup=svg.onlostpointercapture=svg.onpointercancel=e=>{if(drag?.id===e.pointerId)drag=null}
  new ResizeObserver(render).observe(scene)
  function set(next){
    if(drag&&svg.hasPointerCapture(drag.id))svg.releasePointerCapture(drag.id)
    drag=null
    selected=null
    app.sculpt(next==='shape')
    tool=next
    svg.toggleAttribute('hidden',tool!=='shape')
    svg.style.display=tool==='shape'?'block':'none'
    scene.classList.toggle('moving',tool==='light')
    note.hidden=!tool
    note.textContent='Lumière  ·  Glisser sur la scène'
    byId('sculpt').setAttribute('aria-pressed',String(tool==='shape'))
    byId('sculpt').textContent=tool==='shape'?'Terminer la sculpture':'Sculpter'
    byId('moveLight').setAttribute('aria-pressed',String(tool==='light'))
    byId('sculptNote').hidden=tool!=='shape'
    render()
  }
  set('')
  return {set,render,brow,get mode(){return tool},move(e){
    if(!tool)return false
    if(tool==='shape'&&e.type==='pointerdown'){selected=null;render()}
    if(tool==='light'&&(e.buttons||e.type==='pointerdown')){
      if(e.type==='pointerdown')scene.setPointerCapture(e.pointerId)
      change({angle:Math.round((e.clientX/scene.clientWidth-.5)*156),
        elevation:Math.round(75-132*e.clientY/scene.clientHeight)},null,'light')
    }
    return true
  }}
}
