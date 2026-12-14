import {skullSection} from './skull.mjs'
import {keyFor} from '../src/config.js'
import {obstacle} from '../src/render/volume.js'
import {contour} from '../src/render/contour.js'
import {tets,row,layer,nz} from '../src/render/solid.js'

// Section the actual tetrahedra, including those cut by the lash boundary.
// Never fill between separate facets across the palpebral opening.
function section(sim,c,y){
  const patches=Array.from({length:nz-1},()=>[])
  const traces=Array.from({length:nz},()=>[])
  const dots=Array.from({length:nz},()=>[])
  const fibres=[]
  let ridge=null
  for(const s of [-1,1]){
    const {cx,cy}=contour(c,s)
    const plane=y-cy
    for(const lid of s<0?sim.lids.slice(0,2):sim.lids.slice(2,4)){
      const p=lid.positions
      const below=[],above=[],cache=new Map()
      function edge(a,b){
        const id=a*p.length+b
        if(cache.has(id))return cache.get(id)
        const t=(plane-p[a+1])/(p[b+1]-p[a+1])
        const x=cx+s*(p[a]+t*(p[b]-p[a]))
        const z=p[a+2]+t*(p[b+2]-p[a+2])
        const k=Math.floor(a/layer)
        const surface=k===Math.floor(b/layer)?k:-1
        const column=a%row===b%row?a%row:-1
        const hit={x,z,surface,column}
        if(surface>=0&&column>=0)dots[surface].push(hit)
        cache.set(id,hit)
        return hit
      }
      // Most cells sit wholly above or below the plane.
      for(let i=0;i<tets.length;i+=4){
        const lower=p[tets[i]+1]<plane
        if(lower===(p[tets[i+1]+1]<plane)&&lower===(p[tets[i+2]+1]<plane)&&
           lower===(p[tets[i+3]+1]<plane))continue
        below.length=above.length=0
        for(let j=i;j<i+4;j++){
          const a=tets[j]
          // Count coplanar vertices on only one side of the cut.
          if(p[a+1]<plane)below.push(a)
          else above.push(a)
        }
        const [a,b]=below,[u,v]=above
        const face=below.length===1?above.map(n=>edge(a,n)):
          above.length===1?below.map(n=>edge(n,u)):
          [edge(a,u),edge(a,v),edge(b,v),edge(b,u)]
        // Common winding lets the canvas fill adjacent patches in one pass
        // without dark antialiasing seams along internal tetrahedron edges.
        let area=0
        for(let j=0;j<face.length;j++){
          const A=face[j],B=face[(j+1)%face.length]
          area+=A.x*B.z-B.x*A.z
          if(A.surface>=0&&A.surface===B.surface){
            traces[A.surface].push([A,B])
            if(A.surface===nz-1&&A.x*B.x<=0){
              const z=A.x===B.x?Math.max(A.z,B.z):A.z-A.x*(B.z-A.z)/(B.x-A.x)
              if(ridge===null||z>ridge)ridge=z
            }
          }
          if(A.column>=0&&A.column===B.column)fibres.push([A,B])
        }
        if(Math.abs(area)<1e-10)continue
        const first=Math.min(tets[i],tets[i+1],tets[i+2],tets[i+3])
        patches[Math.floor(first/layer)].push(area<0?face.reverse():face)
      }
    }
  }
  return {patches,traces,dots,fibres,ridge}
}

// Keep the rear hemisphere spherical. On the anterior surface sample the
// same moving corneal contact field as in the sagittal globe section.
function globeSection(ctx,X,Y,scale,frame,c,y,s){
  const {cx,cy}=contour(c,s)
  const plane=y-cy,R=c.globeRadius
  if(Math.abs(plane)>=R)return
  const depth=c[keyFor(c,'globeDepth',s)]
  const eye=s<0?frame.left:frame.right
  const floor=obstacle({x:s*eye.x,y:eye.y},c,depth)
  const r=Math.sqrt(R*R-plane*plane),radius=r*scale
  const u=X(cx),v=Y(-depth)
  const shade=ctx.createRadialGradient(u-.36*radius,v-.42*radius,0,u,v,1.13*radius)
  shade.addColorStop(0,'#2d666f98');shade.addColorStop(.8,'#1c404ab8');shade.addColorStop(1,'#0e242ce0')
  ctx.beginPath()
  for(let i=0;i<200;i++){
    const angle=Math.PI*i/100,x=r*Math.sin(angle),dz=r*Math.cos(angle)
    const front=dz>0&&x*x+plane*plane<R*R*.70139
    ctx.lineTo(X(cx+s*x),Y(front?floor(x,plane):dz-depth))
  }
  ctx.closePath()
  ctx.fillStyle=shade;ctx.fill()
  ctx.strokeStyle='#91d3d9';ctx.lineWidth=1.35;ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(u-radius*.65,v);ctx.lineTo(u+radius*.65,v)
  ctx.strokeStyle='#9acfd653';ctx.lineWidth=1;ctx.stroke()
}

// Horizontal X/Z section in the face frame, with identical X and Z scales.
export function nasalCut(ctx,w,h,sim,c,y,face=null){
  if(w<=0||h<=0)return {outer:[],inner:[]}
  const {patches,traces,dots,fibres,ridge}=section(sim,c,y)
  const bone=face?skullSection(c,y):[]
  const baseline=face?.reference?section(face.reference,c,y).traces[nz-1]:null
  let reach=face?c.distance/2+29:Math.max(15,c.distance/2-7)
  let front=21,back=3
  // Keep the frame stable while the cut traverses the eyes. Also fit
  // the extreme profiles allowed by the laboratory's numeric inputs.
  if(face)for(const s of [-1,1]){
    const depth=c[keyFor(c,'globeDepth',s)]
    front=Math.max(front,c.globeRadius+c.apex-depth+1)
    back=Math.min(back,-depth-c.globeRadius-1)
  }
  function fit({x,z}){
    if(face)reach=Math.max(reach,Math.abs(x)+3)
    else if(Math.abs(x)>reach+2)return
    front=Math.max(front,z+1)
    back=Math.min(back,z-1)
  }
  for(const bands of patches)for(const patch of bands)for(const point of patch)fit(point)
  for(const [a,b] of bone){fit(a);fit(b)}
  if(baseline)for(const [a,b] of baseline){fit(a);fit(b)}
  const scale=Math.max(.01,Math.min(w/(2*reach),(h-68)/(front-back)))
  const zMid=(front+back)/2
  const X=x=>w*.5+x*scale,Y=z=>h*.5-(z-zMid)*scale
  const line=(x,y,u,v)=>{ctx.moveTo(x,y);ctx.lineTo(u,v)}
  function stroke(color,width=1){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  ctx.save()
  ctx.lineJoin='round'
  ctx.font=(w<420?'10px':'11px')+' Space, monospace'
  const step=scale<5?5:1
  const halfX=Math.ceil(w/(2*scale*step)),halfZ=Math.ceil(h/(2*scale*step))
  for(let i=-halfX;i<=halfX;i++){
    const u=Math.round(X(i*step))+.5
    ctx.beginPath();line(u,0,u,h);stroke(i*step%5?'#16181a':'#222529',.8)
  }
  for(let j=-halfZ;j<=halfZ;j++){
    const z=(Math.round(zMid/step)+j)*step,v=Math.round(Y(z))+.5
    ctx.beginPath();line(0,v,w,v);stroke(z%5?'#16181a':'#222529',.8)
  }
  const mid=X(0)
  ctx.setLineDash([3,5])
  ctx.beginPath();line(mid,25,mid,h-23);stroke('#9acfd67a')
  ctx.setLineDash([])
  if(face)for(const s of [-1,1])globeSection(ctx,X,Y,scale,face.frame,c,y,s)
  for(const [k,band] of patches.entries()){
    ctx.beginPath()
    for(const face of band){
      ctx.moveTo(X(face[0].x),Y(face[0].z))
      for(let i=1;i<face.length;i++)ctx.lineTo(X(face[i].x),Y(face[i].z))
      ctx.closePath()
    }
    ctx.fillStyle=k===nz-2?'#cc8d62':'#8c4336'
    ctx.fill()
  }
  function segments(edges,color,width){
    ctx.beginPath()
    for(const [a,b] of edges)line(X(a.x),Y(a.z),X(b.x),Y(b.z))
    stroke(color,width)
  }
  if(!face||scale>=4)segments(fibres,'#542914',face?.6:.9)
  for(const [k,edges] of traces.entries()){
    const color=k===nz-1?'#fbd093':k?'#f58b64':'#d99e83'
    segments(edges,color,face?(k===nz-1?1.6:.8):(k===nz-1?1.9:1.2))
    if(face)continue
    for(const {x,z} of dots[k]){
      ctx.beginPath();ctx.arc(X(x),Y(z),k===nz-1?2.45:1.65,0,Math.PI*2)
      ctx.fillStyle=color;ctx.fill();stroke('#6b3f2a',.8)
    }
  }
  if(face){
    segments(bone,'#0b1713',3.3)
    segments(bone,'#b3efd1',1.8)
  }
  if(baseline){
    // Anchor the dashes to screen X so the phase survives the many short
    // segments from the tetrahedra without joining opposite lash edges.
    ctx.setLineDash([4,4])
    for(const [a,b] of baseline){
      const start=a.x<b.x?a:b,end=start===a?b:a
      ctx.lineDashOffset=X(start.x)
      ctx.beginPath();line(X(start.x),Y(start.z),X(end.x),Y(end.z));stroke('#f3ffffdf',1.25)
    }
    ctx.lineDashOffset=0
    ctx.setLineDash([])
  }
  ctx.textAlign='center'
  if(ridge!==null){
    const v=Y(ridge)
    ctx.beginPath();line(mid,25,mid,v-5);stroke('#efbb82',1)
    ctx.beginPath();ctx.arc(mid,v,3,0,Math.PI*2)
    ctx.fillStyle='#ffdaa8';ctx.fill();stroke('#6b3f2a')
    ctx.fillText('Arête · Z '+ridge.toFixed(2).replace('.',',')+' mm',mid,16)
  }else{
    ctx.fillStyle='#aaaeb0';ctx.fillText('Axe médian',mid,16)
  }
  ctx.fillStyle='#aaaeb0'
  ctx.fillText('X = 0',mid,h-10)
  ctx.textAlign='left'
  ctx.fillText(face?'Tempe G':'G',9,16)
  ctx.fillText('5 mm',9,h-22)
  ctx.beginPath()
  line(9,h-17,9,h-13);line(9,h-13,9+5*scale,h-13);line(9+5*scale,h-13,9+5*scale,h-17)
  stroke('#aaaeb0')
  ctx.textAlign='right'
  ctx.fillText(face?'Tempe D':'D',w-9,16)
  ctx.fillText('Avant ↑',w-9,h-10)
  ctx.restore()
  return {outer:traces[nz-1],inner:traces[0],bone}
}
