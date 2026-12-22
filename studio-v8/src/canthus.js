// The outer eyelid meets two different surfaces. The margin wraps onto
// the globe, and the lateral wall continues back towards the temple.
const ease=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export const canthusDefaults={orbitalWall:1,canthusWrap:1,canthusTilt:.52}

// Material coordinates on the undeformed face, also used by the atlas.
// Keep the ear fixed. Reduce the posterior pull of both temple controls
// only where the lateral rim has to support the larger globe.
export function rimSupport(x,y,z,gain){
  if(!gain||Math.abs(x)<=35||z<=-24||y<=-35||y>=37)return 0
  // A narrow shelf just below the outside corner reads as a high
  // zygoma. Ease out over the side of the socket before the temple.
  return Math.min(1,gain)*ease(-24,-4,z)*ease(-35,3,y)*ease(37,8,y)*(.36+.64*ease(66,42,Math.abs(x)))
}
export function lateralWall(x,y,z,out,i,gain){
  const u=Math.abs(x)
  if(!gain||u<=4||z<=-43||y<=-40||y>=39)return
  const support=ease(-43,-9,z)*gain
  const orbit=ease(4,17,u)*ease(59,43.1,u)*ease(-34,-6,y)*ease(35,8,y)
  const wall=ease(43.1,60,u)*ease(-26,12,y)*ease(39,8,y)
  out[i]+=Math.sign(x)*support*wall*1.35*ease(-17,-2,z)
  // Keep a broad transition into the infraorbital tissue. The crest
  // used to sit against the outer canthus, well above the cheek pad.
  const cheek=ease(-40,-20,y)*ease(-2,-13,y)*ease(28,38,u)*ease(55,39,u)
  // Along the 45° section there is a small saddle between the canthal
  // ligament and the zygomatic arch. Broaden this change of slope over
  // the lateral wall, keeping the mobile eyelid cage clear (u < 43.1).
  const flank=ease(43.1,50,u)*ease(64,53,u)*ease(-24,0,z)
  const join=support*flank*(.74*Math.exp(-(((y+2)/8)**2))-.43*Math.exp(-(((y-10)/11)**2)))
  out[i]+=Math.sign(x)*.68*join
  out[i+2]+=support*(wall*1.7-orbit*3.4+1.1*cheek)+.72*join
}

// Every point on the eyelid takes the same displacement at a given
// position relative to the globe, including either half of a closed seam.
// The turn fades towards the brow, cheek and outer orbital wall.
export function cornerVertices(material){
  const indices=[]
  for(let i=0;i<material.length;i+=3){
    const u=Math.abs(material[i])
    if(u>21&&u<64&&Math.abs(material[i+1])<22&&material[i+2]>-25)indices.push(i)
  }
  return new Uint32Array(indices)
}
export function wrapCanthus(eyes,posed,c,indices){
  if(c.subject==='cyclops'||(!c.canthusWrap&&!c.canthusTilt))return
  for(const i of indices){
    const {s,center:[cx,cy,cz],radius}=eyes[posed[i]<0?0:1]
    const x=(posed[i]-cx)*s,y=posed[i+1]-cy
    const u=x/radius
    const t=ease(.31,.91,u)*ease(1.34,.86,u)*ease(11,.5,Math.abs(y-.3))*ease(-13,2,posed[i+2]-cz)
    if(!t)continue
    const a=.095*t*c.canthusWrap
    const dy=t*(c.canthusTilt-t*(y-.3)*(.1+.26*ease(-1,2,y))*c.canthusWrap)
    // Approximate contact depth in the tangent frame. The smooth floor
    // continues past the sphere's equator without a hard normal break.
    const v=radius*radius-y*y-x*x-30
    const d=Math.sqrt(30+.5*(v+Math.sqrt(v*v+400)))
    const sin=Math.sin(a),cos=Math.cos(a)
    posed[i]+=s*(x*(cos-1)+d*sin)
    posed[i+1]+=dy
    posed[i+2]+=d*(cos-1)-x*sin-dy*(2*y+dy)/(2*d)
  }
}
