// Smooth only the displacement of the cheek cage. A direct blur of xyz
// would erase the alar rim and the lip seal, even on a resting portrait.
function ease(a,b,x){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
export function cheekGlide({positions:p,quads}){
  const region=new Map()
  for(let i=0;i<p.length;i+=3){
    const u=Math.abs(p[i]),y=p[i+1],z=p[i+2]
    const keepLip=ease(18,27,u)+ease(-54,-44,y)
    const w=ease(16,23,u)*ease(54,39,u)*ease(-73,-58,y)*ease(-14,-30,y)*ease(-6,10,z)
      *Math.min(1,keepLip)
    if(w>0)region.set(i,{i,w,near:[]})
  }
  for(let k=0;k<quads.length;k++){
    const i=quads[k]*3,j=quads[k%4===3?k-3:k+1]*3
    if(region.has(i))region.get(i).near.push(j)
  }
  const rows=[...region.values()].filter(r=>r.near.length)
  const next=new Float32Array(p.length)
  return function glide(posed,rest,amount){
    if(!amount)return
    for(let n=0;n<3;n++){
      for(const {i,w,near} of rows){
        for(let d=0;d<3;d++){
          let sum=0
          for(const j of near)sum+=posed[j+d]-rest[j+d]
          const delta=posed[i+d]-rest[i+d]
          next[i+d]=posed[i+d]+(sum/near.length-delta)*(.52*amount*w)
        }
      }
      for(const {i} of rows)for(let k=i;k<i+3;k++)posed[k]=next[k]
    }
  }
}
