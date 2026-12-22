const ease=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Support the shallow trough between the pretarsal strip and the cheek.
// The offset is measured in the original HM08 cage. Keep the lid loops,
// lacrimal corner and deep return of the socket out of this blend.
export function blendLowerLid(x,y,z,out,i,c){
  const u=Math.abs(x),amount=c.lidTransition??1
  if(!amount||c.subject==='cyclops'||y>=-5||y<=-26||u<=14||u>=46||z<=10.85)return
  const d=-y-8.6+.018*(u-28.6)**2
  if(d<=0)return
  const support=ease(0,2.65,d)*ease(16,1,d)
  const span=ease(14,28,u)*ease(46,32,u)*ease(10.85,13,z)
  const size=ease(0,.92,c.size??.89)
  const gain=Math.max(-.6,Math.min(1.7,amount))
  out[i+2]+=gain*(.36+.38*size)*support*span
}
