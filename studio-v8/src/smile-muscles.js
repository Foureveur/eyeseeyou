// Signs follow the frontal preview (negative x is screen left). Keep each
// muscle's activation separate until interpolation on the reference head.
export const muscleRows=[
  ['smile','Intensité',0,1.4,1,'Gain du sourire pour ce côté, de 0 à 140 %'],
  ['zygo','Élévation',0,1.6,1,'Grand zygomatique et élévateur de la commissure'],
  ['cornerRise','Pointe du sourire',0,2,1,'Redresse les derniers millimètres de la fente quand le sourire s’élargit'],
  ['risorius','Étirement',0,1.6,1,'Risorius · traction horizontale du coin'],
  ['levator','Lèvre haute',0,1.6,1,'Petit zygomatique et élévateur de la lèvre supérieure'],
  ['lipPress','Serrage',0,1.6,1,'Orbiculaire de la bouche · rapproche et projette les lèvres'],
  ['depressor','Abaisseur',0,1.6,1,'Abaisseur de la lèvre inférieure · dégage les côtés à l’ouverture'],
  ['mentalis','Mentonnier',0,1.6,1,'Mentonnier · soutient le centre de la lèvre et mobilise le menton'],
  ['cheekPull','Joue et œil',0,1.6,1,'Coussinet de la joue et orbiculaire de l’œil'],
  ['restHeight','Coin au repos',-1,1,0,'Décalage vertical permanent de la commissure']
]
export const muscleControls=muscleRows.flatMap(([key,title,min,max])=>
  ['Left','Right'].map((side,i)=>[key+side,title+(i?' droite':' gauche'),min,max]))
export const muscleDefaults={smileDelay:0,smileRelease:0}
for(const [key,,,,value] of muscleRows)for(const side of ['Left','Right'])muscleDefaults[key+side]=value
export const muscleLooks={
  symmetric:{...muscleDefaults},
  subtle:{...muscleDefaults,smileRight:.94,smileDelay:65,smileRelease:32,zygoLeft:1.04,
    risoriusRight:1.06,levatorRight:.93,lipPressLeft:.91,cheekPullRight:.9,restHeightRight:-.08},
  crooked:{...muscleDefaults,smileLeft:1.12,smileRight:.28,smileDelay:190,smileRelease:-85,
    zygoLeft:1.24,risoriusLeft:.86,levatorLeft:1.15,lipPressRight:1.3,cheekPullRight:.75}
}
export function swapSmile(c){
  for(const [k] of muscleRows){
    const l=k+'Left',r=k+'Right'
    const saved=c[l]
    c[l]=c[r]
    c[r]=saved
  }
  for(const k of ['smileDelay','smileRelease','smileBias'])c[k]=-c[k]||0
}

// Smooth bridge between the two insertions, no discontinuity at the midline.
// Outside the central 24 mm a change on the opposite side has zero weight.
export function rightWeight(x){
  const u=Math.min(1,Math.max(0,.5+x/24))
  return u*u*(3-2*u)
}
export const blend=(a,b,t)=>a+(b-a)*t
const clamp=x=>Math.min(1,Math.max(0,x))
function side(c,suffix,track){
  const gain=c['smile'+suffix]??1
  const get=key=>c[key+suffix]??1
  const limit=level=>level<=1?level:1+(level-1)/(1+3.75*(level-1))
  const pull=limit((track.smile??0)*gain)
  const skin=limit((track.skinPull??track.smile??0)*gain)
  const fat=limit((track.fatPull??track.smile??0)*gain)
  const lift=pull*get('zygo')
  // The major zygomaticus suspends the modiolus as it contracts.
  // Reserve most of the additional lift for a clear smile.
  const suspension=lift*lift/(.46+lift*lift)
  // A second, local component in mm. Keep the low-intensity response
  // intact and follow this side's clock, including in an asymmetric pose.
  const turn=clamp((pull-.28)/.72)
  const rise=1.94*turn*turn*(3-2*turn)*clamp(get('zygo'))*Math.max(-1,Math.min(2.4,get('cornerRise')))
  const wide=pull*get('risorius')
  const upper=pull*get('levator')
  const press=pull*(get('lipPress')-1)
  const depressor=pull*get('depressor'),mentalis=pull*get('mentalis')
  const cheek=track.cheek??0
  const gather=get('cheekPull')
  const deepPad=clamp(gather*(cheek+.8*pull))
  const superficial=track.fatCheek??cheek
  const travel=.7+.3*(c.fatMobility??1)
  const pad=clamp(travel*gather*(superficial+.8*fat))
  const eye=clamp(gather*(cheek+.8*pull*(track.smileEyes??.74)))
  const crease=gather*(track.smilePad??1)
  const offset=c['restHeight'+suffix]??0
  const force=.68*lift+.32*wide
  const soften=f=>f<=1.1?f:1.1+(f-1.1)/(1+2.7*(f-1.1))
  const muscle=soften(force)
  const surface=soften(skin*(.68*get('zygo')+.32*get('risorius')))
  const activity=clamp((skin+.5*superficial-.1)/.73)
  const fold=crease*(.16+.84*activity*activity*(3-2*activity))
  return {pull,lift,suspension,rise,wide,upper,press,depressor,mentalis,pad,eye,crease,offset,muscle,surface,skin,fold,deepPad,
    deepRaise:clamp(gather*(cheek+.65*pull)),
    raise:clamp(travel*gather*(superficial+.65*fat)),
    compression:fold*clamp(skin*1.25+superficial*.5)}
}
export function smileMuscles(c){
  const left=side(c,'Left',c.smileTracks?.left??c)
  const right=side(c,'Right',c.smileTracks?.right??c)
  return {left,right}
}
