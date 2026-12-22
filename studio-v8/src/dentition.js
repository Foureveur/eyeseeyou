// Register the biting edge once in rest coordinates before jaw articulation.
// Use the same smooth displacement field on both arches so adjacent crowns
// remain in contact. The roots, molars and jaw hinge stay anchored.
function ramp(a,b,x){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}

export const crownScale=c=>Math.max(.82,Math.min(1.12,c.toothSize??.94))

export function fitTeeth(groups,c){
  const incisor=groups.find(g=>g.mesh.name==='Upper medial incisor.l')?.rest
  if(!incisor)return
  let width=0,edge=Infinity
  for(let i=0;i<incisor.length;i+=3){
    width=Math.max(width,incisor[i])
    edge=Math.min(edge,incisor[i+1])
  }
  if(width<1)return
  const length=c.toothLength??0,variation=c.toothVariation??.5
  const morph=c.masculine??0
  const delta=crownScale(c)-1
  for(const {layer,mesh,rest:p} of groups){
    if(layer!=='teeth')continue
    const lower=mesh.name.startsWith('Lower ')
    const central=mesh.name.includes('medial incisor')
    const variant=ramp(0,1.4,variation)*2.46
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      const u=Math.abs(x)/width
      if(u>=2.95||z<=-1||Math.abs(y-edge)>=15)continue
      const crown=ramp(15,3,Math.abs(y-edge))
      const weight=crown*ramp(-1,15,z)*(1-ramp(1.7,2.95,u))
      const lateral=ramp(.57,1.31,u)
      // Heights are artistic offsets in this registered atlas, in mm.
      const rise=2.04+.38*morph+(2.26+.08*morph)*lateral
      const side=Math.sign(x)
      const contour=side*(.21-.48*lateral)+.22*Math.sin(6.28*u+.32)+.09*Math.cos(11*u+.45*side)
      // The unadjusted lower incisors cut into the uppers even at rest.
      // Ease their edges away from the contact plane, fading at the canines.
      const relief=lower ? 1.48*crown*ramp(5,14,z)*(1-ramp(1.7,2.95,u)) : 0
      p[i+1]+=weight*(rise-.9*length+variation*ramp(0,.44,u)*contour)-relief
      // Round the abrupt V between adjacent scanned crowns. This monotone
      // remap acts on both arches in the same frame and fades at the roots.
      const line=edge+1.68+.37*morph-.9*length+1.07*lateral
      const h=p[i+1]-line
      const soften=ramp(10,2,Math.abs(h))*ramp(5,14,z)*(1-ramp(1.7,2.4,u))
      p[i+1]-=soften*(.51*h+.18)
      // Let the two central edges meet without a dark channel all the
      // way up. The neighbouring crowns retain their contact points.
      if(central&&!lower){
        const edgeWeight=variant*ramp(6.7,1.,h)*ramp(12,19,z)
        const v=2*u-1
        p[i]-=side*(edgeWeight*.088+.13*ramp(2,7,h)*weight)*ramp(.72,.08,u)
        p[i+1]+=edgeWeight*(.14+.09*side+.26*Math.abs(v)**3+.062*side*v)
        p[i+2]+=edgeWeight*(.12*side*v+.20*(1-v*v)+.031*Math.sin(x*2.08))
      }
    }
    // A common map of the anterior arch keeps shared contact points
    // together. The side teeth turn forward as the incisors narrow.
    // Preserve the molars and progressively release towards the roots.
    if(!delta||mesh.name.includes('molar tooth'))continue
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2],h=(p[i+1]-edge-2.1-.38*morph)*(lower?-1:1)
      if(z<0||h>15)continue
      const u=Math.abs(x)/width
      const k=delta*ramp(0,13,z)*ramp(15,8,h)
      const along=ramp(.72,2.7,u)
      p[i]+=x*k*(1-.83*along)
      p[i+2]-=k*width*1.35*along
      p[i+1]+=k*(lower?-1:1)*(h-(lower?5.8:7.8))
    }
  }
}
