// The groove and both columns share the skin's topology. Coordinates in
// millimetres are bound to the reference face, never to the posed head.
// A vertex keeps its relief when the nose moves or the upper lip rolls.
const cache=new WeakMap()
const control=x=>Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0
function ramp(a,b,x){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
const bell=(x,w)=>Math.exp(-x*x/(w*w))

function bind(rest){
  const ids=[]
  for(let i=0;i<rest.length;i+=3){
    // Leave the nasal vestibules, interior lining and wet margin intact.
    if(rest[i+1]<-42.85&&rest[i+1]>-54.65&&Math.abs(rest[i])<11&&rest[i+2]>24)
      ids.push(i)
  }
  const link={ids:Uint32Array.from(ids),relief:new Float32Array(ids.length)}
  cache.set(rest,link)
  return link
}

export function sculptPhiltrum(p,rest,c){
  const link=cache.get(rest)??bind(rest)
  const {ids,relief}=link
  const depth=control(c.philtrumDepth),width=control(c.philtrumWidth)
  const ridge=control(c.philtrumRidge),length=control(c.philtrumLength)
  if(link.depth!==depth||link.width!==width||link.ridge!==ridge||link.length!==length){
    // Narrow origin below the columella, fanning out towards Cupid's
    // bow. Length changes the extent of the relief between fixed ends.
    for(let n=0;n<ids.length;n++){
      const i=ids[n],x=rest[i],h=-rest[i+1]-42.85
      const t=ramp(-1,12,h)
      const spacing=(2.23+2.02*t)*(1+.31*width)
      const radius=1.5+.55*t+.3*width
      const shell=ramp(24,27.5,rest[i+2])*ramp(11,7.8,Math.abs(x))
      const axial=ramp(.6*(1-length),3.7-.81*length,h)
        *ramp(10.91+.89*length,7.37+1.25*length,h)
      const channel=bell(x,.72*spacing)*(.54+.54*depth)
      const columns=(bell(x-spacing,radius)+bell(x+spacing,radius))*(.29+.29*ridge)
      relief[n]=shell*axial*(columns-channel)
    }
    Object.assign(link,{depth,width,ridge,length})
  }
  for(let n=0;n<ids.length;n++)p[ids[n]+2]+=relief[n]
}
