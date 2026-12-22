import {handles} from './ref515/src/handles.js'
import {pointKeys,browKeys,bounds,defaults} from './ref515/src/config.js'

const storage='eyeseeyou-v8.sculpt.1'
const keys=new Set([...pointKeys,...browKeys].flatMap(k=>[k,k+'R']))
const other=k=>k.endsWith('R')?k.slice(0,-1):k+'R'
function checked(values){
  const valid={}
  for(const [k,v] of Object.entries(values||{})){
    if(!keys.has(k)||!Number.isFinite(v))continue
    const [lo,hi]=bounds[k]
    valid[k]=Math.max(lo,Math.min(v,hi))
  }
  return valid
}

export function mountSculpture(lab,state){
  const get=id=>document.getElementById(id)
  const undo=get('undoSculpt'),link=get('linkSculpt'),edit=get('sculpt')
  const history=[]
  let recorded='',active=false,mirrored=true
  let values={}
  try{values=checked(JSON.parse(localStorage.getItem(storage)))}catch{}
  lab.c.sculpt515=values
  const config={...defaults,...values}
  const still={...lab.engine.snapshot({x:0,y:0,near:0,blink:0,pupil:.385},{syncLids:true,vergence:0}),state:'sculpture'}
  function view(){
    const a=lab.canvas.clientWidth/lab.canvas.clientHeight
    const span=Math.max(45,38*a)
    return {zoom:Math.max(109,44*a)/span,panY:5,panX:0,focus:state.side}
  }
  function apply(next){
    values=next
    lab.c.sculpt515=next
    for(const k of keys)config[k]=values[k]??defaults[k]
    try{
      if(Object.keys(next).length)localStorage.setItem(storage,JSON.stringify(next))
      else localStorage.removeItem(storage)
    }catch{get('sculptHelp').textContent='Stockage local indisponible.'}
    undo.disabled=!history.length
    lab.refresh({})
  }
  function remember(key){
    if(!key||key!==recorded)history.push(values)
    recorded=key
    if(history.length>60)history.shift()
  }
  function change(patch,_,key){
    const next={...values}
    for(const [k,v] of Object.entries(checked(patch))){
      for(const field of mirrored?[k,other(k)]:[k]){
        if(v===defaults[field])delete next[field]
        else next[field]=v
      }
    }
    remember(key)
    apply(next)
  }
  function reset(){
    if(Object.keys(values).length)remember()
    apply({})
  }
  const tool=handles({config,frame:still,get mirrored(){return mirrored},
    sculpt(v){active=v;document.body.classList.toggle('sculpting',v)}
  },change,()=>tool.render())
  const stop=()=>{if(active){tool.set('');lab.refresh({});lab.closeup.redraw()}}
  edit.onclick=()=>{
    if(active)return stop()
    Object.assign(config,view())
    tool.set('shape')
    lab.refresh({})
    lab.closeup.redraw()
  }
  link.onclick=()=>{
    mirrored=!mirrored
    link.setAttribute('aria-pressed',String(mirrored))
    recorded=''
    tool.render()
  }
  get('resetSculpt').onclick=reset
  undo.disabled=true
  undo.onclick=()=>{recorded='';if(history.length)apply(history.pop())}
  return {get active(){return active},stop,reset,still,values:()=>({...values}),
    import(data){history.length=0;recorded='';apply(checked(data))},
    view,render(){Object.assign(config,view());tool.render();return view()}}
}
