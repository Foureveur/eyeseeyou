// La calibration est une translation du plan image, suivie d'un gain.
// Aucun repère du visiteur n'est conservé entre deux appels de cette fonction.
export function visitorTarget(sample, {zeroX,zeroY,gain}){
  const limit=x=>Math.max(-1,Math.min(1,x))
  const align=point=>({x:limit((point.x-zeroX)*gain),y:limit((point.y-zeroY)*gain)})
  const {eyeL,eyeR,mouth}=sample.features
  return {
    ...align(sample),kind:'face',revision:sample.revision,near:Math.min(1,Math.max(0,(sample.size-.095)*2.12)),
    confidence:sample.confidence,
    features:{eyeL:align(eyeL),eyeR:align(eyeR),mouth:align(mouth)}
  }
}
