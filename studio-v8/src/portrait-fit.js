import {portraitBasis} from './portrait-basis.js'
import {measurePortrait,landmarks} from './portrait-measures.js'

// Keep the local image response where it is meaningful for the control.
// A detector can also shift the nose when a brow is raised. Do not treat
// this as a reliable derivative of nasal shape with respect to the brow.
const bounds={
  spacing:[55,67,[0,1,6,7]],size:[.02,1.22,[7,8]],opening:[.04,1.12,[7,8,9]],
  eyeTiltL:[-9,9,[9]],temple:[-.95,.95,[0,1,2,6]],jaw:[-.94,.94,[0,1,2,3,4,5,12]],
  chin:[-.9,.9,[0,1,2,3,4,5,6,11,13]],ala:[-.92,.92,[10]],
  noseLength:[-.8,.8,[11]],mouthWidth:[-.9,.9,[12]],mouthY:[-4.8,4.8,[11,13]],
  upperLip:[-.72,.74,[14]],lowerLip:[-.72,.74,[15]],
  browHeight:[-4.5,4.8,[16,17,18,19,20,21]],browArc:[-3.5,3.8,[16,17,18,19,20,21]],
  browTiltL:[-10,10,[16,17,18,19,20,21]]
}
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))

// Bounded ridge regression. Step lengths are expressed as fractions of
// the calibration excursions so millimetres and angles are comparable.
export async function fitPortrait({canvas,points},current,signal){
  if(signal?.aborted)throw new DOMException('Analyse annulée','AbortError')
  const {stats,skew,open,cropped}=measurePortrait({points,width:canvas.width,height:canvas.height})
  if(skew>.32||cropped)throw Error('Recadre le visage en entier et choisis une vue de face, sans rotation de la tête.')
  const [a,b]=portraitBasis
  // Use only the model already chosen by the artist to interpolate the
  // response. No demographic or identity classification of the photo.
  const blend=clamp(current.masculine??0,0,1)
  const mix=(l,r)=>l+(r-l)*blend
  const difference=stats.map((v,i)=>v-mix(a.rest[i],b.rest[i]))
  const confidence=stats.map((_,i)=>i>=16?.54:i>=14?.82:i===9?1.6:i<=5?.6:1)
  if(open>.037)for(const i of [1,5,12,13,14,15])confidence[i]*=.14
  const rows=Object.entries(bounds).map(([key,[lo,hi,keep]])=>{
    const [base,step,left]=a.model[key],[other,,right]=b.model[key]
    const origin=mix(base,other)
    const col=left.map((v,i)=>keep.includes(i)?mix(v,right[i]):0)
    // Lip thickness is poorly resolved on the low-contrast clay boundary.
    // Regularise its local derivative with the known displacement of the rig.
    if(key==='lowerLip')col[15]=.71
    if(key==='upperLip')col[14]=.66
    const prior=(clamp(current[key]??origin,lo,hi)-origin)/step
    return {key,origin,step,col,prior,delta:0,low:(lo-origin)/step,high:(hi-origin)/step}
  })
  for(let pass=0;pass<48;pass++)for(const r of rows){
    const lambda=pass<8?1.2:.49
    let num=lambda*r.prior,den=lambda
    for(let i=0;i<stats.length;i++){
      const v=r.col[i],w=confidence[i]
      num+=w*v*(difference[i]+v*r.delta)
      den+=w*v*v
    }
    const next=clamp(num/den,r.low,r.high)
    for(let i=0;i<stats.length;i++)difference[i]-=(next-r.delta)*r.col[i]
    r.delta=next
  }
  const patch={}
  for(const {key,origin,step,delta} of rows)patch[key]=+(origin+step*delta).toFixed(3)
  patch.eyeTiltR=patch.eyeTiltL
  patch.browTiltR=patch.browTiltL
  const warning=skew>.13?'Le visage est de biais. Une photo prise de face donnera des proportions plus fiables.':
    open>.037?'Bouche ouverte. La bouche et le menton gardent davantage la forme de départ.':''
  return {patch,warning,landmarks}
}
