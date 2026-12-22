// Display only frames already drawn by the lab. Keep one canvas at the
// source resolution. CSS handles letterboxing and window resizing.
export function mountOutput({canvas}){
  const button=document.getElementById('cleanOutput')
  const dialog=document.getElementById('config')
  const status=document.getElementById('fileStatus')
  let current=null
  function sync(){
    button.textContent=current?'Fermer la sortie vidéo':'Ouvrir la sortie vidéo'
  }
  function stop(close=true){
    const target=current
    current=null
    sync()
    if(close&&target&&!target.win.closed)target.win.close()
  }
  function present(){
    const target=current
    if(!target)return
    const {win,screen,ctx}=target
    if(win.closed)return stop(false)
    try{
      if(screen.ownerDocument!==win.document)return stop(false)
      if(!canvas.width||!canvas.height)return
      if(screen.width!==canvas.width)screen.width=canvas.width
      if(screen.height!==canvas.height)screen.height=canvas.height
      ctx.fillStyle='#000'
      ctx.fillRect(0,0,screen.width,screen.height)
      ctx.drawImage(canvas,0,0)
    }catch{
      // A detached or navigated window must never interrupt the renderer.
      stop(false)
      status.textContent='Sortie vidéo interrompue. Ouvre une nouvelle fenêtre.'
    }
  }
  button.addEventListener('click',()=>{
    if(current&&!current.win.closed){
      stop()
      status.textContent='Sortie vidéo fermée.'
      return
    }
    let win
    try{
      win=window.open('','_blank','popup,width=960,height=540')
      if(!win||win.closed)throw Error()
      win.opener=null
      const doc=win.document
      doc.title='EyeSeeYou · Sortie vidéo'
      doc.documentElement.lang='fr'
      doc.body.style.margin='0'
      doc.body.style.backgroundColor='#000'
      const screen=doc.createElement('canvas')
      screen.setAttribute('aria-label','Rendu direct EyeSeeYou')
      Object.assign(screen.style,{position:'fixed',inset:'0',width:'100%',height:'100%',
        objectFit:'contain',cursor:'none'})
      doc.body.append(screen)
      const ctx=screen.getContext('2d',{alpha:false})
      if(!ctx)throw Error()
      current={win,screen,ctx}
      win.addEventListener('pagehide',()=>{
        if(current?.win===win)stop(false)
      },{once:true})
      sync()
      present()
      if(current)dialog.close()
    }catch{
      if(win&&!win.closed)win.close()
      stop(false)
      status.textContent='Impossible d’ouvrir la sortie vidéo. Autorise les fenêtres surgissantes pour cet atelier, puis réessaie.'
    }
  })
  // Some browsers omit pagehide when a popup is closed externally.
  document.getElementById('files').addEventListener('click',()=>{
    if(current?.win.closed)stop(false)
  })
  window.addEventListener('pagehide',()=>stop())
  sync()
  return present
}
