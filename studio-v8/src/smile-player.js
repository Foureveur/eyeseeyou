import {smileSpan} from './smile-cycle.js'

// Manual settings stay editable during a preview. Neither the sampled pose
// nor the playback clock belongs to the saved character.
export function mountSmilePlayer(lab,list,onTime=()=>{}){
  const box=document.createElement('div')
  box.className='smile-player'
  box.setAttribute('role','group')
  box.setAttribute('aria-label','Aperçu du sourire')
  function add(tag,id){
    const node=document.createElement(tag)
    node.id=id
    box.append(node)
    return node
  }
  const play=add('button','smilePlay')
  const time=add('span','smileTime')
  const manual=add('button','smileManual')
  manual.textContent='Manuel'
  manual.title='Retrouver la pose réglée avec les curseurs'
  const scrub=add('input','smilePhase')
  Object.assign(scrub,{type:'range',min:0,max:1,step:.001})
  scrub.setAttribute('aria-label','Progression du sourire')
  list.append(box)

  let phase=null,request=null,previous=0
  function sync(){
    const t=phase??0
    const playing=request!==null
    play.textContent=playing?'Pause':phase===1?'Rejouer':phase>0?'Reprendre':'Lire le sourire'
    play.title=playing?'Figer cet instant':'Jouer le sourire réglé ou le sourire franc au repos'
    manual.disabled=phase===null
    time.textContent=((phase===null?1:t)*smileSpan(lab.c)/1000).toFixed(2).replace('.',',')+' s'
    scrub.value=t
    scrub.style.setProperty('--pos',t*100+'%')
    scrub.setAttribute('aria-valuetext',phase===null?'Pose manuelle':time.textContent)
    onTime(phase)
  }
  function stop(){
    if(request!==null)cancelAnimationFrame(request)
    request=null
  }
  function preview(value){
    phase=value
    lab.previewSmile(value)
    sync()
  }
  function tick(now){
    // Do not skip the expression after a browser tab has been suspended.
    const elapsed=Math.max(0,Math.min(100,now-previous))
    previous=now
    const t=Math.min(1,phase+elapsed*lab.c.speed/smileSpan(lab.c))
    request=t<1?requestAnimationFrame(tick):null
    preview(t)
  }
  play.onclick=()=>{
    if(request!==null){
      stop()
      sync()
      return
    }
    previous=performance.now()
    request=requestAnimationFrame(tick)
    preview(phase===null||phase===1?0:phase)
  }
  scrub.oninput=()=>{
    stop()
    preview(scrub.valueAsNumber)
  }
  function reset(){
    stop()
    if(phase!==null)preview(null)
  }
  manual.onclick=reset
  sync()
  function dispose(){
    reset()
    box.remove()
  }
  dispose.reset=reset
  dispose.sync=sync
  dispose.seek=t=>{stop();preview(t)}
  return dispose
}
