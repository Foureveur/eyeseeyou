export const ridgeDefaults={
  ridgeProjection:1.55,ridgeHeight:0,ridgeArch:0,ridgeBreadth:1,ridgeInner:1.3,ridgeTail:1
}
export const ridgeControls=[
  ['ridgeProjection','Relief · mm',-1,4,.05],
  ['ridgeHeight','Hauteur · mm',-3,5,.1],
  ['ridgeArch','Courbure · mm',-3,4,.1],
  ['ridgeBreadth','Étalement',.6,1.7,.01],
  ['ridgeInner','Pointe interne',0,2,.01],
  ['ridgeTail','Queue',0,1.8,.01]
]

const bell=x=>Math.exp(-x*x)
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function ease(a,b,x){
  const u=clamp((x-a)/(b-a),0,1)
  return u*u*(3-2*u)
}

// Coordinates on the undeformed HM08 cage in mm. Warp the registered bone,
// muscle and skin together. The follicles remain attached to the skin.
export function sculptRidge(c){
  const p={...ridgeDefaults,...c}
  const projection=clamp(p.ridgeProjection,-2,5)
  if(!projection||p.subject==='cyclops')return ()=>{}
  const height=clamp(p.ridgeHeight,-5,7)
  const arch=clamp(p.ridgeArch,-5,6)
  const spread=clamp(p.ridgeBreadth,.52,2)
  const inner=clamp(p.ridgeInner,-.35,2.4)
  const tail=clamp(p.ridgeTail,-.35,2.2)
  return function point(x,y,z,out,i){
    const u=Math.abs(x)
    if(u<=1||u>=62||y<=-4||y>=44||z<=-27)return
    const front=ease(-27,4,z)*ease(1,11,u)*ease(62,41,u)*ease(44,30,y)
    // The seven mobile lid rings lie below this arc. Extend the mask
    // further down the nasal wall as it turns towards the inner corner.
    const d=u-31
    const edge=7.1-.021*d*d
    const socket=ease(edge,edge+5.6,y)*ease(-4,3,y)
    if(!socket)return
    const medial=ease(27,11,u)
    const outer=ease(31,49,u)
    const crest=18.2-.014*d*d+height+arch*bell(d/14)
    // Steeper fall into the socket, longer roll into the forehead.
    const dy=y-crest
    const breadth=spread*(5.6+4*ease(-4,6,dy))
    const roll=bell(dy/breadth)*(1+.12*medial-.48*outer)
    const weight=1+(inner-1)*medial+(tail-1)*outer
    // The medial orbital edge changes direction onto the side of the nose.
    // The narrowed root seats a concavity underneath the oblique shelf.
    const rise=Math.max(0,y-.45*height)
    const root=5.1+.043*rise*rise
    const lip=bell((u-root)/4.3)*bell((rise-6)/6.7)
    const hollow=bell((u-13.7)/6.4)*bell((dy+7)/4.2)
    const taper=inner*(.44*lip-.69*hollow)
    // A very tall narrow arch and a large medial gain can coincide.
    // Soften only their combined excursion beyond the working range.
    const raw=projection*(weight*roll+taper)
    const excess=Math.max(0,Math.abs(raw)-4)
    const relief=front*socket*(raw-Math.sign(raw)*excess*excess/(2+excess))
    out[i+2]+=relief
    out[i]+=Math.sign(x)*.29*outer*relief
  }
}
