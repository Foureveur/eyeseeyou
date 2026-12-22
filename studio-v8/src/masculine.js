import {surface,grid} from './masculine-data.js'

// HM08 adult blend in the eye-centred coordinates of this cage. Apply
// additively after the shared structural warp and before expression.
export function applyMasculine(source,rest,amount=0){
  if(!amount)return
  if(source.length!==surface.length||rest.length!==surface.length)
    throw new Error('Le profil masculin nécessite la cage HM08 de la V6')
  const k=.01*Math.min(1,Math.max(0,amount))
  for(let i=0;i<rest.length;i++)rest[i]+=k*surface[i]
}

// Sample the same change of scale and contour in deep tissue. All parts
// share one field and use their immutable source coordinates, so repeated
// edits to an identity never accumulate. The eyes keep their own rig.
const frames=new WeakMap()
function sample(source){
  const delta=new Float32Array(source.length)
  const ix=21*19*3,iy=19*3
  for(let i=0;i<delta.length;i+=3){
    const x=Math.min(Math.abs(source[i])/12,8)
    const y=Math.min(20,Math.max(0,(source[i+1]+132)/12))
    const z=Math.min(18,Math.max(0,(source[i+2]+168)/12))
    const a=Math.min(x|0,7), b=Math.min(y|0,19), c=Math.min(z|0,17)
    const s=x-a,t=y-b,u=z-c
    const base=a*ix+b*iy+c*3
    for(let k=0;k<3;k++){
      const n=base+k, m=n+ix
      const l=(grid[n]*(1-u)+grid[n+3]*u)*(1-t)+(grid[n+iy]*(1-u)+grid[n+iy+3]*u)*t
      const r=(grid[m]*(1-u)+grid[m+3]*u)*(1-t)+(grid[m+iy]*(1-u)+grid[m+iy+3]*u)*t
      delta[i+k]=.01*(l*(1-s)+r*s)
    }
    delta[i]*=Math.sign(source[i])
  }
  frames.set(source,delta)
  return delta
}
export function applyMasculineFrame(source,rest,amount=0){
  if(!amount)return
  const delta=frames.get(source)??sample(source)
  const k=Math.min(1,Math.max(0,amount))
  for(let i=0;i<rest.length;i++)rest[i]+=k*delta[i]
}
