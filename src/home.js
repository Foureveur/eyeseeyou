import {frames,legacyFrame,frameCamera,registerEyes} from './framing.js?v=1'

export function mountStage(app,notify){
  const el=id=>document.getElementById(id)
  const menu=el('shots'),open=el('framing'),version=el('version')
  const sixOnly=id=>id!=='pair'&&id!=='eye'
  const ids=Object.keys(frames)
  let shot='pair',previous='pair',six=false,lab=null,box=null,deadline=0,layout=true,lastFrame
  const scene=el('scene')
  function closeMenu(){
    menu.hidden=true
    open.setAttribute('aria-expanded','false')
  }
  function update(){
    open.querySelector('span').textContent=({eye:'Œil',close:'Rapproché',neck:'Cou'})[shot]||frames[shot]
    open.setAttribute('aria-label','Cadrage · '+frames[shot])
    for(const b of menu.children)b.setAttribute('aria-pressed',String(b.dataset.frame===shot))
    version.setAttribute('aria-pressed',String(six))
    version.title=six?'Revenir aux yeux V5.15':'Comparer avec le visage V6'
    version.setAttribute('aria-label',version.title)
    open.title='Cadrage · '+frames[shot]+' · touches 1 à 5'
    el('advanced').hidden=six
    el('openSix').hidden=!six
    layout=true
    app.invalidate()
  }
  function leave(){
    clearTimeout(deadline)
    box?.remove()
    box=lab=lastFrame=null
    six=false
    scene.style.opacity=''
    version.removeAttribute('aria-busy')
    if(sixOnly(shot))shot=previous
    update()
  }
  function failed(){
    leave()
    notify('Visage indisponible · retour aux yeux V5.15')
  }
  function enter(){
    // Load the existing same-origin study only when requested. Its editor,
    // settings and camera remain separate from this presentation.
    six=true
    const node=box=document.createElement('iframe')
    node.title='Visage V6'
    node.id='previewSix'
    node.inert=true
    node.allow="camera 'none'; microphone 'none'"
    node.src='/v6/?profile=Nova'
    version.setAttribute('aria-busy','true')
    deadline=setTimeout(failed,30000)
    node.onload=()=>{
      function ready(){
        if(node!==box)return
        try{
          const face=node.contentWindow.lab
          if(!face){setTimeout(ready,80);return}
          const doc=node.contentDocument
          doc.body.classList.add('focus')
          doc.querySelector('header').hidden=true
          doc.querySelector('main').style.background='black'
          face.controls.enabled=false
          registerEyes(face,app.config)
          lab=face
          clearTimeout(deadline)
          version.removeAttribute('aria-busy')
          update()
        }catch{failed()}
      }
      ready()
    }
    node.onerror=()=>{if(node===box)failed()}
    scene.after(node)
  }
  function choose(id){
    if(!ids.includes(id))return
    closeMenu()
    shot=id
    if(!sixOnly(id))previous=id
    if(sixOnly(id)&&!six)enter()
    update()
  }
  ids.forEach((id,i)=>{
    const b=document.createElement('button')
    b.dataset.frame=id
    b.textContent=frames[id]
    if(sixOnly(id)){
      const mark=document.createElement('small')
      mark.textContent='V6'
      b.append(mark)
    }
    b.setAttribute('aria-keyshortcuts',String(i+1))
    b.onclick=()=>{choose(id);open.focus({preventScroll:true})}
    menu.append(b)
  })
  open.onclick=()=>{
    if(!menu.hidden){closeMenu();return}
    menu.hidden=false
    open.setAttribute('aria-expanded','true')
    menu.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
  }
  document.addEventListener('pointerdown',e=>{
    if(!menu.contains(e.target)&&!open.contains(e.target))closeMenu()
  })
  version.onclick=()=>{closeMenu();if(six)leave();else{enter();update()}}
  el('openSix').onclick=()=>app.cam.stop()
  new ResizeObserver(()=>{layout=true;app.invalidate()}).observe(scene)
  const search=new URLSearchParams(location.search)
  if(search.get('version')==='6')enter()
  choose(ids.includes(search.get('frame'))?search.get('frame'):'pair')
  if(app.compare)app.pause(true)
  return {
    closeMenu,get six(){return six},
    shortcut(key){
      if(key==='Escape'&&!menu.hidden){closeMenu();open.focus();return true}
      if(/^[1-5]$/.test(key)){choose(ids[+key-1]);return true}
      return false
    },
    framed(config){
      if(app.editing||shot!=='eye')return config
      return {...config,...legacyFrame('eye',scene.clientWidth/scene.clientHeight)}
    },
    render(frame){
      if(!lab||app.editing)return false
      try{
        if(layout){
          frameCamera(lab,shot)
          layout=false
          box.style.visibility='visible'
          scene.style.opacity='0'
          lastFrame=null
        }
        // Feed the same gaze and closure to both versions. Never forward
        // a camera stream, edit a portrait or run two presence engines.
        const {x,y,near,blink,pupil}=frame
        if(!lastFrame||Math.abs(x-lastFrame.x)+Math.abs(y-lastFrame.y)+Math.abs(near-lastFrame.near)+Math.abs(blink-lastFrame.blink)+Math.abs(pupil-lastFrame.pupil)>.0005){
          lab.refresh({x,y,near,blink,pupil})
          lastFrame={x,y,near,blink,pupil}
        }
        return true
      }catch{failed();return false}
    }
  }
}
