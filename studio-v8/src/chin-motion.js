// The chin pad slides on the anterior mandible. Bind the field to the
// unposed HM08 surface once, so a change of identity, mouth placement or
// jaw angle never moves its insertion across the skin.
const bindings=new WeakMap()
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const bell=(x,w)=>Math.exp(-x*x/(w*w))
export const chinDrive=c=>Number.isFinite(c.chinLift)?Math.max(-1,Math.min(1,c.chinLift)):0

function bind(rest){
  const ids=[],weights=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],u=Math.abs(x),y=rest[i+1],z=rest[i+2]
    if(u>=29||y>=-60.5||y<=-107||z<=3)continue
    // Fade out beneath the jaw and around the oral lining. The lip
    // response stops at the dry surface, leaving the contact line free.
    const facing=ramp(3,16,z)*ramp(29,8,u)
    const pad=facing*ramp(-64,-81,y)*ramp(-107,-85,y)*bell(x,19)
    const lip=ramp(-60.5,-66,y)*ramp(-76,-67,y)*ramp(21,27,z)*ramp(16,3,u)
    if(!(pad||lip))continue
    const fold=facing*bell(y+73,4.1)*bell(x,12)
    ids.push(i)
    weights.push(3.9*pad+.54*lip,
      1.64*pad*bell(y+81,8.5)-.58*fold+.39*lip,-.049*x*pad)
  }
  const link={ids:Uint32Array.from(ids),weights:Float32Array.from(weights)}
  bindings.set(rest,link)
  return link
}

// Apply before the rigid hinge, so a raised chin can travel with an
// already open jaw. Negative values relax the pad down and back.
export function moveChin(p,rest,c){
  const lift=chinDrive(c)
  if(!lift)return
  const {ids,weights}=bindings.get(rest)??bind(rest)
  for(let n=0,j=0;n<ids.length;n++,j+=3){
    const i=ids[n]
    p[i+1]+=lift*weights[j]
    p[i+2]+=lift*weights[j+1]
    p[i]+=lift*weights[j+2]
  }
}
