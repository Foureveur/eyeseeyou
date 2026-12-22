import {oval} from './oval-data.js'

// Coordinates in mm on the unposed HM08 cage. Add the same displacement
// to the skull, superficial layers and skin before any expression. This is
// independent of the original "temple" width control.
function ease(lo,hi,value){
  const u=Math.max(0,Math.min(1,(value-lo)/(hi-lo)))
  return u*u*u*(10+u*(6*u-15))
}
const bell=u=>Math.exp(-u*u)

// A single material-space field moves the preauricular plane on every
// layer. The full HM08 pinna fits the constant part of this field:
// |x| >= 63.025, -45.035 <= y <= 5.045, -83.457 <= z <= -51.201.
// Its local relief and the pivot of the flare control translate together.
function earPlane(x,u,y,z,out,i,amount){
  if(u<=43.1||y<=-68||y>=59||z<=-122)return
  // At the condyle the mandibular envelope reaches |x|=48.375 mm.
  // Widen the protected core only behind the lateral orbital rim.
  const behind=ease(-39,-54,z)
  const carrier=ease(43.1+5.45*behind,62.9,u)
  const root=ease(-19,-50,z)
  const lower=ease(-58-10*root,-17-29*root,y)
  const upper=1-ease(10,59,y)
  const weight=amount*lower*upper*ease(-122,-85,z)
  if(!weight)return
  // Carry the temple and insertion inwards. Across the front of the
  // cheek the dominant motion turns posteriorly, so the change in plane
  // starts just past the canthus rather than beside the tragus.
  const turn=ease(43.1,59,u)*(1-root)*bell((y-1)/36)
  out[i]-=Math.sign(x)*weight*carrier*(1.85+1.95*ease(4,-42,z))
  out[i+2]-=weight*(2.15*carrier+2.55*turn)
}

// The lateral orbital margin is convex in the frontal plane. Follow its
// outside envelope on HM08, then distribute the change of slope across
// the malar and temporal surfaces. Use material coordinates so a smile
// or a blink cannot slide through the transition.
function bendSide(x,u,y,z,out,i,gain,offset){
  if(u<=35||y<=-58||y>=54||z<=-50)return
  const center=bell(y/11)
  const spread=1-center
  const rim=43.10-7.5*spread
  const d=u-rim
  if(d<=0)return
  // A positive offset shifts the onset by that many mm. Negative
  // shifts approach the lid smoothly and never pull the rim itself.
  const travel=d-offset*(offset<0?1-Math.exp(-d/16):1)
  if(travel<=0)return
  const turn=1-Math.exp(-travel/(3.35+5.25*spread))
  const envelope=ease(-58,-20,y)*ease(54,12,y)*ease(-50,-4,z)
  // Keep the ramus out of the warp. The surface above the masseter
  // remains free to turn, even though its deep insertion stays fixed.
  const jaw=ease(5,-15,z)*ease(-6,-25,y)*ease(53,42.5,u)
  const bend=gain*envelope*(1-jaw)*turn*turn
  // Tuck in the front edge, then ease the lateral slope back out before
  // reaching the ear. A pure backward push digs a furrow in the temple.
  const returnArc=ease(9,-23,z)
  const tuck=(.32+.52*center)*(1-returnArc)
  const release=(1.34+.42*center)*returnArc
  out[i]-=Math.sign(x)*bend*(tuck-release)
  out[i+2]-=(3.7+2.05*center)*bend
}

// Linear across the middle 80%, with a quadratic shoulder at either end.
// This avoids concentrating the displacement on the ear's narrow root.
function shoulder(t){
  if(t<=0||t>=1)return t<=0?0:1
  if(t<.1)return t*t/.18
  if(t>.9)return 1-(1-t)*(1-t)/.18
  return (t-.05)/.9
}

// The ear root, not the corner of the eye, carries most of the projected
// width. Move the entire pinna by the same amount, free of any scaling.
function taperTemple(x,u,y,z,out,i,amount){
  if(u<=43.1||y<=-86||y>=98||z<=-144)return
  const root=ease(-6,-51,z)
  const inner=43.1+5.45*ease(-39,-54,z)*ease(-90,-65,z)
  const weight=ease(98,22,y)*ease(-86,-46,y)*ease(-144,-84,z)
  out[i]-=Math.sign(x)*2.95*amount*weight*root*shoulder((u-inner)/(62.9-inner))
}

export function crownDrop(y){
  return 3.28*ease(12,45,y)+5.2*ease(50,103,y)
}

// Cubic B-spline on the measured horizontal sections, every 6 mm / 5°.
// Reflection at the centreline gives zero transverse derivative there.
function cubic(a,b,c,d,t){
  const u=1-t
  return (a*u*u*u+d*t*t*t+b*(4-6*t*t+3*t*t*t)+c*(4-6*u*u+3*u*u*u))/6
}
function rowAt(j,i,t){
  const row=oval[Math.min(j,oval.length-1)]
  return cubic(row[Math.abs(i-1)],row[i],row[i+1],row[i+2],t)
}
function sculptOval(x,u,y,z,out,i,amount){
  if(y<=-86)return
  // Above the last well-sampled section the pole leaves the skull.
  // Continue the vault with a gentle transverse taper, also at the back.
  const cap=amount*ease(58,96,y)
  out[i]-=.08*x*cap
  out[i+1]-=amount*crownDrop(y)
  out[i+2]-=cap*4.8*ease(-90,-24,z)
  out[i]-=Math.sign(x)*amount*1.05*ease(-24,-62,y)*ease(-86,-63,y)*ease(-51,-25,z)*ease(27,52,u)
  if(y<=-78||y>=96||z<=-105)return
  const forward=z+58
  const theta=Math.atan2(u,forward)*(36/Math.PI)
  if(theta>=22)return
  const radius=Math.hypot(u,forward)
  if(radius<6)return
  // The measured radial field fades out over the lid rings, ear,
  // nasal axis and lip aperture.
  const orbit=Math.hypot((u-28.5)/15.4,(y+1)/10)
  const ear=ease(-51,-24,z)
  const mask=ease(1,2.25,orbit)*ease(-78,-49,y)*ease(96,56,y)
    *ease(22,16,theta)*(ear+(1-ear)*ease(5.1,29,y))*ease(6,42,radius)
    *Math.max(ease(0,20,y),ease(12+15*ease(-21,-47,y),42,u))
  const k=Math.floor(theta),t=theta-k,v=(y+84)/6,j=Math.floor(v)
  const dr=cubic(rowAt(j-1,k,t),rowAt(j,k,t),rowAt(j+1,k,t),rowAt(j+2,k,t),v-j)
  // Near the aperture the normal must turn over the larger globe.
  // Limit inward travel there and carry the volume into the lower lid.
  const front=ease(-32,15,z)
  const brow=ease(1.7,16,y)*ease(47,20,y)
  const gain=.88-.36*bell((y+1)/22)-.44*brow*front
  const side=ease(27,54,u)
  const guide=1-(1-side)*ease(-47,-18,y)*ease(0,-12,y)
  const shift=.01*amount*mask*dr*gain*guide/radius
  out[i]+=x*shift
  out[i+2]+=forward*shift
  const pad=bell((y+12)/19)*ease(-36,3,z)*ease(20,47,u)
  const rim=bell((y-12)/17)*ease(43.1,55,u)*ease(-46,-16,z)
  out[i]+=Math.sign(x)*amount*1.05*rim
  out[i+2]+=amount*(1.85*pad*ease(.68,1.69,orbit)-4.34*brow*front)
}

export function roundTemples(x,y,z,out,i,amount=1,inset=0,turn=0,offset=0,taper=0,oval=0){
  const u=Math.abs(x)
  if(taper)taperTemple(x,u,y,z,out,i,taper)
  if(oval)sculptOval(x,u,y,z,out,i,oval)
  if(turn)bendSide(x,u,y,z,out,i,turn,offset)
  if(inset)earPlane(x,u,y,z,out,i,inset)
  if(!amount||u<=10||y<=-69||y>=98||z<=-122)return

  // The maximum frontal silhouette lies well behind the brow (z≈−55).
  // Above the pinna carry the taper up to the parietal vault. At ear
  // level end it in front of the attachment, preserving the whole helix.
  const crown=ease(5.1,40,y)
  const front=ease(-51,-15,z)
  const depth=front+(1-front)*crown*ease(-122,-72,z)
  const gain=amount*depth*ease(-69,-41,y)*(1-ease(69,98,y))
  if(!gain)return

  // The seven eyelid loops reach |x|=43.025 and −10.195≤y≤8.28.
  // The protected area tapers towards the outer canthus. The forehead
  // and cheek then roll around the opening without moving the eyelids.
  const flank=ease(31,47,u)
  const upper=ease(8.7,42,y+7*flank)
  const lower=1-ease(-35,-10.5,y-6*flank)
  const side=ease(43.1,65,u)
  const width=side+(1-side)*(upper+lower)*ease(24,62,u)
  const waist=4.1*bell((y-14)/38)+1.5*bell((y+28)/22)
  // Along the side, the temporal hollow passes over a long, shallow
  // zygomatic arch. Give the profile a varying radius between orbit and ear.
  const behind=side*bell((z+20)/33)
  const hollow=1.16*bell((y-12)/25)
  const arch=1.36*bell((y+23)/20)
  out[i]-=Math.sign(x)*gain*(width*waist+behind*(hollow-arch))

  // Roll the oblique forehead planes back progressively, with a much
  // smaller contribution on the lateral cheek, away from the mouth.
  const brow=upper*ease(6,66,u)*4.65*bell((y-43)/47)
  const lateral=side*(1-upper)*2.35*bell((y-7)/40)
  out[i+2]-=gain*((brow+lateral)*ease(-50,-6,z)+.4*behind*(hollow-arch))
}
