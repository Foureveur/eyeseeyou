import {browProfile} from '../src/render/brow.js'
import {contour} from '../src/render/contour.js'

// Trace the actual support in the solver's frame. Null means the section
// crossed the orbital aperture. Never join its opposite edges.
export function skullSection(c,y){
  const edges=[]
  for(const s of [-1,1]){
    const {cx,cy}=contour(c,s)
    const profile=browProfile(c,s)
    const steps=Math.ceil(4*(26+c.distance/2))
    let previous
    for(let i=0;i<=steps;i++){
      const lateral=(26+c.distance/2)*i/steps
      const x=lateral-c.distance/2,z=profile.column(x).bone(y-cy)
      const point=z===null?null:{x:cx+s*x,z}
      if(point&&previous&&Math.abs(point.z-previous.z)<4)edges.push([previous,point])
      previous=point
    }
  }
  return edges
}
