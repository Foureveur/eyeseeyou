// Signed shape handles in the reference head. The same field travels
// through the maxilla, nasal bones, major alar cartilages and soft tissues.
export const noseDefaults={
  noseLength:0,noseWidth:0,noseBack:0,noseRotation:0,tipWidth:0,
  humpHeight:0,humpPosition:0,humpSpan:7,
  alarHeight:0,alarFold:.76,columella:0,nostrilDepth:1,nostrilWidth:0,nostrilAngle:0
}
export const noseControls=[
  ['bridge','Racine'],['noseLength','Longueur'],['noseWidth','Largeur du dos'],
  ['noseBack','Courbure du dos'],['humpHeight','Bosse · mm',-2,5,.1],
  ['humpPosition','Vers la racine · mm',-8,8,.25],['humpSpan','Étendue · mm',3,13,.25],
  ['tip','Projection'],['noseRotation','Rotation de pointe'],
  ['tipWidth','Largeur de pointe'],['ala','Largeur des ailes'],['alarHeight','Hauteur des ailes'],
  ['alarFold','Sillon de l’aile',0,1.4],['columella','Columelle'],['nostrilWidth','Ouverture des narines'],
  ['nostrilAngle','Axe des narines'],['nostrilDepth','Profondeur interne',0,1.6]
]
const shape=values=>({...noseDefaults,bridge:0,tip:0,ala:0,...values})
export const noses={
  Droit:shape({bridge:.04,noseWidth:-.23,noseLength:.13,tip:.06,tipWidth:-.18,ala:-.12}),
  Concave:shape({bridge:-.28,noseBack:-.93,noseWidth:-.26,tip:.12,noseRotation:.59,tipWidth:-.31,ala:-.2,nostrilAngle:.3}),
  Aquilin:shape({bridge:.52,noseBack:.58,humpHeight:2.1,humpPosition:2,humpSpan:7.25,noseLength:.68,noseRotation:-.64,tip:.48,tipWidth:-.24,ala:-.21,columella:.48,nostrilAngle:-.38}),
  Court:shape({bridge:-.58,noseBack:-.36,noseLength:-.86,noseRotation:.76,tip:-.38,tipWidth:.12,ala:.04,alarHeight:.32,columella:-.2,nostrilWidth:.16}),
  Arrondi:shape({bridge:-.08,noseWidth:.23,noseBack:-.27,noseLength:.21,noseRotation:-.15,tip:.33,tipWidth:.89,ala:.42,alarHeight:-.24,nostrilWidth:.18}),
  Large:shape({bridge:-.56,noseWidth:.94,noseBack:.08,noseLength:-.22,noseRotation:.08,tip:-.64,tipWidth:.68,ala:.88,alarHeight:.18,nostrilAngle:.62,nostrilWidth:.54})
}
const fall=x=>Math.exp(-x*x)
const ease=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

export function sculptNose(c){
  const n={...noseDefaults,...c}
  // A localised prominence on the dorsum, independent of global curvature.
  // Position follows the original shaft. Span is its longitudinal falloff.
  const peak=Math.max(-4,Math.min(7,n.humpHeight))
  const center=-12+Math.max(-10,Math.min(11,n.humpPosition))
  const span=Math.max(2.5,Math.min(18,n.humpSpan))
  return function point(x,y,z,out,i){
    if(y< -56||z<4||Math.abs(x)>36)return
    if(n.radixFlow&&y> -19&&y<33){
      // A paired sweep from the high nasal sidewalls to the medial
      // eyebrow. Broaden towards the forehead with a softly turning
      // tangent. Restrict its depth to the anterior face, away from lids.
      const u=Math.abs(x),a=ease(-19,-5,y)*ease(33,18,y)*ease(8,18,z)
      // Protect the complete canthus and all mobile lid loops. Carry
      // the sweep across the superior and inferior rims instead.
      const orbit=1-ease(8.5,13.9,u)*ease(-17,-10,y)*ease(15.7,8.35,y)
      const t=ease(-2,20,y)
      const edge=5.5+12*t*t
      const w=5.3+3.6*t
      const flanks=fall((x-edge)/w)+fall((x+edge)/w)
      const arc=fall((y-10)/10.8)
      const saddle=fall((y-7)/9)*fall(x/10.7)
      const sweep=fall((u-19)/12)*fall((y-16)/8.6)
      const tear=fall((u-12)/5.7)*fall((y+6)/8.2)
      out[i+2]+=n.radixFlow*orbit*a*ease(36,24,u)*(-.84*saddle-.66*arc*flanks-.43*sweep+.62*tear)
    }
    if(y>21)return
    const u=Math.abs(x)
    const near=ease(4,22,z)*ease(36,21,u)*ease(21,8,y)*ease(-56,-46,y)
    const shaft=near*fall((y+13)/18)*fall(x/16)
    const base=near*fall((y+32)/14)*fall(x/20)
    const ala=base*ease(4,12,u)
    const dome=near*fall((y+30)/10)*fall(x/12)*ease(21,39,z)
    const septum=near*fall(x/4)*fall((y+39)/5.5)*ease(18,30,z)
    const hump=near*fall((y+15)/9.6)*fall(x/11)
    if(peak&&u<12&&y>-29&&y<8){
      const support=ease(-29,-22,y)*ease(8,1,y)*ease(12,5,u)*ease(6,19,z)
      out[i+2]+=peak*support*fall((y-center)/span)*fall(x/(5+.19*span))
    }
    const rotation=n.noseRotation*base
    // The alar lobule turns back into the cheek around a curved groove.
    const rim=near*fall((u-14)/6)*fall((z-26)/7)
    const lobe=rim*fall((y+35)/4.8)
    const seam=rim*fall((y+29+.14*(z-28)**2)/3.35)
    const wing=n.alarFold*(1.4*lobe-1.12*seam)
    // Rotation pivots just behind the alar base. Arc and projection have
    // different supports, so shortening the dorsum need not upturn the tip.
    out[i]+=Math.sign(x)*wing*ease(5,12,u)+x*(.215*n.noseWidth*shaft+.29*n.tipWidth*dome)
    out[i+1]+= -4.8*n.noseLength*base+.235*(z-24)*rotation+3.45*n.alarHeight*ala-1.6*n.columella*septum
    out[i+2]+=.77*wing+3.35*n.noseBack*hump-.18*(y+32)*rotation+1.1*n.tipWidth*dome+.55*n.columella*septum
  }
}
