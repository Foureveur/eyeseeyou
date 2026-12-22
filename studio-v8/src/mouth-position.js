// Final placement in the eye-centred HM08 frame, in millimetres. Positive
// X goes towards screen right, Y up, Z forward. The same field is evaluated
// on every posed mesh, including both sides of any shared oral boundary.
export const mouthPositionControls=[
  ['mouthX','Décalage horizontal · mm',-5,5,.1],
  ['mouthY','Hauteur · mm',-5,5,.1],
  ['mouthZ','Profondeur · mm',-5,5,.1]
]
export const mouthPositionDefaults={mouthX:0,mouthY:0,mouthZ:0}

const shift=x=>Number.isFinite(x)?x:0

// A flat core protects the lip seal and occlusion. The shoulders have
// zero slope and curvature at both ends. Integrating a smooth ramp in
// velocity keeps the steepest slope at 4/3 even in the short philtrum.
function falloff(t){
  if(t<=0)return 1
  if(t>=1)return 0
  if(t>=.25&&t<=.75)return (.875-t)*4/3
  const s=4*(t<.5?t:1-t)
  const d=s*s*s*(1-.5*s)/3
  return t<.5?1-d:d
}

// Use once on fresh, unplaced positions after the jaw and contact solvers.
// Never change the reference coordinates or feed this output back into them.
export function placeMouth(positions,c){
  const dx=shift(c.mouthX),dy=shift(c.mouthY),dz=shift(c.mouthZ)
  if(!(dx||dy||dz))return positions
  const center=-60-6*Math.max(0,Math.min(1,c.masculine??0))
  for(let i=0;i<positions.length;i+=3){
    const y=positions[i+1]-center
    if(y>=20||y<=-37)continue
    const x=Math.abs(positions[i]),z=positions[i+2]
    if(x>=60||z<=-47)continue
    // Keep the jaw hinge, base of the tongue and outer cheek anchored.
    // The lower lip needs more travel than the upper one on an open jaw.
    const w=falloff((x-31)/29)*falloff((-12-z)/35)*
      falloff(y>0?(y-10)/10:(-y-15)/22)
    positions[i]+=dx*w
    positions[i+1]+=dy*w
    positions[i+2]+=dz*w
  }
  return positions
}
