import {rightWeight,blend} from './smile-muscles.js'

const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export function browLift(m,x){
  const t=rightWeight(x)
  return blend(blend(m.browInnerL,m.browInnerR,t),blend(m.browOuterL,m.browOuterR,t),ramp(14,39,Math.abs(x)))
}
// Correct the weak inner end of the stock raised-brow deformation.
// Lift the medial pad with the forehead, fading before the mobile lid.
// The relative lift distinguishes a worried slant from broad surprise.
export function medialLift(m,x,y,z){
  const u=Math.abs(x)
  if(u>35||y<3||y>52||z<5)return 0
  const side=rightWeight(x)
  const inner=blend(m.browInnerL,m.browInnerR,side)
  const outer=blend(m.browOuterL,m.browOuterR,side)
  const amount=1.55*inner+4.25*Math.max(0,inner-outer)
  return amount*ramp(5,18,z)*ramp(3,14,y)*ramp(52,21,y)
    *ramp(35,21,u)*Math.exp(-(((u-13)/13)**2))
}
export const browDown=(m,x)=>blend(m.browDownL,m.browDownR,rightWeight(x))

// The mirrored viewer and controls use screen left. A measured zero
// overrides both a legacy global packet and an active manual slider.
export function pressures(c){
  const source=c.mimic??c
  const get=key=>Math.min(1.25,Math.max(0,source[key]??source.puff??0))
  return [get('puffL'),get('puffR')]
}

// Artist's pressure field in mm. Keep air below the malar ridge and
// outside the modiolus. Push forward medially, outwards near the jaw.
export function inflate(p,i,pressure){
  const x=p[i],u=Math.abs(x),y=p[i+1],z=p[i+2]
  if(!pressure||u<14||u>73||y< -94||y> -12||z< -53)return
  // Inflate along the rounded cross-section, with a broader posterior
  // return at the masseter. The field has two zero derivatives at the rim.
  const radial=((u-42)/35)**2+((y+51+.10*(u-41))/41)**2
  if(radial>=1)return
  const w=pressure*(1-radial)**3*ramp(-53,2,z)*ramp(14,32,u)*ramp(73,60,u)
  const lateral=ramp(19,57,u)
  p[i]+=Math.sign(x)*w*(2.9+7*lateral)
  p[i+1]-=1.3*w
  p[i+2]+=w*(10.3-5.8*lateral)
}

export function noseAction(p,i,m){
  const x=p[i],u=Math.abs(x),y=p[i+1],z=p[i+2]
  if(u>33||y> -4||y< -51||z<5)return
  // The old lateral mask vanished exactly on the midline. Rotate
  // the mobile tip about a point behind it on the dorsum, tapering
  // towards the rigid bridge and philtrum. Carry the alar cartilages
  // through the same field as the outer skin.
  const window=ramp(-51,-42,y)*ramp(-4,-17,y)*ramp(5,20,z)*ramp(33,26,u)
  const tip=(m.noseLift??0)*window*ramp(18,3,u)*ramp(18,36,z)
  const angle=.129*tip,s=Math.sin(angle),c=Math.cos(angle)-1
  const wing=blend(m.sneerL??0,m.sneerR??0,rightWeight(x))*window*ramp(0,11,u)
    *Math.exp(-((u-13)**2/115+(y+34)**2/176))
  p[i]+=.72*Math.sign(x)*wing
  p[i+1]+=3.14*wing+(z-17)*s+(y+25)*c
  p[i+2]+=.64*wing-(y+25)*s+(z-17)*c
}
