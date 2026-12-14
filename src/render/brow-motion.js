import {crest, nx, ny, nz, row, layer} from './solid.js'

const ramp=u=>{const t=Math.min(1,Math.max(0,u));return t*t*(3-2*t)}
const bell=u=>Math.exp(-u*u)

// Independent samples in local orbital coordinates, in millimetres.
// Adjacent zones share a tangent. Fade towards the temple and glabella.
export function browShift(x,root,g){
  const medial=ramp((2-x)/12),outer=ramp((x-2)/11)
  const span=(1-root)*(1-ramp((Math.abs(x)-14)/9))
  const knit=g.knit*bell((x+10.5)/7.6)
  return {
    dx:-span*knit,
    dy:span*(medial*g.inner+(1-medial-outer)*g.body+outer*g.tail-.57*knit),
    dz:span*.16*knit
  }
}

// A tangential displacement of soft tissue, NOT a translation of the skull.
// Work from the unmodified guide so the two sides of each finite difference
// see the same surface. Leave the anatomical reference and the deep layer alone.
export function deformBrow(lid,g,floor){
  lid.beforeBrow=lid.guide
  if(!(g.inner||g.body||g.tail||g.knit))return
  const p=lid.guide
  const rest=lid.restGuide??=new Float64Array(p.length)
  lid.beforeBrow=rest
  rest.set(p)
  for(let i=1;i<nx-1;i++){
    const {x,bone,span}=lid.columns[i]
    const {dx,dy,dz}=browShift(x,bone.root,g)
    if(!dx&&!dy&&!dz)continue
    for(let j=1;j<ny-1;j++){
      // Both the lash line and distant forehead are fixed. Keep enough room
      // between the inner corner and the mobile crest in narrow sculpts.
      const band=j<=crest?ramp(j/crest):1-ramp((j-crest)/(ny-1-crest))
      const weight=band*Math.min(1,span/7)
      for(let k=1;k<nz;k++){
        const d=k*layer+j*row+i*3
        const w=weight*(k===nz-1?1:.53)
        const sy=(rest[d+row+2]-rest[d-row+2])/Math.max(.15,rest[d+row+1]-rest[d-row+1])
        const sx=(rest[d+5]-rest[d-1]-sy*(rest[d+4]-rest[d-2]))/(rest[d+3]-rest[d-3])
        p[d]+=dx*w
        p[d+1]+=dy*w
        // Follow most of the local tangent, leaving a small mobile pad.
        const slide=Math.max(-1.35,Math.min(1.35,sx*dx+sy*dy))
        p[d+2]=Math.max(floor(p[d],p[d+1])+.015*k,p[d-layer+2]+.015,
          rest[d+2]+w*(.68*slide+dz))
      }
    }
  }
}
