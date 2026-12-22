// Contributions of the outer layer of the three-dimensional eyelids to
// the folding skin. Displacements are in mm, relative to the rest mesh.
// Store history on each volume. The sculpting preview never borrows the
// live animation's relaxation state.
import {crest,flank,nx,layer,row,ny} from './solid.js'
import {headX} from './brow.js'

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const ramp=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
export function readStrain(top,bottom,g,c,reset,dt){
  const samples=top.strain??=[]
  // Exact relaxation over a substep for a held load. No wall clock.
  const tau=c.skinViscosity*(.012+.052*c.skinViscosity)
  const memory=reset||!tau?0:Math.exp(-dt/tau)
  const p=top.positions,m=top.material,q=bottom.positions,n=bottom.material
  // Transfer the same relaxation to the bridge. Only the two columns
  // straddling the head of the brow feed this attachment. Store motion
  // relative to the moving lid so the bridge cannot copy a blink.
  const before=top.beforeBrow??m
  const bridge=top.bridgeSlip??=new Float64Array(p.length)
  let start=0
  while(start<row-6&&m[start+3]<headX)start+=3
  for(let d=layer+start;d<p.length;d+=row){
    for(const k of [d,d+3]){
      const x=p[k]-m[k],y=p[k+1]-before[k+1]
      bridge[k]=x+memory*(bridge[k]-x)
      bridge[k+1]=y+memory*(bridge[k+1]-y)
    }
  }
  for(let i=flank+1;i<nx-flank-1;i++){
    const {t,arc,bow,U,L,seam}=top.columns[i]
    const pull=g.x*.43*t*arc
    const blink=g.blink
    const line=seam-bow*ramp((blink-.2)/.8)
    const upper=Math.max(0,U+pull),lower=Math.max(0,L-pull-.45*g.y*arc)
    const k=2*layer+i*3+1
    const restUpper=upper*clamp(.88+(g.y>0?.13:.32)*g.y,0,1)
    const restLower=lower*clamp(.92-.12*g.y,0,1)
    const drop=line+restUpper*(1-blink)-p[k]
    const rise=q[k]-line+restLower*(1-blink)
    const slip=k+3*row
    const drag=q[slip]-bottom.guide[slip]
    const lift=clamp((rise+.5*drag)/Math.max(1.05,lower),0,.55)
    const press=clamp(drop/Math.max(1.1,upper),0,.55)
    const blinkLoad=blink*clamp((restUpper+restLower)/3,0,1)

    // Signed change in the distance from the tarsus to the brow,
    // from the brow to the forehead, and across the malar pad.
    const a=k+crest*row,b=k+(ny-1)*row
    const root=p[a]-m[a],edge=p[k]-m[k]
    const tuck=k+4*row
    const compression=clamp(.68*edge+.32*(p[tuck]-m[tuck])-root,-3,2.6)
    const forehead=clamp(root-(p[b]-m[b]),0,2.1)
    const high=k+4*row,low=k+10*row
    const shortening=q[low]-n[low]-(q[high]-n[high])
    const cheek=clamp(shortening+.27*lift,0,1.3)
    // Use the muscle-frame residual at the crease. Absolute row travel
    // would pull the entire brow down on each passive blink.
    const shift=clamp(p[tuck]-top.guide[tuck]+.42*root,-.96,.96)
    const descent=clamp(q[low]-bottom.guide[low],-.32,.32)
    const state=samples[i]??=new Float64Array(8)
    const next=[lift,press,blinkLoad,compression,forehead,cheek,shift,descent]
    for(let d=0;d<next.length;d++)state[d]=next[d]+memory*(state[d]-next[d])
  }
}
