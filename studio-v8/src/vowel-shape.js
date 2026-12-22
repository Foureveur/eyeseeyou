// Round the opening at its lateral attachments. Bind once against the
// unposed mouth. The inner return and outer lip move as a unit until the
// two banks converge near each corner. Final pressure is solved afterwards.
const clamp=x=>Math.max(0,Math.min(1,x))
function ramp(a,b,x){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
const cache=new WeakMap()
function bind(rest,bank,tri){
  const ids=[],weights=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],u=Math.abs(x),h=rest[i+1]+59.5,z=rest[i+2]
    if(u>=31||Math.abs(h)>20||z<5)continue
    const front=ramp(5,15,z)*ramp(31,21,u)*ramp(20,5,Math.abs(h))
    const b=bank[i/3]
    const seam=h-.7*Math.exp(-(((u-11)/6)**2))
    const sharp=ramp(19,15,u)
    const upper=b ? (.5+b*.5)*sharp+ramp(-1.6,1.6,seam)*(1-sharp) : ramp(-1.6,1.6,seam)
    const arch=ramp(4.5,13.4,u)*ramp(24,17,u)
    const edge=ramp(6,13,u)*ramp(25,16,u)
    const lower=ramp(2,11.3,u)*ramp(17,9,u)
    const gather=x*ramp(33,12,u)
    const release=ramp(3,14,u)*ramp(19,14,u)
    ids.push(i)
    weights.push(front,upper,arch,edge,lower,gather,release)
  }
  // Diffuse displacement along the actual connected surface only. No
  // transfer across the air gap, even if the two lips touch in projection.
  const neighbors=new Map(ids.map(i=>[i,[]]))
  for(let n=0;n<tri.length;n+=3){
    for(let k=0;k<3;k++){
      const i=tri[n+k]*3,v=neighbors.get(i)
      if(v)v.push(tri[n+(k+1)%3]*3,tri[n+(k+2)%3]*3)
    }
  }
  const ends=[0],near=[],blur=[]
  for(const i of ids){
    near.push(...neighbors.get(i))
    ends.push(near.length)
    const x=rest[i],h=rest[i+1]+59.5,arch=rest[i+2]+.025*x*x
    blur.push(neighbors.get(i).length ? .72*ramp(18,27,arch)*ramp(22,12,Math.abs(x))*ramp(18,5,Math.abs(h)) : 0)
  }
  const link={ends:new Uint32Array(ends),near:new Uint32Array(near),blur:new Float32Array(blur),
    work:new Float32Array(ids.length*3),ids:new Uint32Array(ids),weights:new Float32Array(weights)}
  cache.set(rest,link)
  return link
}
export function shapeVowels(p,rest,c,bank,tri){
  // These two transient channels are never part of a character's identity.
  const purse=c.lipAdvance ? (c.lipFunnel||0) : 0
  const spread=c.part ? (c.lipRelease||0) : 0
  if(!(purse||spread))return
  const {ids,weights:w,blur,work,near,ends}=cache.get(rest)??bind(rest,bank,tri)
  const opening=clamp((c.mouthOpen||0)/.55)
  const up=3.45*opening
  const down=2.44*opening
  for(let n=0,j=0;n<ids.length;n++,j+=7){
    const i=ids[n],upper=w[j+1],lower=1-upper
    const curve=w[j+2],sides=w[j+3],body=w[j+4]
    const drop=up*curve*upper+down*body*lower
    const pinch=sides*(upper*.29-lower*.13)
    p[i+2]+=purse*w[j]*(1.45*sides+1.12*body+1.05*(1-opening))
    p[i]-=purse*w[j]*w[j+5]*.166
    p[i+1]-=w[j]*(purse*(drop+pinch+.62*opening)+spread*lower*w[j+6]*3.15)
  }
  if(purse<.001)return
  for(let pass=0;pass<8;pass++){
    for(let n=0;n<ids.length;n++){
      if(!blur[n])continue
      const a=ends[n],b=ends[n+1]
      for(let d=0;d<3;d++){
        let delta=0
        for(let j=a;j<b;j++){
          const i=near[j]+d
          delta+=p[i]-rest[i]
        }
        const i=ids[n]+d
        work[3*n+d]=p[i]+purse*blur[n]*(delta/(b-a)-p[i]+rest[i])
      }
    }
    for(let n=0;n<ids.length;n++){
      if(blur[n])for(let d=0;d<3;d++)p[ids[n]+d]=work[3*n+d]
    }
  }
  // The commissures stay sealed. Gather the lateral walls most strongly
  // at mid-height and progressively release them towards the poles of
  // the opening. Use the actual HM08 seam after the jaw and lip poses.
  const top=3*520,bottom=3*523
  const gap=p[top+1]-p[bottom+1],amount=purse*ramp(0,3.8,gap)
  if(!amount)return
  const cx=.5*(p[top]+p[bottom]),cy=.5*(p[top+1]+p[bottom+1])
  const radius=.64*Math.max(2.4,.5*gap+.2)
  for(let n=0,j=0;n<ids.length;n++,j+=7){
    const i=ids[n],x=p[i]-cx,y=p[i+1]-cy
    const weight=amount*w[j]*ramp(16,7,Math.abs(x))
    if(!weight)continue
    const wall=Math.exp(-y*y/(radius*radius))
    p[i]-=Math.tanh(x/6)*(.4+2.8*opening)*weight*(wall-.29)
    p[i+1]+=weight*y*.19*opening*ramp(0,3,y)*Math.exp(-x*x/19)*ramp(13,6,y)
  }
}
