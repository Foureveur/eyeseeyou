import {cheekGrid,count} from './cheek-grid.js'
import {mobileLayer} from './adipose.js'

// Quasi-static XPBD. Displacements are relative to the muscle-driven
// carrier. Inverse foundation stiffness acts as the particle mobility.
// Compliance includes a fixed reference step: no dependence on refresh rate.
export const mechanicalControls=[
  ['skinDepth','Épaisseur · mm',1,7,.1],
  ['skinTension','Tension de surface',0,2],
  ['skinBending','Rigidité en flexion',0,2],
  ['tissueBulk','Maintien du volume',0,2],
  ['noseAnchor','Attache du nez',0,2],
  ['mouthAnchor','Attache du coin',0,2]
]
export const mechanicalDefaults={skinDepth:5.2,skinTension:.84,skinBending:1.13,tissueBulk:1,noseAnchor:1,mouthAnchor:1}
const sq=x=>x*x

// Smallest principal stretch from the reference and current first
// fundamental forms. A shear can shorten fibres even at constant area.
export function shortening(e,f,g,E,F,G){
  const det=e*g-f*f
  if(det<1e-8)return 0
  const b=(E*g+G*e-2*F*f)*.5/det
  const c=Math.max(0,(E*G-F*F)/det)
  const min=c/Math.max(1e-10,b+Math.sqrt(Math.max(0,b*b-c)))
  return Math.max(0,1-Math.sqrt(min))
}

export function cheekPatch(reference,tri){
  const grid=cheekGrid(reference,tri)
  const {edges,cells,bend}=grid
  const field=new Float32Array(reference.length/3),slipField=field.slice()
  const fat=mobileLayer(grid)
  const points=()=>new Float64Array(3*count)
  const target=points(),rest=points(),q=points()
  const m=new Float64Array(count),strain=m.slice(),valence=m.slice()
  const lengths=new Float64Array(edges.length/2),stretchLambda=lengths.slice()
  const bendLambda=new Float64Array(bend.length)
  const nCells=cells.length/4
  const metric=new Float64Array(4*nCells),frame=new Float64Array(9*nCells)
  const volumeLambda=new Float64Array(nCells)
  const stats={cells:nCells,peak:0,deflection:0,volumeBefore:0,volumeAfter:0,solves:0}
  let key='',hasLoad=false

  // Bilinear cell tangents at the single quadrature point. Each cell has
  // a lower face sliding with the superficial fat. The upper four
  // particles are shared by neighbouring elements.
  function frames(p,bind){
    strain.fill(0)
    stats.peak=0
    let loss=0
    for(let k=0,t=0;k<cells.length;k+=4,t+=9){
      const a=3*cells[k],b=3*cells[k+1],c=3*cells[k+2],d=3*cells[k+3]
      const x=(p[b]+p[c]-p[a]-p[d])*.5,y=(p[b+1]+p[c+1]-p[a+1]-p[d+1])*.5,z=(p[b+2]+p[c+2]-p[a+2]-p[d+2])*.5
      const u=(p[c]+p[d]-p[a]-p[b])*.5,v=(p[c+1]+p[d+1]-p[a+1]-p[b+1])*.5,w=(p[c+2]+p[d+2]-p[a+2]-p[b+2])*.5
      const E=x*x+y*y+z*z,F=x*u+y*v+z*w,G=u*u+v*v+w*w
      const area=Math.sqrt(Math.max(1e-10,E*G-F*F))
      if(bind){
        metric[k]=E;metric[k+1]=F;metric[k+2]=G;metric[k+3]=area
        for(let l=k;l<k+4;l++)valence[cells[l]]++
      }else{
        const r=shortening(metric[k],metric[k+1],metric[k+2],E,F,G)
        for(let l=k;l<k+4;l++)strain[cells[l]]+=r
        frame[t]=x;frame[t+1]=y;frame[t+2]=z
        frame[t+3]=u;frame[t+4]=v;frame[t+5]=w
        frame[t+6]=(y*w-z*v)/area;frame[t+7]=(z*u-x*w)/area;frame[t+8]=(x*v-y*u)/area
        loss+=Math.abs(area/metric[k+3]-1)
      }
    }
    if(!bind){
      for(let i=0;i<count;i++)if(valence[i]){
        strain[i]/=valence[i]
        if(grid.mobility[i]>.4)stats.peak=Math.max(stats.peak,strain[i])
      }
      stats.volumeBefore=loss/nCells
    }
  }
  function bind(p){
    grid.sample(p,rest)
    valence.fill(0)
    frames(rest,true)
    fat.bind(rest)
    for(let j=0;j<edges.length;j+=2){
      const a=3*edges[j],b=3*edges[j+1]
      lengths[j/2]=Math.sqrt(sq(rest[a]-rest[b])+sq(rest[a+1]-rest[b+1])+sq(rest[a+2]-rest[b+2]))
    }
    key=''
  }

  function membrane(alpha){
    for(let k=0;k<edges.length;k+=2){
      const i=edges[k],j=edges[k+1],a=3*i,b=3*j
      const x=target[a]-target[b]+q[a]-q[b],y=target[a+1]-target[b+1]+q[a+1]-q[b+1],z=target[a+2]-target[b+2]+q[a+2]-q[b+2]
      const l=Math.sqrt(x*x+y*y+z*z)
      if(l<1e-7)continue
      const dl=(lengths[k/2]-l-alpha*stretchLambda[k/2])/(m[i]+m[j]+alpha)
      stretchLambda[k/2]+=dl
      const f=dl/l,fa=m[i]*f,fb=m[j]*f
      q[a]+=fa*x;q[a+1]+=fa*y;q[a+2]+=fa*z
      q[b]-=fb*x;q[b+1]-=fb*y;q[b+2]-=fb*z
    }
  }
  // Discrete curvature of the correction, preserving the underlying
  // expression and the uncompressed shape of the character.
  function flex(alpha){
    for(let k=0;k<bend.length;k+=3){
      const i=bend[k],j=bend[k+1],l=bend[k+2]
      const f=1/(alpha+m[i]+4*m[j]+m[l])
      for(let h=0;h<3;h++){
        const a=i*3+h,b=j*3+h,c=l*3+h
        const dl=(2*q[b]-q[a]-q[c]-alpha*bendLambda[k+h])*f
        bendLambda[k+h]+=dl
        q[a]+=m[i]*dl;q[b]-=2*m[j]*dl;q[c]+=m[l]*dl
      }
    }
  }
  // Volume of a trilinear hexahedron at its centre, divided by rest
  // area so that the residual and the edge errors are both lengths.
  // Gradients of det(A,B,C) are B×C, C×A and A×B respectively.
  const grad=new Float64Array(12), mobileFrame=frame.slice()
  // Septa restrain lateral flow. Split the pressure gradient into
  // tangential and normal components in the current element frame.
  let slide=.24
  // The centroid Jacobian uses the sum of the two faces' tangents
  // and the difference between their mean displacements. Only the upper
  // face changes during projection. Precompute the lower terms once.
  function foundation(H){
    const b=fat.offset
    for(let k=0,t=0;k<cells.length;k+=4,t+=9){
      const i=3*cells[k],j=3*cells[k+1],l=3*cells[k+2],h=3*cells[k+3]
      for(let d=0;d<3;d++){
        mobileFrame[t+d]=frame[t+d]+.25*(b[j+d]+b[l+d]-b[i+d]-b[h+d])
        mobileFrame[t+3+d]=frame[t+3+d]+.25*(b[l+d]+b[h+d]-b[i+d]-b[j+d])
        mobileFrame[t+6+d]=H*frame[t+6+d]-.25*(b[i+d]+b[j+d]+b[l+d]+b[h+d])
      }
    }
  }
  function volume(H,alpha,measure=false){
    let loss=0
    for(let k=0,t=0;k<cells.length;k+=4,t+=9){
      const a=3*cells[k],b=3*cells[k+1],c=3*cells[k+2],d=3*cells[k+3]
      const x=mobileFrame[t]+.25*(q[b]+q[c]-q[a]-q[d])
      const y=mobileFrame[t+1]+.25*(q[b+1]+q[c+1]-q[a+1]-q[d+1])
      const z=mobileFrame[t+2]+.25*(q[b+2]+q[c+2]-q[a+2]-q[d+2])
      const u=mobileFrame[t+3]+.25*(q[c]+q[d]-q[a]-q[b])
      const v=mobileFrame[t+4]+.25*(q[c+1]+q[d+1]-q[a+1]-q[b+1])
      const w=mobileFrame[t+5]+.25*(q[c+2]+q[d+2]-q[a+2]-q[b+2])
      const X=mobileFrame[t+6]+.25*(q[a]+q[b]+q[c]+q[d])
      const Y=mobileFrame[t+7]+.25*(q[a+1]+q[b+1]+q[c+1]+q[d+1])
      const Z=mobileFrame[t+8]+.25*(q[a+2]+q[b+2]+q[c+2]+q[d+2])
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      const inv=1/metric[k+3]
      const error=(nx*X+ny*Y+nz*Z)*inv-H
      if(measure){loss+=Math.abs(error);continue}
      const ax=v*Z-w*Y,ay=w*X-u*Z,az=u*Y-v*X
      const bx=Y*z-Z*y,by=Z*x-X*z,bz=X*y-Y*x
      let denom=alpha
      for(let r=0;r<4;r++){
        const s=(r===1||r===2)?1:-1,h=r>=2?1:-1
        const gx=.25*inv*(s*ax+h*bx+nx)
        const gy=.25*inv*(s*ay+h*by+ny)
        const gz=.25*inv*(s*az+h*bz+nz)
        const normal=(1-slide)*(gx*frame[t+6]+gy*frame[t+7]+gz*frame[t+8])
        const rx=slide*gx+normal*frame[t+6],ry=slide*gy+normal*frame[t+7],rz=slide*gz+normal*frame[t+8]
        grad[3*r]=rx;grad[3*r+1]=ry;grad[3*r+2]=rz
        denom+=m[cells[k+r]]*(gx*rx+gy*ry+gz*rz)
      }
      const dl=(-error-alpha*volumeLambda[k/4])/denom
      volumeLambda[k/4]+=dl
      for(let r=0;r<4;r++){
        const i=cells[k+r],f=m[i]*dl
        q[i*3]+=f*grad[3*r];q[i*3+1]+=f*grad[3*r+1];q[i*3+2]+=f*grad[3*r+2]
      }
    }
    if(measure)stats.volumeAfter=loss/(H*nCells)
  }

  const sampled=points()
  function apply(p,c){
    grid.sample(p,sampled)
    const {skinDepth,skinTension,skinBending,tissueBulk,noseAnchor,mouthAnchor,cheekCompression,smilePad}=c
    // The compressed tissue can spread laterally. The old fixed backing
    // drove the skin back out against the bend below the cheekbone.
    const stretch=Math.min(1,Math.max(0,c.smile??0))**2
    const H=skinDepth*(1-.327*stretch)
    const signature=[fat.move(c),stretch,H,skinTension,skinBending,tissueBulk,noseAnchor,mouthAnchor,cheekCompression,smilePad,c.skinGlide,c.bypassTissue].join('/')
    let same=key===signature,active=false
    for(let k=0;k<sampled.length;k++){
      if(sampled[k]!==target[k])same=false
      if(Math.abs(sampled[k]-rest[k])>1e-6)active=true
    }
    if(!same){
      key=signature
      target.set(sampled)
      hasLoad=active
      if(!active){
        field.fill(0);slipField.fill(0);stats.peak=stats.volumeAfter=stats.volumeBefore=stats.deflection=0
        return
      }
      stats.solves++
      frames(target,false)
      q.fill(0);stretchLambda.fill(0);bendLambda.fill(0);volumeLambda.fill(0)
      slide=.08+.15*c.skinGlide
      const gain=c.bypassTissue?0:cheekCompression*(1-.45*stretch)
      for(let i=0;i<count;i++){
        const anchor=grid.nose[i]*noseAnchor+grid.corner[i]*mouthAnchor
        m[i]=gain*grid.mobility[i]/(1+12*anchor)
      }
      foundation(H)
      if(fat.enabled){
        volume(H,0,true)
        stats.volumeBefore=stats.volumeAfter
        // Shear transmitted to skin falls as its interface slips.
        const coupling=.82/(1+5*c.fatSkinSlip)
        for(let i=0;i<count;i++){
          const f=coupling/(1+6*(grid.nose[i]*noseAnchor+grid.corner[i]*mouthAnchor))
          for(let d=3*i;d<3*i+3;d++)q[d]=fat.offset[d]*f
        }
      }
      if(gain>0)for(let pass=0;pass<6;pass++){
        if(skinTension>0)membrane(.86/skinTension)
        if(tissueBulk>0)volume(H,.125/(tissueBulk*(1-.65*stretch)))
        if(skinBending>0)flex((.2+1.6*smilePad*smilePad*(1-.75*stretch))/skinBending)
      }
      volume(H,0,true)
      let peak=0
      for(let i=0;i<q.length;i+=3)peak=Math.max(peak,q[i]**2+q[i+1]**2+q[i+2]**2)
      stats.deflection=Math.sqrt(peak)
      fat.measure(q)
    }
    if(hasLoad)grid.transfer(p,q,strain,field,fat.slip,slipField)
  }
  return {bind,apply,field,stats,fat,slipField}
}
