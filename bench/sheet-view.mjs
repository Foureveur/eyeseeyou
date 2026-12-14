import {N,M,H} from '../src/render/sheet.js'

// Fixed scale, shared by all gestures. The reading itself is never clipped.
const colours=['#294055','#418884','#edc796','#ed7251']
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function ramp(){
  const c=document.createElement('canvas')
  c.width=256;c.height=1
  const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,256,0)
  colours.forEach((v,i)=>g.addColorStop(i/(colours.length-1),v))
  ctx.fillStyle=g;ctx.fillRect(0,0,256,1)
  const rgb=ctx.getImageData(0,0,256,1).data
  return Array.from({length:256},(_,i)=>'rgb('+rgb.slice(i*4,i*4+3).join(',')+')')
}

export function sheetView(tools,front,depthScale,label,reading){
  const canvas=document.createElement('canvas')
  canvas.id='sheet';canvas.tabIndex=0
  canvas.setAttribute('aria-label','Maillage de la glabelle. Flèches pour tourner, entrée pour changer de vue.')
  const ctx=canvas.getContext('2d'),palette=ramp()
  const x=new Float32Array(N*M),y=new Float32Array(N*M),z=new Float32Array(N*M)
  const cells=Array.from({length:(M-1)*(N-1)},(_,k)=>k+Math.floor(k/(N-1)))
  let yaw=.21,pitch=.98,zoomZ=4,selected=-1,drag,frame
  const fmt=(v,d)=>(+v.toFixed(d)).toFixed(d).replace('.',',')

  function draw(grid){
    frame=grid
    const {sheet,active,width}=grid
    const W=canvas.clientWidth,L=canvas.clientHeight
    const dpr=Math.min(window.devicePixelRatio,2,2000/Math.max(W,L))
    const pw=Math.round(W*dpr),ph=Math.round(L*dpr)
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,W,L)
    const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch)
    const top=tools.offsetTop+tools.offsetHeight+12
    const available=L-top-35
    const spanX=width*ca+Math.abs(sa)*1.5*zoomZ
    const spanY=(M-1)*H*cb+Math.abs(sb)*(width*Math.abs(sa)+1.5*zoomZ*ca)
    const scale=Math.min((W-32)/spanX,available/spanY)
    let peak=0
    // Orthographic camera about the centre of the resting sheet. Keep the
    // original material index when a point is selected and the pose changes.
    for(let j=0;j<M;j++)for(let i=0;i<N;i++){
      const n=j*N+i
      const X=width*(i/(N-1)-.5)+(active?sheet.u[n]:0)
      const Y=(j-(M-1)/2)*H+(active?sheet.v[n]:0)
      const Z=zoomZ*(active?sheet.w[n]:0)
      const depth=Z*ca-X*sa
      x[n]=W/2+scale*(X*ca+Z*sa)
      y[n]=top+available/2-scale*(Y*cb+depth*sb)
      z[n]=depth*cb-Y*sb
      if(i<N-1&&active&&sheet.strain[n]<sheet.strain[peak])peak=n
    }

    // Draw from back to front. Each cell takes the mean shortening of its
    // two horizontal edges. The probe reads a single edge at full precision.
    const depth=n=>z[n]+z[n+1]+z[n+N]+z[n+N+1]
    cells.sort((a,b)=>depth(a)-depth(b))
    ctx.lineWidth=W<500?.65:.9
    ctx.strokeStyle='#07141bb3'
    for(const n of cells){
      const compression=active?-.5*(sheet.strain[n]+sheet.strain[n+N]):0
      ctx.fillStyle=palette[clamp(Math.round(compression*255/.08),0,255)]
      ctx.beginPath()
      ctx.moveTo(x[n],y[n]);ctx.lineTo(x[n+1],y[n+1])
      ctx.lineTo(x[n+N+1],y[n+N+1]);ctx.lineTo(x[n+N],y[n+N])
      ctx.closePath();ctx.fill();ctx.stroke()
    }
    const n=selected<0?peak:selected
    if(selected>=0||peak){
      ctx.beginPath();ctx.moveTo(x[n],y[n]);ctx.lineTo(x[n+1],y[n+1])
      ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke()
      ctx.beginPath();ctx.arc(x[n],y[n],4,0,2*Math.PI)
      ctx.fillStyle='#061522';ctx.fill();ctx.stroke()
    }
    const amount=active?-sheet.strain[n]:0
    label.textContent=selected<0?(active?'Maximum':'Repos'):'Nœud '+(n%N+1)+' · '+(Math.floor(n/N)+1)
    reading.textContent=(amount<0?'Extension ':'Compression ')+fmt(100*Math.abs(amount),1)+' % · Z '+fmt(active?sheet.w[n]:0,2)+' mm'
  }

  function refresh(){
    front.setAttribute('aria-pressed',String(!yaw&&!pitch))
    if(frame&&canvas.isConnected)draw(frame)
  }
  front.onclick=()=>{
    const flat=!yaw&&!pitch
    yaw=flat?.21:0;pitch=flat?.98:0
    refresh()
  }
  depthScale.onclick=()=>{
    zoomZ=zoomZ===4?1:4
    depthScale.textContent='Z ×'+zoomZ
    depthScale.setAttribute('aria-pressed',String(zoomZ===4))
    refresh()
  }
  canvas.onkeydown=e=>{
    if(e.key==='Enter')return front.click()
    if(e.key==='ArrowRight')yaw+=.08
    else if(e.key==='ArrowLeft')yaw-=.08
    else if(e.key==='ArrowUp')pitch+=.08
    else if(e.key==='ArrowDown')pitch-=.08
    else return
    e.preventDefault()
    yaw=clamp(yaw,-1.15,1.15);pitch=clamp(pitch,-1.35,1.35)
    refresh()
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false}
  }
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<5)return
    drag.moved=true
    yaw=clamp(drag.yaw+dx*.009,-1.15,1.15)
    pitch=clamp(drag.pitch-dy*.009,-1.35,1.35)
    refresh()
  }
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onpointerup=e=>{
    if(!drag||!e.isPrimary||drag.moved)return
    const rect=canvas.getBoundingClientRect()
    let best=18**2
    selected=-1
    for(let n=0;n<N*M;n++){
      if(n%N===N-1)continue
      const d=(x[n]-e.clientX+rect.left)**2+(y[n]-e.clientY+rect.top)**2
      if(d<best){best=d;selected=n}
    }
    refresh()
  }
  return {canvas,draw}
}
