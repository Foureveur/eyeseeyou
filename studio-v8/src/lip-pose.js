// Transient controls. X/Y/Z are in model millimetres. Positive angles
// turn the end of the visible lip line upwards on either side.
export const lipLimits={
  lipUpperX:[-2,2],lipUpperY:[-2,4],lipUpperZ:[0,3],
  lipLowerX:[-2,2],lipLowerY:[-5,2],lipLowerZ:[0,3],
  lipUpperL:[-1.6,2.5],lipUpperR:[-1.6,2.5],
  lipLowerL:[-3,1.6],lipLowerR:[-3,1.6],
  lipAdvance:[0,5],cornerLTilt:[-25,32],cornerRTilt:[-25,32]
}
export const lipKeys=Object.keys(lipLimits)
export const lipDefaults=Object.fromEntries(lipKeys.map(k=>[k,0]))
export const lipActive=c=>lipKeys.some(k=>c[k])
// On the outer vermilion, not the inner seam hidden by the other lip.
export const lipIds={lipUpper:36629,lipLower:37943,lipUpperL:36568,lipUpperR:53566,lipLowerL:18224,lipLowerR:26678}

function smooth(a,b,x){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
const bell=(x,w)=>Math.exp(-x*x/(w*w))
const cache=new WeakMap()
function bind(ref,bank){
  const ids=[],weights=[]
  for(let i=0;i<ref.length;i+=3){
    const x=ref[i],u=Math.abs(x),h=ref[i+1]+59.46,z=ref[i+2]
    if(u>=38||h<=-25||h>=19||z<=3)continue
    // Each connected bank keeps its own motion as the lips touch. Across
    // the junction the two converge to a single continuous displacement.
    const facing=smooth(3,18,z)
    const upper=bank?.[i/3]?(bank[i/3]+1)/2:smooth(-3,3,h)
    // End the upper transition below both nasal vestibules, even when
    // the whole mouth is advanced. Their material vertices stay fixed.
    const body=facing*smooth(-25,-6,h)*smooth(16,4.7,h)
    const main=body*smooth(19.2,2,u)
    // Blend both thirds across the midline, including their derivatives.
    const flankL=body*smooth(-6,10,-x)*smooth(19.2,9,u)
    const flankR=body*smooth(-6,10,x)*smooth(19.2,9,u)
    const shift=body*smooth(19,0,u)*smooth(19,28,z+.024*u*u)
    // Taper the protrusion around the dental arch. Central pressure
    // brings the corners slightly inwards as the lips come forward.
    const project=body*smooth(26,3,u)
    const taper=body*smooth(0,12,u)*smooth(30,14,u)
    // A local shear at the modiolus changes the tangent while preserving
    // the insertion point. The buried turn also runs along the depth axis.
    const d=u-20.89
    const turn=(d+3.1-.035*(z-15.175))*bell(d+.7,10.6)*bell(h,11)
      *smooth(3,14,z)*smooth(5,14,u)*smooth(38,28,u)*smooth(16,9,Math.abs(h))
    ids.push(i)
    // The buried upper edge must stay behind the lower return during
    // projection. Let the dry lip roll out over the wet margin.
    const roll=upper*smooth(30,26,z+.023*x*x)
    weights.push(x<0?-1:1,upper,main,flankL,shift,project,taper,turn,roll,flankR)
  }
  const link={ids:new Uint32Array(ids),weights:new Float32Array(weights)}
  cache.set(ref,link)
  return link
}

export function sculptLips(p,ref,c,bank){
  if(!lipActive(c))return
  const {ids,weights:w}=cache.get(ref)??bind(ref,bank)
  const {lipUpperX:ux=0,lipLowerX:lx=0,lipUpperY:uy=0,lipLowerY:ly=0,
    lipUpperZ:uz=0,lipLowerZ:lz=0,lipUpperL:ul=0,lipUpperR:ur=0,
    lipLowerL:ll=0,lipLowerR:lr=0,lipAdvance:advance=0}=c
  const tiltL=Math.tan((c.cornerLTilt||0)*Math.PI/180),tiltR=Math.tan((c.cornerRTilt||0)*Math.PI/180)
  for(let n=0,j=0;n<ids.length;n++,j+=10){
    const i=ids[n],s=w[j],upper=w[j+1],lower=1-upper
    const y=upper*uy+lower*ly
    const flank=w[j+3]*(upper*ul+lower*ll)+w[j+9]*(upper*ur+lower*lr)
    const z=upper*uz+lower*lz-.76*w[j+8]*Math.max(0,uz-lz)
    p[i]+=w[j+4]*(upper*ux+lower*lx)-s*.23*w[j+6]*advance
    p[i+1]+=w[j+2]*y+flank+w[j+7]*(s<0?tiltL:tiltR)
    p[i+2]+=w[j+5]*advance+w[j+2]*z+(bank?.[i/3]===1 ? .26 : 0)*Math.max(0,flank)
  }
}
