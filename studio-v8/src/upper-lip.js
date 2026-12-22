import {smileMuscles} from './smile-muscles.js'

// Identity offsets in model mm. The three response gains scale the
// additional deformation on top of the existing translation handles.
export const upperLipDefaults={
  upperSeat:0,upperTubercle:.24,upperBorder:.12,
  upperMobility:1,upperEversion:1,upperTransfer:1
}
export const upperLipControls=[
  ['upperSeat','Implantation · mm',-1.6,1.6,.05],
  ['upperTubercle','Tubercule · mm',-.6,1.1,.01],
  ['upperBorder','Liseré · mm',-.14,.42,.01],
  ['upperMobility','Mobilité des flancs',0,1.8,.01],
  ['upperEversion','Rotation à la levée',0,1.8,.01],
  ['upperTransfer','Transmission au philtrum',0,1.8,.01]
]

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function ramp(a,b,x){
  const u=clamp((x-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
const bell=(x,r)=>Math.exp(-x*x/(r*r))
const cache=new WeakMap()

// One material frame for the cutaneous lip, the roll at Cupid's bow
// and the exposed vermilion. The curvature of the upper dental arch is
// unwrapped here, once, so the weights travel with the tissue.
function bind(rest,bank){
  const ids=[],weights=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],u=Math.abs(x),h=rest[i+1]+59.5
    if(u>=23||h<=.6||h>=16.2||bank[i/3]<0)continue
    const arch=rest[i+2]+.024*x*x
    // Fade before the wet return and the two nasal vestibules.
    const mask=ramp(26.5,31,arch)*ramp(.6,2.9,h)*ramp(16.2,10.8,h)*ramp(23,14,u)
    if(!mask)continue
    const ridge=6.9+.62*bell(u-5,3.8)-.52*bell(x,2.7)-.009*u*u
    const edge=h-ridge
    const seat=bell(edge,5.1)
    const border=bell(edge,1.13)
    const tubercle=bell(x,4.35)*bell(h-3.85,2.72)
    const white=ramp(5.1,10.5,h)*ramp(17,7,u)
    const columns=bell(u-3.9,2.05)-.35*bell(x,2.55)
    const lateral=bell(u-10.6,6.1)*ramp(0,7,u)
    const centre=ramp(19,1,u)
    const mobile=ramp(11,5,h)
    ids.push(i)
    weights.push(mask,ramp(-9,9,x),Math.sign(x),seat,border,tubercle,white,columns,
      lateral,centre,mobile,h-7.5,arch-29.4,ramp(0,4,u))
  }
  const link={ids:Uint32Array.from(ids),weights:Float32Array.from(weights)}
  cache.set(rest,link)
  return link
}

export function animateUpperLip(p,rest,c,bank,fibre){
  const {ids,weights:w}=cache.get(rest)??bind(rest,bank)
  const value=(k,a,b)=>clamp(c[k]??upperLipDefaults[k],a,b)
  const seat=value('upperSeat',-2,2),pad=value('upperTubercle',-.85,1.5)
  const edge=value('upperBorder',-.2,.6),move=value('upperMobility',0,2.4)
  const turn=value('upperEversion',0,2.4),transfer=value('upperTransfer',0,2.4)
  // Use each side's own activation even in a staggered smile.
  const {left,right}=smileMuscles(c)
  const l=clamp((c.lipUpperL??0)+.95*left.upper,-2,3.5)
  const r=clamp((c.lipUpperR??0)+.95*right.upper,-2,3.5)
  const rise=clamp(c.lipUpperY??0,-2,4.5)
  const reach=clamp(((c.lipAdvance??0)+(c.lipUpperZ??0))/5,0,1.35)
  const sealed=1-ramp(.01,.22,Math.max(c.mouthOpen??0,c.part??0,c.jawOpen??0))
  const press=clamp(c.lipSeal??0,0,1.3)*sealed
  const pl=fibre?.left.press??left.press,pr=fibre?.right.press??right.press
  // A short white lip has less room left below the nose. Reduce the
  // extra travel progressively when elevation and implantation combine.
  const following=transfer<=1?transfer:1+(transfer-1)/(1+1.6*(transfer-1))
  const room=1-.3*ramp(0,1.8,seat)
  const overlap=Math.max(0,seat)*.72
  for(let n=0,j=0;n<ids.length;n++,j+=14){
    const i=ids[n],mask=w[j],t=w[j+1],sign=w[j+2]
    const profile=w[j+3],border=w[j+4],tubercle=w[j+5]
    const white=w[j+6],columns=w[j+7],flank=w[j+8],centre=w[j+9],dry=w[j+10]
    const sideLift=l+(r-l)*t
    const lift=clamp(centre*rise+(.45*centre+.72*flank)*sideLift,-2.5,4.5)
    const squeeze=press+.48*sealed*clamp(pl+(pr-pl)*t,0,1)
    // Arc about the cross-section just behind the white roll. A lift
    // turns the dry lip outwards. The inner return keeps its old path,
    // leaving the subsequent contact solve in charge of the seam.
    const angle=clamp(.038*turn*lift*dry,-.17,.29)
    const sin=Math.sin(angle),cos=Math.cos(angle)-1
    const dy=w[j+11],dz=w[j+12]
    const pull=move*flank*(sideLift+.25*rise)
    const gather=move*reach*(.32*flank+.09*centre)
    const shorten=.19*lift+.06*sideLift-.1*reach-.17*squeeze
    const crowding=ramp(3.4,5.7,rise+.65*sideLift)
    const tissue=(room-.46*crowding)*following*white
    p[i]+=mask*(sign*(.14*pull*profile-.41*gather*dry*w[j+13])-
      .035*rest[i]*tissue*reach)
    p[i+1]+=mask*((seat-overlap*crowding)*profile-.16*pad*tubercle+cos*dy+sin*dz+
      .21*pull*profile+tissue*shorten-.13*reach*turn*tubercle)
    p[i+2]+=mask*(pad*tubercle+edge*border+cos*dz-sin*dy+
      reach*turn*(.33*tubercle+.15*profile)+
      tissue*(.32*reach+.12*squeeze+.075*lift*(1+.54*columns)))
  }
}
