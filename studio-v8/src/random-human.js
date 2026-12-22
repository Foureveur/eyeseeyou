import {cuts} from './scalp.js'
import {noses} from './nose.js'

// Palette values target the V8 skin and iris shaders. Keep illumination,
// pupil dynamics, eyelid sculpture and the active optical model intact.
const complexions=['#d9aa91','#ce9781','#c78f71','#b77f68','#a97056','#945f4a','#815340','#704739']
const colours=['#211713','#30211a','#453026','#653b27','#845f40','#997652']
const irises=[
  // tint, melanin, saturation
  [-.91,.03,.35],[-.54,.12,.58],[-.22,.04,.89],[.17,.23,.95],
  [.55,.39,.87],[.73,.65,.79],[.86,.97,.72]
]

function identity(c,random){
  const pick=list=>list[Math.floor(random()*list.length)]
  const range=(a,b)=>a+(b-a)*random()
  const vary=amount=>amount*(random()+random()-1)
  // Vary the iris visibly even in a tight eye crop. Select independently
  // from complexion and head shape, without rejection sampling.
  const [tint,melanin,saturation]=pick(irises.filter(([t,m])=>
    Math.abs((c.irisTint??0)-t)+Math.abs((c.melanin??0)-m)>.42))
  const masculine=random(),width=vary(1),tilt=range(-2.2,2.2)
  const nose=pick(Object.values(noses)),blend=range(.4,.83)
  return {
    skinTone:pick(complexions.filter(colour=>colour!==c.skinTone)),
    irisTint:tint+vary(.07),melanin:melanin+vary(.025),saturation:saturation+vary(.07),
    iris:range(.336,.386),limbus:range(.35,.76),limbusWidth:range(.084,.16),
    size:range(.63,.98),opening:range(0,.27),depth:vary(.2),
    eyeTiltL:tilt,eyeTiltR:tilt,
    browHeight:vary(1.6)-.65*masculine,browArc:vary(1.6),browInset:vary(1.4),
    browWidth:range(.8,1.14)+.18*masculine,browDensity:range(.66,1.12),
    lashLength:range(.83,1.13),lashCurl:vary(.1),
    ...cuts.Court,...pick(Object.values(cuts)),hairColour:pick(colours),
    // Couple broad changes through the shared skull deformation. Use
    // partial blends of the nose studies rather than unrelated extremes.
    masculine,spacing:58+2*width+vary(1.8),temple:.25*width+vary(.15),
    jaw:-.25+.39*masculine+.24*width+vary(.18),chin:-.23+.28*masculine+vary(.31),
    arch:-.25+.25*masculine+vary(.16),zygoma:vary(.33),fullness:vary(.35),
    malarHeight:-4.5+vary(1.7),earSize:vary(.3),earFlare:vary(.24),
    noseWidth:nose.noseWidth*blend+vary(.12),noseLength:nose.noseLength*blend,
    noseRotation:nose.noseRotation*blend,bridge:nose.bridge*blend+vary(.09),
    tip:nose.tip*blend,tipWidth:nose.tipWidth*blend,ala:nose.ala*blend,
    humpHeight:nose.humpHeight*blend,noseBack:nose.noseBack*blend
  }
}

export function createHumanGenerator(lab,random=Math.random){
  let original=null,last=null
  // A new portrait or an identity edit in the studio starts a new series.
  // Only watch our fields so switching lenses or animating never cancels undo.
  const canRestore=()=>!!last&&Object.keys(last).every(k=>lab.c[k]===last[k])
  function apply(values,style){
    lab.refresh(values)
    lab.identityPanel?.sync(style)
    // Keep side, magnification and pan, following the new eye centre.
    if(!lab.closeup?.turn)lab.quickViews?.reframe()
  }
  return {
    generate(){
      const patch=identity(lab.c,random)
      // Capture only the affected fields, once for the whole series.
      // Live expression, camera and user lighting edits survive a restore.
      if(!canRestore())original={style:lab.identityPanel?.style,
        values:Object.fromEntries(Object.keys(patch).map(k=>[k,lab.c[k]]))}
      apply(patch,'')
      last=patch
    },
    restore(){
      if(!canRestore())return
      apply(original.values,original.style)
      original=last=null
    },
    get canRestore(){return canRestore()}
  }
}
