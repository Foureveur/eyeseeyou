export const lowerLipDefaults={
  lowerSeat:0,lowerEversion:0,lowerSulcus:0,lowerMobility:1,lowerElasticity:1,lowerArc:1,lowerDrape:1,lowerTaper:1,lowerFan:1,lowerRecoil:1,lowerBrace:1
}
export const lowerLipControls=[
  ['lowerSeat','Implantation · mm',-2,2,.05],
  ['lowerEversion','Éversion',-1,1,.01],
  ['lowerSulcus','Creux sous-labial · mm',-1.6,1.6,.05],
  ['lowerMobility','Mobilité des flancs',0,1.8,.01],
  ['lowerElasticity','Réponse à l’étirement',0,1.8,.01],
  ['lowerArc','Courbe du sourire',0,1.5,.01],
  ['lowerDrape','Descente du centre',0,1.5,.01],
  ['lowerTaper','Traction des flancs',0,1.5,.01],
  ['lowerFan','Affinement vers les coins',0,1.5,.01],
  ['lowerRecoil','Recul sous tension',0,1.5,.01],
  ['lowerBrace','Appui du menton',0,1.8,.01]
]

// The dry surface, basal insertion and labiomental fold follow different
// trajectories. Measure their supports once on the neutral HM08 registration,
// before jaw rotation. The wet return is left to the contact solver.
const bindings=new WeakMap()
const bell=x=>Math.exp(-x*x)
const limit=(v,min,max)=>Math.max(min,Math.min(max,v))
function bind(rest,bank){
  const vertices=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],u=Math.abs(x),h=-59.5-rest[i+1],z=rest[i+2]
    if(u>=22||h<=.45||h>=26||z<=10||bank[i/3]===1)continue
    const arch=z+.024*u*u
    const surface=ramp(10,18,z)*ramp(22,12,u)*ramp(26,18,h)
    const body=surface*ramp(18.9,13,u)*ramp(.45,3.8,h)
    const dry=body*ramp(11,5,h)*ramp(24,28.7,arch)
    // The fold wraps around the anterior chin. The line of insertion
    // rises towards the modiolus and turns posteriorly under the lip.
    const inset=h+.006*u*u
    const base=body*ramp(1.7,8.6,inset)*ramp(17,9,inset)*ramp(19,26,arch)
    const sulcus=surface*bell((inset-15.15)/4.7)*ramp(8,13,inset)
    if(!(dry||base||sulcus))continue
    const t=ramp(-10,10,x),flank=bell((u-10.2)/6.7)*ramp(0,6,u)
    const central=ramp(16,2,u)
    // Let the middle slide between the wet edge and basal attachment,
    // preserving the total height while the profile reshapes in depth.
    const slide=dry*ramp(1.35,2,h)*ramp(8.7,4.2,h)
    vertices.push({i,t,flank,central,base,dry,sulcus,h,arch,slide})
  }
  bindings.set(rest,vertices)
  return vertices
}

export function animateLowerLip(p,rest,c,bank,fibre){
  const seat=limit(c.lowerSeat??0,-2.8,2.8)
  const eversion=limit(c.lowerEversion??0,-1.4,1.4)
  const crease=limit(c.lowerSulcus??0,-2,2)
  const mobility=limit(c.lowerMobility??1,0,2)
  const elasticity=limit(c.lowerElasticity??1,0,2)
  const brace=limit(c.lowerBrace??1,0,2)
  const {left:L,right:R}=fibre
  const seal=limit(c.lipSeal||0,0,1)*(1-ramp(0,.35,(c.mouthOpen||0)+(c.part||0)+(c.jawOpen||0)))
  const forward=limit(((c.lipAdvance||0)+.7*(c.lipLowerZ||0))/4,-1,1.4)
  const center=limit(c.lipLowerY||0,-5,2)
  const left=limit(c.lipLowerL||0,-3,1.6),right=limit(c.lipLowerR||0,-3,1.6)
  const chin=limit(c.chinLift||0,-1,1)
  // A high insertion and a raised pad consume the same vertical space.
  // Reserve some travel for rolling under pressure, then progressively
  // resist further compression before the basal strip can fold over.
  const reserve=1.85-1.08*seal-.28*Math.min(1,Math.abs(c.rollLower||0))
  if(!(seat||eversion||crease||seal||forward||center||left||right||chin||
      L.travel||R.travel||L.chin||R.chin||L.down||R.down))return
  const vertices=bindings.get(rest)??bind(rest,bank)
  for(const {i,t,flank,central,base,dry,sulcus,h,arch,slide} of vertices){
    // Local axial stretch of the solved strand. Retain section volume
    // approximately by scaling both transverse radii by 1/sqrt(stretch).
    const x=rest[i]
    const strain=(excursion(fibre,x+2)-excursion(fibre,x-2))*.25
    const thin=elasticity*(1-1/Math.sqrt(1+limit(strain,-.16,.36)))
    const down=L.down+(R.down-L.down)*t,mental=L.chin+(R.chin-L.chin)*t
    const local=left+(right-left)*t
    const pull=mobility*flank*(.19*local-.91*down)
    const support=brace*(mental+.58*seal)
    // Keep the mobile edge pivot distinct from the chin pad. Under
    // protrusion the belly rolls forward while the base stays attached.
    const tension=ramp(0,.18,strain)
    const roll=eversion*(1-.38*tension)+.48*mobility*forward+.28*support
    const lift=.82*support+.33*brace*chin
    const descent=mobility*(.11*central*center+.22*flank*local)
    const rise=seat+.48*pull+lift+descent
    const extra=Math.max(0,rise-Math.max(.15,reserve-.8*tension))
    const insertion=rise-extra*extra/(.92+extra)
    p[i+1]+=slide*thin*(h-1.6)+dry*(pull+.36*support-.12*roll*(arch-25))
      +base*insertion+sulcus*(.35*descent+.19*lift)
    p[i+2]+=dry*(.2*roll*(8.4-h)-thin*(arch-23.9)-.23*pull)
      +base*(.26*roll+.22*support+.25*pull-.35*mobility*forward-1.3*thin)
      -sulcus*(crease+.34*lift+.15*descent+.38*mobility*forward)
  }
}

// Longitudinal equilibrium of the lower orbicularis. The original facial
// rig already moves the corners and the jaw. This strand distributes the
// *additional* pull inside the lip between those moving attachments.
// Coordinates are in mm on the reference head. Gains are artistic.
const count=21,dx=2
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
function drive(side,opening,gain){
  const pull=.36*side.lift+.64*side.wide
  const effort=pull/(.74+.32*Math.abs(pull))
  const down=side.depressor*(.07+.45*opening)
  const chin=side.mentalis*(.57-.4*opening)
  // Lateral traction, resisted by active sphincter contraction.
  const travel=gain*(3.56*effort+.27*down-.59*side.press)
  return {down,chin,travel,press:Math.max(-2,side.press)}
}

export function lowerLipForces(c,L,R){
  const opening=ramp(0,.69,(c.mouthOpen??0)+(c.part??0))
  const gain=c.lowerSpread??1
  const left=drive(L,opening,gain),right=drive(R,opening,gain)
  const x=new Float64Array(count),upper=new Float64Array(count)
  x[0]=-left.travel
  x[count-1]=right.travel
  // Minimise the sum of squared differences of axial displacements
  // plus a weak attachment to the central connective tissue. Increased
  // orbicularis tone locally stiffens the strand. Tridiagonal solve.
  let k=1+.38*left.press
  for(let i=1;i<count-1;i++){
    const u=i*dx-20
    const next=1+.38*(left.press+(right.press-left.press)*ramp(-12,12,u+.5*dx))
    const anchor=.11*Math.exp(-u*u/12)
    const inverse=1/(k+next+anchor-k*upper[i-1])
    upper[i]=next*inverse
    x[i]=k*x[i-1]*inverse
    k=next
  }
  for(let i=count-2;i>0;i--)x[i]+=upper[i]*x[i+1]
  return {x,left,right}
}

export function excursion(fibre,x){
  const u=Math.max(0,Math.min(count-1,(x+20)/dx))
  const a=Math.min(count-2,Math.floor(u))
  return fibre.x[a]+(u-a)*(fibre.x[a+1]-fibre.x[a])
}
