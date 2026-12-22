// Local fibrous coupling on the two banks of the mouth. The graph lives
// in material space. Its edges are actual edges of the skin surface, never
// a Euclidean neighbour query across the aperture. Only motor displacements
// diffuse, so changing the stiffness cannot smooth away a neutral sculpt.
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

export function labialFascia(rest,tri){
  const vertices=[],links=[],weights=[]
  const index=new Int32Array(rest.length/3).fill(-1)
  for(let i=0;i<rest.length;i+=3){
    const u=Math.abs(rest[i]),h=rest[i+1]+59.5,z=rest[i+2]
    const edge=Math.hypot(Math.max(0,u-18),h)
    const coupling=ramp(0,16,z)*ramp(40,26,u)*ramp(22,9,Math.abs(h))*ramp(4.5,8,edge)*(.26+.74*ramp(2,10,u))
    if(coupling<=0)continue
    index[i/3]=vertices.length
    vertices.push(i)
    links.push(new Set())
    weights.push(coupling)
  }
  for(let t=0;t<tri.length;t+=3)for(let k=0;k<3;k++){
    const a=index[tri[t+k]],b=index[tri[t+(k+1)%3]]
    if(a>=0&&b>=0){links[a].add(b);links[b].add(a)}
  }
  const ends=[0],neighbours=[],stiff=[]
  for(let a=0;a<vertices.length;a++){
    const i=vertices[a],slope=.64*Math.sign(rest[i])*ramp(10,26,Math.abs(rest[i]))
    let norm=0
    for(const b of links[a]){
      const j=vertices[b],x=rest[j]-rest[i],y=rest[j+1]-rest[i+1],z=rest[j+2]-rest[i+2]
      const d2=x*x+y*y+z*z+.08
      // Prefer transverse pull around the mouth and oblique pull outside.
      const k=(.38+.96*(x+slope*y)**2/(d2*(1+slope*slope)))/Math.sqrt(d2)
      neighbours.push(3*b);stiff.push(k);norm+=k
    }
    for(let n=ends[a];n<stiff.length;n++)stiff[n]/=norm
    ends.push(stiff.length)
  }
  const restPose=new Float32Array(3*vertices.length),load=restPose.slice(),offset=load.slice()
  return {
    capture(p){
      for(let j=0;j<vertices.length;j++){
        const i=vertices[j]
        for(let d=0;d<3;d++)restPose[j*3+d]=p[i+d]
      }
    },
    spread(p,gain){
      for(let j=0;j<vertices.length;j++){
        const i=vertices[j]
        for(let d=0;d<3;d++)offset[3*j+d]=load[3*j+d]=p[i+d]-restPose[3*j+d]
      }
      // Alternating Gauss-Seidel. Soft anchoring to the imposed load
      // opposes shear between adjacent fibres without rigidly welding them.
      for(let pass=0;pass<8;pass++)for(let n=0;n<vertices.length;n++){
        const j=pass%2?n:vertices.length-1-n,k=3*j
        if(ends[j]===ends[j+1])continue
        const a=gain*weights[j]/(1+gain*weights[j])
        let x=0,y=0,z=0
        for(let l=ends[j];l<ends[j+1];l++){
          const b=neighbours[l],w=stiff[l]
          x+=w*offset[b];y+=w*offset[b+1];z+=w*offset[b+2]
        }
        offset[k]=load[k]+a*(x-load[k])
        offset[k+1]=load[k+1]+a*(y-load[k+1])
        offset[k+2]=load[k+2]+a*(z-load[k+2])
      }
      for(let j=0;j<vertices.length;j++){
        const i=vertices[j]
        for(let d=0;d<3;d++)p[i+d]+=weights[j]*(offset[3*j+d]-load[3*j+d])
      }
    }
  }
}
