import {mountSculpture} from './sculpture.js'

// Framing and editor controls only. All shots go through the same scene.
export function attachCloseup(T,lab){
  const {c,canvas,controls}=lab
  const get=id=>document.getElementById(id)
  const state={side:1,scale:1,dx:0,dy:0,turn:false}
  const sculpture=mountSculpture(lab,state)
  const turn=get('turnEye')
  const tools=get('eyeTools')
  const redraw=animate=>lab.quickViews?.reframe(animate)
  let orbit

  // Change only the depth of the target on the frontal optical axis.
  // Keep the eye macro anchored on its detail, including a wheel crop.
  function pivot(id){
    if(id==='eye')return
    const center=new T.Vector3()
    if(id==='pair'||id==='close'){
      const [a,b]=lab.rig.eyes
      center.fromArray(a.center).lerp(new T.Vector3().fromArray(b.center),.5)
    }else{
      new T.Box3().setFromBufferAttribute(lab.face.geometry.attributes.position).getCenter(center)
    }
    controls.target.z=lab.face.localToWorld(center).z
  }
  function setTurn(enabled){
    if(state.turn===enabled)return
    if(enabled){
      pivot(lab.quickViews.current)
      orbit={enabled:controls.enabled,maxDistance:controls.maxDistance,panSpeed:controls.panSpeed}
      controls.enabled=true
      controls.maxDistance=Math.max(orbit.maxDistance,controls.object.far-350)
      // OrbitControls r170 uses the nominal FOV for panning.
      controls.panSpeed=orbit.panSpeed/controls.object.zoom
    }else Object.assign(controls,orbit)
    state.turn=enabled
    turn.setAttribute('aria-pressed',String(enabled))
    turn.textContent=enabled?'De face':'Tourner'
    turn.title=enabled?'Revenir de face · Double-clic sur le modèle':'Glisser avec la souris ou le doigt pour tourner autour du modèle'
  }
  const stopTurn=()=>setTurn(false)
  const available=()=>lab.quickViews?.current&&!lab.sequence?.active&&!lab.quickViews.traveling&&!lab.mirror?.active
  function updateTools(){
    const macro=lab.quickViews?.current==='eye'
    tools.hidden=!available()
    tools.classList.toggle('turnOnly',!macro)
    get('sculpt').hidden=!macro||!c.originEye||state.turn
    turn.hidden=sculpture.active
    get('sideGaze').hidden=!macro||sculpture.active||state.turn
    if(!lab.home){
      for(const id of ['pointerGaze','autoGaze'])get(id).hidden=get('sideGaze').hidden
      get('autoGaze').textContent=c.motion?'Pause':'Animer'
    }
    if(sculpture.active)sculpture.render()
  }
  function reset(){
    stopTurn()
    state.scale=1;state.dx=state.dy=0
  }
  turn.onclick=()=>{
    if(!available()||sculpture.active)return
    if(lab.quickViews.moving)redraw()
    setTurn(!state.turn)
    if(!state.turn)redraw(true)
    else updateTools()
  }
  get('sideGaze').onclick=()=>{state.side*=-1;state.dx=-state.dx;redraw('side')}
  function zoom(event){
    if(lab.sequence?.active||lab.quickViews?.traveling||sculpture.active||state.turn||lab.quickViews?.current!=='eye')return
    event.preventDefault()
    const old=state.scale,next=Math.max(.31,Math.min(4,old*Math.exp(-event.deltaY*(event.deltaMode?.035:.0016))))
    const b=canvas.getBoundingClientRect()
    const width=Math.max(39.5,20*b.width/b.height)
    state.dx+=((event.clientX-b.left)/b.width-.5)*width*(1/old-1/next)
    state.dy+=(.5-(event.clientY-b.top)/b.height)*width*b.height/b.width*(1/old-1/next)
    state.scale=next
    redraw('wheel')
  }
  canvas.addEventListener('wheel',zoom,{passive:false})
  canvas.addEventListener('dblclick',()=>{
    if(!available()||sculpture.active)return
    if(state.turn)stopTurn()
    else if(lab.quickViews.current==='eye')reset()
    else return
    redraw(true)
  })
  return Object.assign(state,{updateTools,reset,stopTurn,sculpture,redraw,resetSculpture(){state.side=1;reset();sculpture.reset()}})
}
