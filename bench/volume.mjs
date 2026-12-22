import {baseKeys,restoreBases,resetMissing} from '../src/cranial.js'
import {globeFaces,cornerFaces} from './globe.mjs'
import {nasalCut} from './nasal.mjs'
import {contour} from '../src/render/contour.js'
import {flank} from '../src/render/solid.js'
import {browProfile} from '../src/render/brow.js'
import {defaults,normalize,ranges,bounds,keyFor,skullKeys} from '../src/config.js'
import {frown} from '../src/presence/mimic.js'
import {deformBrow} from '../src/render/brow-motion.js'
import {Presence} from '../src/presence/index.js'
import {createVolume,nx,ny,nz,crest,obstacle} from '../src/render/volume.js'

async function startVolume(){
await restoreBases()
const el=id=>document.getElementById(id)
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const number=(n,d=0)=>n.toFixed(d).replace('.',',')
const mesh=el('mesh'),cut=el('cut')
const tick=1/120
let shape=defaults,side=1,token
if(location.hash.length>1){
  try{
    const options=JSON.parse(decodeURIComponent(location.hash.slice(1)))
    shape=normalize(options)
    side=options.eye===-1?-1:1
    token=options.token
  }
  catch{console.warn('Profil de coupe incorrect. Chargement du profil par défaut.')}
}
resetMissing(shape)
const c={...shape,blinkRate:0,partials:0,volumetric:true,skinContact:true}
const motor=new Presence({seed:431})
const sim=createVolume(deformBrow)
const pair=(body=sim)=>side===1?body.lids.slice(2,4):body.lids.slice(0,2)
const zero={...c,globeDepth:0,globeDepthR:0}
let reference,showZero=true,showFlat=true
const query=new URLSearchParams(location.search)
const key=k=>keyFor(c,k,side)
el('side').textContent=side<0?'Œil gauche':'Œil droit'
let browTab=false,depthTab=false,noseTab=false,faceTab=false,paired=false,sectionView
const globeHandle=el('globeHandle'),inset=el('globeDepth')
const insertion=()=>c[key('globeDepth')]
const gaze=()=>{
  const eye=side<0?frame.left:frame.right
  return {x:side*eye.x,y:eye.y}
}
const readout=el('read'),handle=el('handle')
const index=(x,y,k)=>(k*ny+y)*nx+x
const neutral={yaw:-.49,pitch:.16}
const camera={...neutral}
let frame,solvedDepth,blink=false,speed=.25,start=0,remainder=0,dirty=true
let manual={x:0,y:0,blink:0,near:0,pupil:.4}

function area(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(devicePixelRatio,2)
  const W=Math.round(w*r),H=Math.round(h*r)
  if(canvas.width!==W||canvas.height!==H){
    canvas.width=W
    canvas.height=H
  }
  const ctx=canvas.getContext('2d')
  ctx.setTransform(r,0,0,r,0,0)
  ctx.clearRect(0,0,w,h)
  return {ctx,w,h}
}

function line(ctx,points,color,width=1,fill){
  ctx.beginPath()
  for(const p of points)ctx.lineTo(p[0],p[1])
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  if(color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
}

// Intersect transverse material fibres with the chosen X plane. The nodes
// move laterally. Selecting the original middle column would skew the cut.
function intersect(lid,x){
  const a=lid.positions
  return Array.from({length:nz},(_,k)=>Array.from({length:ny},(_,j)=>{
    let i=3*index(0,j,k)
    for(let n=1;n<nx-1&&a[i+3]<x;n++)i+=3
    const f=clamp((x-a[i])/(a[i+3]-a[i]||1),0,1)
    return [x,a[i+1]+f*(a[i+4]-a[i+1]),a[i+2]+f*(a[i+5]-a[i+2])]
  }))
}

// Shell of each solid, including the lash line, inner face and attachments.
const quads=[]
function sheet(origin,incX,incY,width,height,layer,winding){
  for(let j=0;j<height-1;j++)for(let i=0;i<width-1;i++){
    const a=origin+i*incX+j*incY
    quads.push([a,a+incX,a+incX+incY,a+incY,layer,winding])
  }
}
sheet(index(0,0,nz-1),1,nx,nx,ny,2,1)
sheet(0,1,nx,nx,ny,0,-1)
// The lateral sections meet on all three layers. Only the opening
// has an exposed edge. Drawing internal caps would cut into the cheek.
sheet(index(flank,0,0),1,nx*ny,nx-2*flank,nz,1,1)
sheet(index(0,ny-1,0),1,nx*ny,nx,nz,1,-1)
for(const i of [0,nx-1])sheet(index(i,0,0),nx,nx*ny,ny,nz,1,i?1:-1)

function drawMesh(slices,profile,trace){
  const {ctx,w,h}=area(mesh)
  const a=Math.sin(camera.yaw),b=Math.cos(camera.yaw)
  const d=Math.sin(camera.pitch),e=Math.cos(camera.pitch)
  if(!paired&&side<0){ctx.translate(w,0);ctx.scale(-1,1)}
  const extent=Math.max(50,profile.arc[1]+profile.arc[3]+23)
  // Reserve vertical room for the farther temple in the oblique face view.
  const scale=faceTab?Math.min(w/(c.distance+66),h/(extent+12)):
    Math.min(w/(paired?c.distance+61:Math.max(61,c.distance/2+33)),h/extent)
  const focal=Math.max(faceTab?265:paired?178:88,profile.ends[2]*28)
  function project(x,y,z){
    z-=faceTab?5:9
    y-=extent*.5-(faceTab?21:20)
    const D=b*z-a*x,depth=d*y+e*D
    const s=scale*focal/(focal-depth)
    return [w/2+s*(b*x+a*z),h/2-s*(e*y-d*D),depth]
  }
  const faces=[]
  const views=(paired?[-1,1]:[side]).map(s=>{
    const body=s<0?sim.lids.slice(0,2):sim.lids.slice(2)
    const {cx,cy}=paired?contour(c,s):{cx:0,cy:0}
    const sign=paired?s:1
    const toView=(x,y,z)=>project(cx+sign*x,cy+y,z)
    const g=s<0?frame.left:frame.right
    const look={x:s*g.x,y:g.y},depth=c[keyFor(c,'globeDepth',s)]
    if(depthTab||paired){
      // Keep sphere winding independent of the mirrored material axes.
      globeFaces(faces,(x,y,z)=>project(cx+x,cy+y,z),{x:sign*look.x,y:look.y},c,depth)
      cornerFaces(faces,toView,look,c,depth,body)
    }
    return {body,sign,toView}
  })
  for(const {body,sign,toView} of views)for(const [which,lid] of body.entries()){
    const data=lid.positions
    const vertices=Array.from({length:data.length/3},(_,i)=>toView(data[3*i],data[3*i+1],data[3*i+2]))
    for(const [i,j,k,l,layer,winding] of quads){
      // In paired mode the medial end caps are internal.
      if(paired&&layer===1&&i%nx===0&&j%nx===0)continue
      const p=vertices[i],q=vertices[j],r=vertices[k],s=vertices[l]
      // Lighting in camera space. Average the two diagonals to keep a
      // continuous shade across the pair of triangles in each cell.
      const ux=(r[0]-p[0])/scale,uy=(p[1]-r[1])/scale,uz=r[2]-p[2]
      const vx=(s[0]-q[0])/scale,vy=(q[1]-s[1])/scale,vz=s[2]-q[2]
      const X=uy*vz-uz*vy,Y=uz*vx-ux*vz,Z=ux*vy-uy*vx
      // Opposite Y order on the lower lid. Cull back faces so a deeper
      // fold cannot draw through the skin at grazing incidence.
      if(Z*winding*sign*(which?-1:1)<=0)continue
      const light=Math.max(0,(-.36*X+.55*Y+.75*Z)*Math.sign(Z)/(Math.hypot(X,Y,Z)||1))
      const value=layer===2?24+53*light:layer===1?22+32*light:14+25*light
      const fill=`hsl(${layer===2?13+light*14:12} 51% ${value}%)`
      faces.push({depth:(p[2]+q[2]+r[2]+s[2])/4,p,q,r,s,fill})
    }
  }
  // Orbit around the centre of the cheekbones. In oblique views fit the
  // projected silhouette, including the near temple and its hidden flank.
  // The cut overlay shares this transform with the projected quads.
  if(faceTab&&faces.length&&w>20&&h>20){
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    for(const f of faces)for(const v of [f.p,f.q,f.r,f.s]){
      x0=Math.min(x0,v[0]);x1=Math.max(x1,v[0])
      y0=Math.min(y0,v[1]);y1=Math.max(y1,v[1])
    }
    const fit=Math.min(1,(w-20)/(x1-x0),(h-20)/(y1-y0))
    ctx.translate(.5*(w-fit*(x0+x1)),.5*(h-fit*(y0+y1)))
    ctx.scale(fit,fit)
  }
  faces.sort((u,v)=>u.depth-v.depth)
  ctx.lineJoin='round'
  for(const {p,q,r,s,fill,globe} of faces){
    line(ctx,[p,q,r],fill,.7,fill)
    line(ctx,[r,s,p],fill,.7,fill)
    line(ctx,[p,q,r,s,p],globe?'#0c222955':'rgba(30,18,16,.47)',.8)
  }
  // Only a guide, traced along an actual row of the anterior surface.
  if(b>=0)for(const {body,toView} of views){
    const p=body[0].positions
    const ridge=Array.from({length:nx},(_,i)=>{
      const a=3*index(i,crest,nz-1)
      return toView(p[a],p[a+1],p[a+2])
    })
    line(ctx,ridge,'#36233a',3)
    line(ctx,ridge,'#e3d6ff',1.65)
  }
  if(paired){
    const y=+el('planeY').value
    ctx.beginPath()
    for(const [a0,b0] of b>=0?trace.outer:trace.inner){
      const p=project(a0.x,y,a0.z),q=project(b0.x,y,b0.z)
      ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1])
    }
    ctx.lineWidth=3.3;ctx.strokeStyle='#4e271daa';ctx.stroke()
    ctx.lineWidth=1.6;ctx.strokeStyle='#fff9e9';ctx.stroke()
    return
  }
  for(const slice of slices){
    const points=slice[b>=0?nz-1:0]
    const path=points.map(p=>project(...p))
    line(ctx,path,'#4e271d99',3)
    ctx.setLineDash([4,3])
    line(ctx,path,'#fff9e9',1.45)
    ctx.setLineDash([])
    const [x,y]=path[0]
    ctx.beginPath();ctx.arc(x,y,3,0,2*Math.PI)
    ctx.fillStyle='#fffaee';ctx.fill()
  }
}

function drawCut(slices,x,profile){
  const {ctx,w,h}=area(cut)
  // Orthographic Y/Z section. Use one scale for both axes.
  const [,y0,z0]=slices[0][nz-1][crest]
  const reach=profile.arc[3]*1.5
  const top=Math.max(30,y0+reach+1,slices[0][nz-1].at(-1)[1]+2)
  const bottom=Math.min(-18,y0-reach-1,slices[1][nz-1].at(-1)[1]-2)
  const front=Math.max(28,z0+4,c.globeRadius+c.apex+10,...slices.flatMap(l=>l[nz-1].map(p=>p[2]+3)))
  const back=depthTab?-(c.globeRadius+10):-3
  const centerZ=(front+back)/2
  // Auto-fit extreme values only between pointer gestures.
  if(!gesture)sectionView={mid:(top+bottom)/2,zMid:centerZ,scale:Math.min(w/(front-back),h/(top-bottom))}
  const {scale,mid,zMid}=sectionView
  const at=(z,y)=>[w*.5+(z-zMid)*scale,h*.5-(y-mid)*scale]
  const grid=(z,y)=>at(z,y).map(v=>Math.round(v)+.5)
  const zSpan=w/scale/2,ySpan=h/scale/2
  for(let i=Math.ceil(zMid-zSpan);i<=zMid+zSpan;i++)
    line(ctx,[grid(i,mid+ySpan),grid(i,mid-ySpan)],i%5?'#16181a':'#222529',.8)
  for(let j=Math.ceil(mid-ySpan);j<=mid+ySpan;j++)
    line(ctx,[grid(zMid-zSpan,j),grid(zMid+zSpan,j)],j%5?'#16181a':'#222529',.8)
  const floor=obstacle(gaze(),c,insertion()),outline=[]
  for(let row=0;row<=h+1;row++){
    const y=mid+(h*.5-row)/scale
    outline.push(at(floor(x,y),y))
  }
  const throughGlobe=Math.abs(x)<c.globeRadius
  globeHandle.hidden=!depthTab||!throughGlobe
  if(depthTab&&!throughGlobe){
    ctx.setLineDash([3,4])
    line(ctx,outline,'#86bec8a8',1.2)
    ctx.setLineDash([])
  }else if(depthTab){
    // True sagittal section of a sphere at x, including its rear wall.
    // The dashed extension outside the globe is the solver's support.
    const z=-insertion(),r=Math.sqrt(Math.max(0,c.globeRadius**2-x*x))
    const [cx,cy]=at(z,0),radius=Math.max(1,r*scale)
    const disk=[]
    for(let i=0;i<=200;i++){
      const a=i/200*2*Math.PI,y=r*Math.sin(a),dz=r*Math.cos(a)
      const front=dz>0&&x*x+y*y<c.globeRadius**2*.70139
      disk.push(at(front?floor(x,y):z+dz,y))
    }
    const shade=ctx.createRadialGradient(cx+radius*.42,cy-radius*.36,0,cx,cy,1.13*radius)
    shade.addColorStop(0,'#2d666f98');shade.addColorStop(.8,'#1c404ab8');shade.addColorStop(1,'#0e242ce0')
    ctx.setLineDash([3,4])
    line(ctx,outline,'#86bec8a8',1.2)
    ctx.setLineDash([])
    line(ctx,disk,'#91d3d9',1.6,shade)
    line(ctx,[[cx-.75*radius,cy],[cx+.75*radius,cy]],'#9acfd653',1)
    if(showZero&&Math.abs(z)>.01){
      ctx.setLineDash([2,4])
      line(ctx,[at(0,-r),at(0,r)],'#a6e2eb7a',1)
      ctx.setLineDash([])
    }
    globeHandle.style.left=cx+'px'
    globeHandle.style.top=cy+'px'
  }else{
    const paint=ctx.createLinearGradient(0,0,w*.78,0)
    paint.addColorStop(0,'#1b363f0a')
    paint.addColorStop(1,'#39798891')
    line(ctx,[[0,0],...outline,[0,h]],null,0,paint)
    line(ctx,outline,'#91d3d9',1.6)
  }
  const [hx,hy]=at(z0,y0)
  // Near the shared midline the crest is no longer controlled by
  // a single brow, and the inverse drag would divide by zero.
  if(browTab){
    handle.hidden=profile.column(x).gain<.45
    el('cue').textContent=handle.hidden?'Changer de plan pour saisir le sourcil':'Glisser le point violet en coupe'
  }
  handle.style.left=hx+'px';handle.style.top=hy+'px'
  readout.textContent=depthTab?(throughGlobe?'Centre Z '+number(-insertion(),2)+' mm':'Hors du globe'):'Z '+number(z0,1)+' mm'
  if(depthTab)el('cue').textContent=throughGlobe?'Glisser le centre bleu en coupe':'Coupe hors du globe'
  const neutralSlices=reference?pair(reference).map(lid=>intersect(lid,x)):slices
  for(const [which,layers] of slices.entries()){
    const cells=layers.map(row=>row.map(([,y,z])=>at(z,y)))
    for(let k=1;k<nz;k++){
      const polygon=[...cells[k],...cells[k-1].slice().reverse()]
      line(ctx,polygon,'#aa6549',.8,k===nz-1?'#cc8d62':'#8c4336')
    }
    for(let j=0;j<ny;j++){
      line(ctx,cells.map(row=>row[j]),'#542914',.9)
    }
    for(let k=0;k<nz;k++){
      const color=k===nz-1?'#fbd093':k?'#f58b64':'#d99e83'
      line(ctx,cells[k],color,k===nz-1?1.9:1.2)
      for(const [u,v] of cells[k]){
        ctx.beginPath();ctx.arc(u,v,k===nz-1?2.45:1.65,0,2*Math.PI)
        ctx.fillStyle=color;ctx.fill()
        ctx.strokeStyle='#6b3f2a';ctx.lineWidth=.8;ctx.stroke()
      }
    }
    // The local path crosses the three layers three intervals from the
    // margin. Measuring the 2D section includes shear in the Y direction.
    const j=3
    let length=0
    for(let k=1;k<nz;k++){
      const a=layers[k-1][j],b=layers[k][j]
      length+=Math.hypot(a[1]-b[1],a[2]-b[2])
    }
    const [u,v]=cells[nz-1][j]
    const rightEdge=w-6
    const delta=layers[nz-1][j][2]-neutralSlices[which][nz-1][j][2]
    const compareDepth=depthTab&&showZero
    const text=compareDepth?'ΔZ '+(delta>.005?'+':'')+number(delta,2)+' mm':number(length,2)+' mm'
    ctx.font=(w<420?'10px':'11px')+' Space, monospace'
    const left=rightEdge-ctx.measureText(text).width
    const textY=u+20<left?v:v+(which?22:-22)
    line(ctx,[[u+4,v],[Math.min(left-7,u+10),textY],[left-7,textY]],'#efbb82',1)
    ctx.fillStyle='#ffdaa8';ctx.fillText(text,left,textY+3)
  }
  if(reference){
    for(const slice of neutralSlices){
      const path=slice[nz-1].map(([,y,z])=>at(z,y))
      ctx.setLineDash([4,3])
      line(ctx,path,'#08121992',3)
      line(ctx,path,'#f3ffffe3',1.45)
      ctx.setLineDash([])
    }
  }
  if(handle.hidden){
    ctx.beginPath();ctx.arc(hx,hy,3.8,0,Math.PI*2)
    ctx.fillStyle='#e7d9ff';ctx.fill()
    ctx.strokeStyle='#4b375e';ctx.lineWidth=1.2;ctx.stroke()
  }
  ctx.fillStyle='#aaaeb0';ctx.font='10px Space, monospace'
  ctx.fillText('Avant →',w-57,h-10)
  const y=h-13
  line(ctx,[[9,y-4],[9,y],[9+5*scale,y],[9+5*scale,y-4]],'#aaaeb0',1)
  ctx.fillText('5 mm',9,h-22)
}

function render(){
  compare()
  const profile=browProfile(c,side)
  if(paired){
    const {ctx,w,h}=area(cut)
    const y=+el('planeY').value
    el('section').textContent='Y '+number(y,1)+' mm'
    drawMesh(null,profile,nasalCut(ctx,w,h,sim,c,y,faceTab?{frame,reference}:null))
  }else{
    const x=+el('slice').value
    const slices=pair().map(lid=>intersect(lid,x))
    drawMesh(slices,profile)
    drawCut(slices,x,profile)
  }
  dirty=false
}

function step(seconds){
  const motorFrame=motor.step(seconds,{light:.45},c)
  const amount=blink?(side<0?motorFrame.left:motorFrame.right).blink:manual.blink
  frame=frown(motor.snapshot({...manual,blink:amount},c),c)
  dirty=sim.update(frame,c)!==false||dirty
  solvedDepth=insertion()
  if(reference)dirty=reference.update(frame,zero)!==false||dirty
  if(blink){
    el('closure').value=Math.round(amount*100)
    output('closure')
    if(!motor.blinks.length)blink=false
  }
}

function animate(time){
  if(!document.hidden){
    remainder+=Math.min(.066,(time-start)/1000)*speed
    while(remainder>=tick){step(tick);remainder-=tick}
    // Do not display a moved globe against last tick's tissue. Feed a
    // depth gesture through the live solver, even at quarter speed.
    if(dirty&&solvedDepth===insertion())render()
  }
  start=time
  requestAnimationFrame(animate)
}

function output(id){
  const input=el(id),x=+input.value
  const mm=(x>0?'+':'')+number(x,1)+' mm'
  const value=Object.hasOwn(controls,id)?number(c[key(id)],2)+(factors.includes(id)?' ×':' mm'):
    id==='globeDepth'?((x>0?'＋':x<0?'−':'')+number(Math.abs(x),2)+' mm'):id==='slice'||id==='planeY'?mm:id==='depth'?number(x,2)+' ×':
    id==='yaw'||id==='pitch'?number(x)+'°':number(x)+' %'
  input.parentElement.querySelector('output').value=value
  if(id==='slice'&&!paired)el('section').textContent=x===0?'Centre':(x<0?'Nez · ':'Tempe · ')+mm
}
function change({id,value}){
  const x=+value
  if((id==='globeDepth'||Object.hasOwn(controls,id))&&connected)el('linkState').textContent='Réglages de coupe · Appliquer pour enregistrer'
  if(id==='globeDepth')c[key(id)]=x
  if(id==='closure'){blink=false;manual.blink=x/100}
  if(id==='yaw')manual.x=x/28
  if(id==='pitch')manual.y=x/20
  if(id==='depth')c.tissueDepth=x
  if(id==='stiffness')c.volumeRigidity=x/100
  if(Object.hasOwn(controls,id)){
    c[key(id)]=x
  }
  output(id)
  if(frame&&id!=='globeDepth')step(0)
  dirty=true
}
const controls={
  faceCurve:'Courbure',templeDepth:'Tempes',cheekVolume:'Pommettes',
  templeStart:'Départ tempe',orbitalRim:'Rebord orbitaire',cheekHeight:'Haut. pommettes',
  noseBridge:'Saillie',noseWidth:'Largeur',
  browHeight:'Hauteur',browPeak:'Sommet · X',browArch:'Courbure',
  browHead:'Tête · nez',browTail:'Queue · tempe',browPad:'Saillie',browBreadth:'Épaisseur'
}
const faceControls=['faceCurve','templeDepth','cheekVolume','templeStart','orbitalRim','cheekHeight']
const factors=['browPad','noseBridge','faceCurve','templeDepth','cheekVolume','orbitalRim']
const nasalControls=['noseBridge','noseWidth']
const archControls=Object.keys(controls).filter(id=>!nasalControls.includes(id)&&!faceControls.includes(id))
const panel=el('sliders')
for(const [id,title] of Object.entries(controls)){
  const label=document.createElement('label')
  const [min,max]=ranges[id]
  const x=c[key(id)]
  const output=document.createElement('output'),input=document.createElement('input')
  output.setAttribute('for',id)
  Object.assign(input,{id,type:'range',min:Math.min(min,x),max:Math.max(max,x),step:'any',defaultValue:x})
  label.append(title+' ',output,input)
  panel.append(label)
}
inset.min=Math.min(ranges.globeDepth[0],insertion())
inset.max=Math.max(ranges.globeDepth[1],insertion())
inset.defaultValue=insertion()
const sliders=[...panel.querySelectorAll('input')]
let connected=false
let tab
const modes=['brow','depth','lids','nose','face']
// Remember a separate cutting plane for the nasal close-up. The initial
// face section passes just below the aperture, through both cheek pads.
const planes={nose:{min:-6,max:13,defaultValue:3,value:3},face:{min:-9,max:19,defaultValue:-8,value:-8}}
function compare(){
  const flat=faceTab&&showFlat
  if(!flat&&!(depthTab&&showZero&&insertion()!==0)){reference=null;return}
  reference??=createVolume(deformBrow)
  Object.assign(zero,c,flat?{faceCurve:0,templeDepth:0,cheekVolume:0,orbitalRim:0}:{globeDepth:0,globeDepthR:0})
  reference.update(frame,zero)
}
function tabs(name){
  const plane=el('planeY')
  if(tab!==name){
    if(paired)planes[tab].value=+plane.value
    if(planes[name])Object.assign(plane,planes[name])
    reference=null
  }
  const changed=tab!==name&&(paired||!!planes[name])
  tab=name
  noseTab=name==='nose'
  faceTab=name==='face'
  el('labLink').href='../v5.15/?lab='+(name==='lids'?'volume':name)
  paired=noseTab||faceTab
  if(changed)recenter()
  document.querySelector('.study').classList.toggle('face',faceTab)
  document.querySelector('.legend .support').parentElement.hidden=noseTab
  document.querySelector('.legend .ridge').parentElement.hidden=paired
  el('cutTitle').textContent=faceTab?'Coupe du visage':noseTab?'Coupe horizontale':'Coupe verticale'
  el('side').textContent=paired?'Paire':side<0?'Œil gauche':'Œil droit'
  readout.hidden=paired
  el('applyNose').hidden=!connected||!noseTab
  el('applyFace').hidden=!connected||!faceTab
  el('showFlat').hidden=!faceTab
  el('showSkull').hidden=el('boneLegend').hidden=!faceTab
  panel.classList.toggle('nose',noseTab)
  panel.classList.toggle('face',faceTab)
  output(paired?'planeY':'slice')
  mesh.setAttribute('aria-label',paired?'Paire en perspective. Glisser pour tourner.':'Paupières en perspective. Glisser pour tourner.')
  cut.setAttribute('aria-label',faceTab?'Section horizontale du visage de tempe à tempe, avant en haut':noseTab?'Section horizontale à travers la racine nasale':'Section verticale des paupières et du globe')
  browTab=tab==='brow'
  depthTab=tab==='depth'
  for(const id of modes)el(id+'Tab').setAttribute('aria-pressed',String(tab===id))
  const visible=paired?['planeY','closure','yaw','pitch',...(faceTab?faceControls:nasalControls)]:
    browTab?['slice',...archControls]:
    depthTab?['slice','globeDepth','closure','yaw','pitch']:
    ['slice','closure','yaw','pitch','depth','stiffness']
  for(const input of sliders)input.parentElement.hidden=!visible.includes(input.id)
  panel.classList.toggle('brow',browTab)
  panel.classList.toggle('depth',depthTab)
  readout.classList.toggle('depth',depthTab)
  el('applyBrow').hidden=!connected||!browTab
  el('applyDepth').hidden=!connected||!depthTab
  el('nodes').hidden=browTab||depthTab||paired
  el('cue').hidden=!browTab&&!depthTab&&!paired
  el('cue').textContent=faceTab?'Arcade':noseTab?'De gauche à droite':depthTab?'Glisser le centre bleu en coupe':'Glisser le point violet en coupe'
  handle.hidden=!browTab
  globeHandle.hidden=el('showZero').hidden=!depthTab
  updateCaption()
  dirty=true
}
function updateCaption(){
  el('flatLegend').hidden=!faceTab||!showFlat
  cut.parentElement.title=paired?'Plan horizontal dans le repère du visage. L’avant est en haut.':depthTab&&showZero?
    'ΔZ mesure le déplacement de la surface au quatrième rang de points depuis les cils, par rapport à la pose à 0 mm. Le signe positif indique une avancée.':
    'Les cotes mesurent la traversée des trois couches au quatrième rang de points depuis le bord des cils.'
}
for(const id of modes)el(id+'Tab').onclick=()=>tabs(id)
el('showSkull').onclick=()=>{
  const params=Object.fromEntries([...baseKeys,...skullKeys,'globeRadius','globeDepth','globeDepthR','symmetry'].map(k=>[k,c[k]]))
  window.open((location.protocol==='file:'?'./Crane.html':'./atlas.html')+'?eyes&orbits#'+encodeURIComponent(JSON.stringify(params)),'_blank','noopener')
}
tabs(query.has('face')||query.has('skull')?'face':query.has('nose')?'nose':query.has('depth')?'depth':query.has('brow')?'brow':'lids')
el('showFlat').onclick=()=>{
  showFlat=!showFlat
  el('showFlat').setAttribute('aria-pressed',String(showFlat))
  updateCaption()
  dirty=true
}
el('showZero').onclick=()=>{
  showZero=!showZero
  el('showZero').setAttribute('aria-pressed',String(showZero))
  updateCaption()
  dirty=true
}

// One local channel per launch. The main tab owns storage and undo.
if(typeof token==='string'&&'BroadcastChannel' in window){
  const port=new BroadcastChannel('eye-section-'+token)
  const status=el('linkState')
  let pending
  const values=ids=>Object.fromEntries(ids.map(id=>[id,c[key(id)]]))
  const original=values([...Object.keys(controls),'globeDepth'])
  let sent
  port.onmessage=({data})=>{
    clearTimeout(pending)
    if(data==='connected'){
      connected=true
      status.textContent='Coupe reliée au labo'
      tabs(tab)
    }
    if(data==='symmetry')status.textContent='Symétrie modifiée. Rouvre la coupe depuis le labo.'
    if(data==='applied'){
      Object.assign(original,sent)
      status.textContent='Réglage appliqué · Annulation dans le labo'
    }
  }
  port.postMessage('ready')
  el('applyFace').onclick=el('applyNose').onclick=el('applyDepth').onclick=el('applyBrow').onclick=()=>{
    sent=values(faceTab?faceControls:noseTab?nasalControls:depthTab?['globeDepth']:archControls)
    port.postMessage(Object.fromEntries(Object.entries(sent).filter(([id,x])=>x!==original[id])))
    clearTimeout(pending)
    pending=setTimeout(()=>{status.textContent='Labo déconnecté. Rouvre la coupe depuis le labo.'},2400)
  }
  window.addEventListener('pagehide',()=>{port.postMessage('close');port.close()},{once:true})
}

function adjust(id,x){
  const input=el(id),[lo,hi]=bounds[id]
  const value=+clamp(x,lo,hi).toFixed(4)
  input.min=Math.min(+input.min,value)
  input.max=Math.max(+input.max,value)
  input.value=value
  change(input)
}
let gesture
globeHandle.onpointerdown=e=>{
  if(gesture||!e.isPrimary||e.button!==0)return
  globeHandle.setPointerCapture(e.pointerId)
  gesture={x:e.clientX,depth:insertion(),scale:sectionView.scale}
}
globeHandle.onpointermove=e=>{
  if(!gesture||!globeHandle.hasPointerCapture(e.pointerId))return
  adjust('globeDepth',gesture.depth+(gesture.x-e.clientX)/gesture.scale)
}
globeHandle.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return
  e.preventDefault()
  const step=e.shiftKey?.5:.05
  adjust('globeDepth',e.key==='Home'?0:insertion()+(e.key==='ArrowLeft'?step:-step))
}
globeHandle.onlostpointercapture=()=>{gesture=null;dirty=true}
handle.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  handle.setPointerCapture(e.pointerId)
  const col=browProfile(c,side).column(+el('slice').value)
  gesture={x:e.clientX,y:e.clientY,h:c[key('browHeight')],z:col.depth(col.y),scale:sectionView.scale}
}
handle.onlostpointercapture=()=>{gesture=null;dirty=true}
handle.onpointermove=e=>{
  if(!gesture||!handle.hasPointerCapture(e.pointerId))return
  const {x,y,h,z,scale}=gesture
  adjust('browHeight',h+(y-e.clientY)/scale)
  const col=browProfile(c,side).column(+el('slice').value)
  if(col.gain<.45)return
  adjust('browPad',c[key('browPad')]+(z+(e.clientX-x)/scale-col.depth(col.y))/col.gain)
}
handle.onkeydown=e=>{
  const delta={ArrowUp:['browHeight',.1],ArrowDown:['browHeight',-.1],ArrowLeft:['browPad',-.01],ArrowRight:['browPad',.01]}[e.key]
  if(!delta)return
  e.preventDefault()
  const [id,step]=delta
  adjust(id,c[key(id)]+step*(e.shiftKey?5:1))
}
for(const input of sliders)input.oninput=()=>change(input)
function setSpeed(x){
  speed=x
  for(const button of document.querySelectorAll('[data-speed]'))
    button.setAttribute('aria-pressed',String(+button.dataset.speed===x))
}
for(const button of document.querySelectorAll('[data-speed]'))
  button.onclick=()=>setSpeed(+button.dataset.speed)
el('blink').onclick=()=>{
  manual.blink=0
  motor.blink()
  blink=true
}
el('reset').onclick=()=>{
  if(!browTab)motor.reset()
  for(const input of sliders){
    if(input.parentElement.hidden)continue
    input.value=input.defaultValue
    change(input)
  }
  if(!browTab)setSpeed(.25)
  recenter()
}
function recenter(){Object.assign(camera,faceTab?{yaw:.20,pitch:.42}:noseTab?{yaw:0,pitch:.10}:neutral);dirty=true}
el('recenter').onclick=recenter

let drag
mesh.onpointerdown=e=>{
  mesh.setPointerCapture(e.pointerId)
  drag={...camera,x:e.clientX,y:e.clientY}
}
mesh.onlostpointercapture=()=>{drag=null}
mesh.onpointermove=e=>{
  if(!drag||!mesh.hasPointerCapture(e.pointerId))return
  camera.yaw=drag.yaw+(paired?1:side)*(e.clientX-drag.x)*.009
  camera.pitch=clamp(drag.pitch+(e.clientY-drag.y)*.009,-1.4,1.4)
  dirty=true
}
mesh.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return
  e.preventDefault()
  if(e.key==='Home')recenter()
  camera.yaw+=.15*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))
  camera.pitch=clamp(camera.pitch+.15*((e.key==='ArrowDown')-(e.key==='ArrowUp')),-1.4,1.4)
  dirty=true
}

el('depth').defaultValue=c.tissueDepth
el('stiffness').defaultValue=Math.round(c.volumeRigidity*100)
for(const input of sliders)change(input)
el('nodes').textContent=number(2*nx*ny*nz)+' points · '+nz+' couches'
step(0)
el('error').hidden=true
document.querySelector('main').hidden=false
new ResizeObserver(()=>{dirty=true}).observe(mesh)
document.fonts.ready.then(()=>{dirty=true})
animate(performance.now())

}
startVolume()
