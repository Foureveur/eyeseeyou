// The pivot lines follow the dental arch in the registration pose. Roll
// the two banks on opposite arcs around their own horizontal tangent.
// Coordinates and distances here are in model mm, angles in radians.
function ramp(a,b,x){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
const bindings=new WeakMap()
function bind(rest,bank){
  const ids=[],weights=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],u=Math.abs(x),h=rest[i+1]+59.5,z=rest[i+2]
    if(u>=48||h<=-33||h>=28||z<=-9)continue
    // HM08's inner edges overlap in projection. Use topology on the skin
    // and a continuous blend through the thickness on the muscle atlas.
    const upper=bank?.[i/3]?(bank[i/3]+1)/2:ramp(-4,4,h)
    const arch=z+.024*u*u
    const front=ramp(-9,6,z)*ramp(11,21,arch)
    const center=front*ramp(18,6,u)
    // Attenuate motion at the mucosal return while the dry lip turns.
    const mobile=center*ramp(13,5,Math.abs(h))
    const squeeze=center*ramp(12,4,Math.abs(h))
    const cheek=front*ramp(12,26,u)*ramp(48,33,u)*ramp(-24,-8,h)*ramp(25,6,h)
    const chin=front*ramp(25,6,u)*ramp(-33,-21,h)*ramp(-6,-16,h)
    const wing=front*ramp(7,14,u)*ramp(28,18,u)*ramp(6,17,h)*ramp(28,17,h)
    if(!(squeeze||mobile||cheek||chin||wing))continue
    ids.push(i)
    // Keep the pivot of the thicker lower lip slightly behind the upper.
    const high=mobile*upper*ramp(25.3,33.2,arch)
    const low=mobile*(1-upper)*ramp(26.65,30.35,arch)*(.54+.46*ramp(0,-4.35,h))
    weights.push(high*(h-8.6),high*(arch-25.6),low*(h+8.2),low*(arch-25.2),
      squeeze*(1.15-2.15*upper),squeeze*x*.026,cheek*Math.sign(x),chin,wing*Math.sign(x))
  }
  const link={ids:Uint32Array.from(ids),weights:Float32Array.from(weights)}
  bindings.set(rest,link)
  return link
}

export function turnLips(p,rest,c,bank){
  const up=c.rollUpper||0,low=c.rollLower||0,seal=c.lipSeal||0
  if(!(up||low||seal))return
  const {ids,weights:w}=bindings.get(rest)??bind(rest,bank)
  const a=.246*up,b=-.268*low
  const ua=Math.sin(a),ub=Math.cos(a)-1,la=Math.sin(b),lb=Math.cos(b)-1
  const transfer=c.lipTransfer??.72
  const pad=transfer*(.39*seal+.15*up+.15*low)
  const mental=transfer*(.61*seal+.36*low)
  const nose=transfer*(.18*seal+.14*up)
  for(let n=0,j=0;n<ids.length;n++,j+=9){
    const i=ids[n],cheek=w[j+6]*pad,chin=w[j+7]*mental,wing=w[j+8]*nose
    p[i]+=-w[j+5]*seal-cheek+.48*wing
    p[i+1]+=w[j]*ub-w[j+1]*ua+w[j+2]*lb-w[j+3]*la+w[j+4]*seal
      +chin+.36*Math.abs(w[j+6])*pad-Math.abs(w[j+8])*nose
    p[i+2]+=w[j]*ua+w[j+1]*ub+w[j+2]*la+w[j+3]*lb+.55*chin+.33*Math.abs(w[j+6])*pad
  }
}
