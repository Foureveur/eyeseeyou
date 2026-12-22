// Catmull–Clark on the closed HM08 surface with an open neck boundary.
// Cache adjacency once. Control vertices retain their original indices.
function refinement(count, quads) {
  const nf=quads.length/4, edges=new Map(), E=[], ed=new Uint32Array(4*nf)
  const next=new Uint32Array(16*nf), valence=new Uint8Array(count)
  const key=(a,b)=>Math.min(a,b)*count+Math.max(a,b)
  for(let i=0;i<quads.length;i++){
    const a=quads[i], b=quads[i%4===3?i-3:i+1], k=key(a,b)
    let e=edges.get(k)
    if(e===undefined){
      e=E.length/4
      edges.set(k,e)
      E.push(a,b,count+(i>>2),-1)
      valence[a]++
      valence[b]++
    }else E[e*4+3]=count+(i>>2)
    ed[i]=count+nf+e
  }
  for(let i=0;i<quads.length;i++)next.set([quads[i],ed[i],count+(i>>2),ed[i%4?i-1:i+3]],4*i)
  const size=count+nf+edges.size, pairs=new Int32Array(E), out=new Float32Array(3*size)
  const bound=new Set()
  for(let j=0;j<E.length;j+=4)if(E[j+3]===-1){bound.add(E[j]);bound.add(E[j+1])}
  const split=ring=>ring.flatMap((v,i)=>[v,count+nf+edges.get(key(v,ring[(i+1)%ring.length]))])
  function apply(src){
    out.fill(0,0,count*3)
    for(let i=0,k=3*count;i<quads.length;i+=4,k+=3){
      const a=quads[i]*3,b=quads[i+1]*3,c=quads[i+2]*3,d=quads[i+3]*3
      for(let j=0;j<3;j++){
        const f=.25*(src[a+j]+src[b+j]+src[c+j]+src[d+j])
        out[k+j]=f
        out[a+j]+=f;out[b+j]+=f;out[c+j]+=f;out[d+j]+=f
      }
    }
    for(let i=0,k=3*(count+nf);i<pairs.length;i+=4,k+=3){
      const a=pairs[i]*3,b=pairs[i+1]*3,c=pairs[i+2]*3,d=pairs[i+3]*3
      for(let j=0;j<3;j++){
        const q=src[a+j]+src[b+j]
        out[k+j]=d<0?.5*q:.25*(q+out[c+j]+out[d+j])
        out[a+j]+=q;out[b+j]+=q
      }
    }
    for(let i=0;i<count;i++){
      const n=valence[i]
      for(let k=i*3;k<i*3+3;k++)out[k]=(out[k]/n+(n-3)*src[k])/n
    }
    for(const i of bound)for(let k=i*3;k<i*3+3;k++)out[k]=.75*src[k]
    for(let i=0;i<pairs.length;i+=4)if(pairs[i+3]<0){
      const a=pairs[i]*3,b=pairs[i+1]*3
      for(let j=0;j<3;j++){out[a+j]+=.125*src[b+j];out[b+j]+=.125*src[a+j]}
    }
    return out
  }
  return {size,quads:next,apply,split}
}
export function surface(data){
  const first=refinement(data.positions.length/3, data.quads)
  const last=refinement(first.size,first.quads)
  const q=last.quads, inner=new Set(data.inner)
  const tri=new Uint32Array(q.length*1.5-96*inner.size)
  for(let i=0,j=0;i<q.length;i+=4){
    if(inner.has(i>>6))continue
    tri[j]=q[i];tri[j+1]=q[i+1];tri[j+2]=q[i+2]
    tri[j+3]=q[i];tri[j+4]=q[i+2];tri[j+5]=q[i+3]
    j+=6
  }
  const refine=ring=>last.split(first.split(ring))
  return {tri,refine,apply:p=>last.apply(first.apply(p))}
}
