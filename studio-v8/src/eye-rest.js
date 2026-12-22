// The neutral aperture and its contents travel together. Rotating the
// opening in its own plane must not rotate the viewing direction.
export const eyeRestControls=['L','R'].flatMap(side=>{
  const label=side==='L'?'G':'D'
  return [
    ['eyeTilt'+side,'Inclinaison '+label+' · °',-12,12,.25],
    ['eyeShift'+side,'Vers la tempe '+label,-4,4,.1],
    ['eyeRise'+side,'Hauteur '+label+' · mm',-4,4,.1]
  ]
})
export const eyeRestDefaults=Object.fromEntries(eyeRestControls.map(([k])=>[k,0]))
const bound=(v,k)=>Math.max(-k,Math.min(k,v??0))
function ramp(a,b,x){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
export function eyePlacement(c,sockets,eyes){
  if(c.subject==='cyclops'||!eyeRestControls.some(([key])=>c[key]))return null
  const frames=sockets.map(({s,center:[cx,cy]},index)=>{
    const side=s<0?'L':'R'
    const a=bound(c['eyeTilt'+side],19)*s*Math.PI/180
    const dx=s*bound(c['eyeShift'+side],5.5),dy=bound(c['eyeRise'+side],5.5)
    eyes[index].center[0]+=dx
    eyes[index].center[1]+=dy
    return {cx,cy,dx,dy,sin:Math.sin(a),cos:Math.cos(a)-1}
  })
  // Blend in immutable coordinates to avoid moving the falloff through
  // a blink. The entire lid rim lies within the rigid central patch.
  return (material,p)=>{
    for(let i=0;i<material.length;i+=3){
      const x=material[i],y=material[i+1],z=material[i+2],u=Math.abs(x)
      if(u<=2||u>=65||y<=-33||y>=30||z<=-38)continue
      const w=ramp(2,14,u)*ramp(65,44,u)*ramp(-33,-10.5,y)*ramp(30,8.5,y)*ramp(-38,-5,z)
      const m=frames[x>0?1:0],a=p[i]-m.cx,b=p[i+1]-m.cy
      p[i]+=w*(m.dx+m.cos*a-m.sin*b)
      p[i+1]+=w*(m.dy+m.sin*a+m.cos*b)
    }
  }
}
