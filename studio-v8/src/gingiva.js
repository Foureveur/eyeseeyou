import {crownScale} from './dentition.js'
import {placeMouth} from './mouth-position.js'
import {jawPose,moveJaw} from './jaw.js'

// Bilateral bands fitted to sections of the 28 individual atlas teeth.
// The atlas contains no segmented gum line. The selected crown lengths,
// papillae and root-side padding are sculptural dimensions in millimetres.
const order=['medial incisor','lateral incisor','canine','first premolar',
  'second premolar','first molar tooth','second molar tooth']
const lengths=[[8.1,7.2,7.9,6.6,6.4,5.9,5.5],[6.6,6.5,7.4,6.5,6.1,5.6,5.4]]
const density=24,rows=36,ends=4,columns=13*density+1+2*ends
// Horizontal UV runs from cap to cap, including the two end extensions.
export const gumPitch={scale:(columns-1)/density,start:ends/density}
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const limit=x=>clamp(x??0,-1,1)

// Quadratic distance penalty (in mm) gives a continuous cross section
// as the neck moves through a sparsely tessellated part of the tooth.
const penalty=dy=>.37*dy*dy
function neck(p,sign,length){
  let edge=Infinity
  for(let i=1;i<p.length;i+=3)edge=Math.min(edge,sign*p[i])
  const h=edge+length
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(let i=0;i<p.length;i+=3){
    const cost=penalty(sign*p[i+1]-h)
    x0=Math.min(x0,p[i]+cost);x1=Math.max(x1,p[i]-cost)
    z0=Math.min(z0,p[i+2]+cost);z1=Math.max(z1,p[i+2]-cost)
  }
  if(!Number.isFinite(x0))throw Error('Collet introuvable dans l’arcade')
  return {x:(x0+x1)/2,z:(z0+z1)/2,h,p}
}

function rail(teeth,lower,c){
  const sign=lower?-1:1
  const necks=teeth.map((g,i)=>{
    const rank=i<7?6-i:i-7
    const scale=1+(crownScale(c)-1)*[1,1,.86,.46,.12,0,0][rank]
    return neck(g.rest,sign,lengths[+lower][rank]*(1+.045*(c.masculine??0))*scale)
  })
  return necks.map(({x,z,h,p},i)=>{
    const a=necks[Math.max(0,i-1)],b=necks[Math.min(13,i+1)]
    const dist=Math.hypot(b.x-a.x,b.z-a.z)
    const nx=(a.z-b.z)/dist,nz=(b.x-a.x)/dist
    // Find the actual buccal and lingual surfaces, not just the width
    // of an axis-aligned tooth. The arch turns sharply at the canines.
    let outer=0,inner=0
    for(let k=0;k<p.length;k+=3){
      const cost=penalty(sign*p[k+1]-h)
      const d=(p[k]-x)*nx+(p[k+2]-z)*nz
      outer=Math.max(outer,d-cost)
      inner=Math.min(inner,d+cost)
    }
    const ctr=.5*(outer+inner)
    return [x+ctr*nx,z+ctr*nz,h,(outer-inner)*.5,nx,nz]
  })
}

// Uniform cubic B-spline, shared by the horizontal and vertical profile.
// Linear end extension prevents the posterior controls flattening out.
function blend(a,b,c,d,u){
  const v=1-u
  return (v*v*v*a+(4-6*u*u+3*u*u*u)*b+(4-6*v*v+3*v*v*v)*c+u*u*u*d)/6
}
function sample(guide,u,k){
  const i=Math.min(12,Math.floor(u)),a=guide[i][k],b=guide[i+1][k]
  return blend(i?guide[i-1][k]:2*a-b,a,b,i<12?guide[i+2][k]:2*b-a,u-i)
}

// Rounded free margin, outer wall, alveolar base, lingual wall.
// Each pair denotes radial position and height along the tooth axis.
const profile=[[.62,.08],[.94,-.25],[1.015,.30],[1.064,2.1],[1.09,5.9],
  [.96,7.9],[.16,8.35],[-.83,7.5],[-1.07,5.4],[-1.08,1.3],[-.92,-.12],[-.17,.42]]
const ring=Array.from({length:rows},(_,j)=>{
  const t=j*profile.length/rows,k=Math.floor(t),n=profile.length
  return [0,1].map(dim=>blend(profile[(k+n-1)%n][dim],profile[k][dim],
    profile[(k+1)%n][dim],profile[(k+2)%n][dim],t-k))
})

// Follow the local tooth surface at the intended height of the lip.
// A soft tangential footprint bridges the interproximal space rather
// than drawing a cylindrical ridge through all crowns. Only on refit.
function surface(teeth,u,x,z,nx,nz,h,sign){
  let peak=-Infinity
  for(let k=Math.max(0,Math.floor(u)-1);k<=Math.min(13,Math.ceil(u)+1);k++){
    const p=teeth[k].rest
    for(let i=0;i<p.length;i+=3){
      const dx=p[i]-x,dz=p[i+2]-z,across=dx*nz-dz*nx
      const d=dx*nx+dz*nz
      peak=Math.max(peak,d-.143*across*across-.20*(sign*p[i+1]-h)**2)
    }
  }
  return peak
}

function fit(p,uv,teeth,lower,c){
  const guide=rail(teeth,lower,c),sign=lower?-1:1
  const lift=limit(c.gumHeight),bulk=limit(c.gumFullness)
  const definition=clamp(c.gumScallop??1,0,1.8)
  for(let s=0;s<columns;s++){
    const u=clamp((s-ends)/density,0,13)
    const side=s<ends?-1:s>=columns-ends?1:0
    const theta=Math.abs(s-ends-u*density)*Math.PI/(2*ends+2)
    const size=Math.cos(theta),depth=side*5.2*Math.sin(theta)
    const cx=sample(guide,u,0),cz=sample(guide,u,1),h=sample(guide,u,2)
    const ax=sample(guide,u,4),az=sample(guide,u,5)
    const len=Math.hypot(ax,az),nx=ax/len,nz=az/len
    // Adjacent gingival zeniths differ slightly in height and lateral
    // offset. Sharper only at the interdental peak, not across the base.
    const spacing=Math.abs(u-6.5)
    const phase=u+.019*Math.sin(u*1.98)+.012*Math.tanh(u-6.5)
    const arch=Math.sin(Math.PI*phase)**2
    const rib=Math.cos((u-6.5)*Math.PI*2+.24)
    const width=sample(guide,u,3)+.97+.54*bulk-.10*arch
    const front=Math.exp(-.068*spacing*spacing)
    const tip=(lower ? .86 : 1.12)+.23*front+.09*Math.sin(u*2.7)
    const papilla=definition*tip*(.7*arch+.30*arch**3)+1.55*lift-(lower ? -.29 : 2.19)
    const contour=surface(teeth,u,cx,cz,nx,nz,h-papilla,sign)
    // Between adjacent incisors the papilla spreads under the return
    // of the free edge. A central tongue fills the space behind the
    // contact, leaving the outer margin thin and the root wall smooth.
    const central=Math.exp(-((spacing/.42)**2))
    const fold=Math.sin(Math.PI*u)**6
    const supportHeight=Math.min(1,definition)*fold*(.53+.29*front+(lower?1.35:1.55)*central)
    const pillow=lower ? .97*Math.exp(-((spacing-2.7)**2)/3.6)+.85*Math.exp(-((spacing-2.22)**2)/.85) : .06
    // The mandibular root wall retreats behind the incisors. Round it
    // out again at each canine, 2.5 tooth pitches from the midline.
    const anterior=Math.exp(-.097*spacing*spacing)
    const canine=(spacing-2.5)/1.4
    const support=lower?1.66*Math.exp(-canine*canine):0
    const collar=pillow-.08*arch+.013*rib
    const cuffRadius=clamp(contour,width-1.96,width+1.88)+.74+collar+.24*bulk
    for(let j=0;j<rows;j++){
      const n=s*rows+j,[radial,height]=ring[j]
      const q=clamp(height/8,0,1)
      const bridge=clamp((.968-radial)/.55,0,1)*clamp((radial+.83)/.64,0,1)
      const reach=height-(papilla+bridge*supportHeight)*(1-q)*(1-q)
      const lean=anterior*(lower?2.75:1.18)*q
      const ridge=(support-.54*rib*q)*Math.max(0,radial)*(1-.54*q)
      const bank=radial*width+ridge
      const rim=radial*cuffRadius
      const cuff=Math.max(0,radial)*Math.exp(-((q/.48)**2))
      const r=size*(bank+clamp(cuff,0,1)*(rim-bank)-lean)
      p[n*3]=cx+nx*r+nz*depth
      p[n*3+1]=sign*(h+3.9+size*(reach-3.9))
      p[n*3+2]=cz+nz*r-nx*depth
      uv[n*2]=s/(columns-1)
      uv[n*2+1]=q
    }
    if(!s||s===columns-1){
      const pole=rows*columns+(s?1:0)
      p[3*pole]=cx+side*5.2*nz
      p[3*pole+1]=sign*(h+3.9)
      p[3*pole+2]=cz-side*5.2*nx
      uv[2*pole]=s?1:0
      uv[2*pole+1]=.5
    }
  }
  // Soften the tiny terraces caused by the sparsely sampled atlas.
  // Leave the two welded caps untouched. The vertical profile stays
  // intact so this pass does not smear the papillae into the base.
  for(let pass=0;pass<4;pass++){
    for(let j=0;j<rows*3;j++){
      if(j%3===1)continue
      const step=rows*3
      let previous=p[ends*step+j]
      for(let s=ends+1;s<columns-ends-1;s++){
        const i=s*step+j,current=p[i]
        p[i]=.5*current+.25*(previous+p[i+step])
        previous=current
      }
    }
  }
}

function band(T,groups,material,lower){
  const prefix=lower?'Lower ':'Upper '
  const teeth=Array.from({length:14},(_,i)=>{
    const name=prefix+order[i<7?6-i:i-7]+(i<7?'.r':'.l')
    const g=groups.find(g=>g.mesh.name===name)
    if(!g)throw Error('Dent manquante dans l’atlas · '+name)
    return g
  })
  const geometry=new T.BufferGeometry(),indices=[]
  const face=(a,b,c)=>lower?indices.push(a,c,b):indices.push(a,b,c)
  const count=rows*columns
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
    const a=i*rows+j,b=i*rows+(j+1)%rows
    if(i<columns-1){
      face(a,a+rows,b)
      face(b,a+rows,b+rows)
    }
    if(i===0)face(count,a,b)
    if(i===columns-1)face(count+1,b,a)
  }
  geometry.setIndex(indices)
  const rest=new Float32Array((count+2)*3)
  const attr=new T.BufferAttribute(rest.slice(),3)
  const uv=new T.BufferAttribute(new Float32Array((count+2)*2),2)
  if(lower)attr.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',attr)
  geometry.setAttribute('uv',uv)
  const mesh=new T.Mesh(geometry,material)
  mesh.name=lower?'Gencive inférieure':'Gencive supérieure'
  let lastAngle,lastSlide
  function pose(c,refit,jaw){
    if(refit){
      fit(rest,uv.array,teeth,lower,c)
      uv.needsUpdate=true
    }else if(!lower||jaw.angle===lastAngle&&jaw.dz===lastSlide)return
    attr.array.set(rest)
    if(lower&&jaw.angle)for(let i=0;i<rest.length;i+=3)moveJaw(attr.array,i,1,jaw)
    lastAngle=jaw.angle;lastSlide=jaw.dz
    placeMouth(attr.array,c)
    attr.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  return {mesh,pose}
}

export function createGingiva(THREE,groups,material){
  const upper=band(THREE,groups,material,false),lower=band(THREE,groups,material,true)
  let height,fullness,scallop
  function update(c,changed){
    const refit=changed||scallop!==(c.gumScallop??1)||height===undefined||height!==(c.gumHeight??0)||fullness!==(c.gumFullness??0)
    scallop=c.gumScallop??1
    height=c.gumHeight??0;fullness=c.gumFullness??0
    const j=jawPose(c)
    upper.pose(c,refit,j)
    lower.pose(c,refit,j)
  }
  return {upper:upper.mesh,lower:lower.mesh,update}
}
