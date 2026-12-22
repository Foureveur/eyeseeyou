// Mouth-corner constraints, in the front-view frame (mm). The depth
// tangent follows the lips as they wrap around the dental arch.
export const cornerControls=[
  ['cornerLX','Gauche · X',-5,3.5,.1],['cornerLY','Gauche · Y',-4,6,.1],
  ['cornerRX','Droite · X',-3.5,5,.1],['cornerRY','Droite · Y',-4,6,.1]
]
export const cornerDefaults=Object.fromEntries(cornerControls.map(([k])=>[k,0]))
export const depthSlope={lateral:.46,vertical:.14}
// As the corners gather towards the canines the lips turn forward.
// Return a continuous offset above the tangent, in mm.
export const gather=(side,dx,dy)=>.86*Math.max(0,-side*dx)*smooth(-1,5,dy)
export function tractionActive(c){
  return !!(c.cornerLX||c.cornerLY||c.cornerRX||c.cornerRY||c.cornerFollow)
}
function smooth(a,b,x){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
const bell=(x,w)=>Math.exp(-x*x/(w*w))
const bindings=new WeakMap()

// Material coordinates on the common neutral HM08 registration, before
// jaw rotation or translation of the mouth. Each column has a horizontal
// lip basis, a vertical lip basis and a diagonal recruitment of the cheek.
// The upper and lower banks share a motion at their contact seam.
function bind(ref){
  const vertices=[],weights=[]
  for(let i=0;i<ref.length;i+=3){
    const x=ref[i],u=Math.abs(x),h=ref[i+1]+59.46,z=ref[i+2]
    if(u>=65||h<=-35||h>=49||z<=-55)continue
    const front=smooth(-55,-20,z)*smooth(-27,12,z+.72*Math.max(0,u-21))
    const lower=smooth(-35,-3,h)
    const outer=bell(Math.max(0,u-21),22)*smooth(65,43,u)
    const local=front*lower*outer*bell(Math.max(0,h),19)*smooth(35,12,h)
    const medial=smooth(0,20.72,u)
    const sling=smooth(.35,24,h)*smooth(49,26,h)*smooth(11,26,u)*smooth(65,40,u)
      *bell(u-22-.47*h,19)*front
    if(!local&&!sling)continue
    vertices.push(i)
    weights.push(smooth(2,20,u))
    for(const s of [-1,1]){
      const across=smooth(-11,20.72,s*x)
      const same=x*s>0?1:0
      const lift=.12*(1-medial)+same*medial
      // More of a horizontal pull reaches the centre of the lower lip.
      const slide=across+.13*smooth(-10,1,s*x)*(1-smooth(0,19,s*x))
      weights.push(local*slide,local*lift,same*sling)
    }
  }
  const link={ids:Uint32Array.from(vertices),w:Float32Array.from(weights)}
  bindings.set(ref,link)
  return link
}

export function tractionSide(c,s){
  const k=s===-1?'cornerL':'cornerR'
  const dx=c[k+'X']||0,dy=c[k+'Y']||0
  // Only the distant tissue is allowed to lag. A held handle and a saved
  // static pose have exactly the same equilibrium, independent of RAF.
  const drag=c.cornerFollow??c
  const side=s<0?'Left':'Right'
  const gain=c['cheekPull'+side]??1
  const pull=(drag[k+'X']||0)*s*gain
  const lift=(drag[k+'Y']||0)*gain
  return {dx,dy,pull,lift,advance:gather(s,dx,dy)}
}

export function pullCorners(p,reference,c){
  if(!tractionActive(c))return
  const {ids,w}=bindings.get(reference)??bind(reference)
  const sides=[tractionSide(c,-1),tractionSide(c,1)]
  for(let n=0,j=0;n<ids.length;n++){
    // Only the sides of the lip recede around the arch. The middle
    // must keep its clearance over the central incisors.
    const i=ids[n],wrap=w[j++]
    for(let d=0;d<2;d++,j+=3){
      const a=w[j],b=w[j+1],f=w[j+2]
      if(!(a||b||f))continue
      const {dx,dy,pull,lift,advance}=sides[d],s=2*d-1
      p[i]+=a*dx+s*f*(.25*pull+.065*lift)
      p[i+1]+=b*dy+f*(.36*lift+.10*pull)
      p[i+2]-=wrap*(a*(s*dx*depthSlope.lateral-advance)+b*dy*depthSlope.vertical)
        -f*(.22*lift-.055*pull)
    }
  }
}
