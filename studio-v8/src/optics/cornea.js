// Millimetres in orbital coordinates. The optical globe and the larger
// contact sphere meet at their anterior pole. Use the same axis as eyeBasis.
// The optical scale may be stylised far beyond the size of the socket.
// Bound only the moving contact patch, before the canthi.
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export const optics={globe:12,cap:7.8,apex:13.11,iris:5.54,offset:.1}
export function cornea(eye,c,gaze){
  const gain=c.originEye&&c.subject!=='cyclops'?clamp(c.corneaRelief??1,0,1.25):0
  if(!gain)return null
  const {s,radius:r}=eye
  const scale=clamp(r*(c.iris??optics.iris/r)/optics.iris,1,1.12)
  const yaw=(gaze?.x??0)*(Math.PI*28/180),pitch=(gaze?.y??0)*(Math.PI*20/180)
  const arm=(optics.apex-optics.cap)*scale
  const x=arm*Math.sin(yaw)*Math.cos(pitch)
  const y=arm*Math.sin(pitch)+s*optics.offset
  const z=r-optics.globe*scale+arm*Math.cos(yaw)*Math.cos(pitch)
  return {r,gain,x,y,z,cap2:(optics.cap*scale)**2}
}

// Vertical section of the anterior cap. A rounded union keeps the first
// derivative continuous where the two surfaces meet.
export function liftAt(cap,x,y){
  if(!cap)return 0
  const q=x*x+y*y,rr=cap.r*cap.r
  if(q>=.72*rr)return 0
  const disc=cap.cap2-(x-cap.x)**2-(y-cap.y)**2
  if(disc<=0)return 0
  const dz=cap.z+Math.sqrt(disc)-Math.sqrt(rr-q)
  const width=.18
  if(dz<=-width)return 0
  const soft=dz<width?(dz+width)**2/(4*width):dz
  return cap.gain*soft*smooth((.72-q/rr)/.32)
}

// Preserve the inner return of the margin and its clearance. Where the
// existing blink has already rolled the skin out, attenuate the lift in the
// thickness of the lid to avoid adding the dome twice.
export function lidLift(cap,x,y,z){
  if(!cap||z<.48*cap.r)return 0
  const lift=liftAt(cap,x,y)
  if(!lift)return 0
  const d=z-Math.sqrt(cap.r*cap.r-x*x-y*y)
  return lift*(1-smooth((d-.36)/Math.max(1.9,1.55*lift)))
}

export function ocularSurface(T){
  const geometry=new T.SphereGeometry(1,96,64)
  const {position,normal}=geometry.attributes
  const rest=position.array.slice(),restN=normal.array.slice()
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),1.3)
  let previous=null
  function update(cap){
    if(previous===cap||previous&&cap&&previous.x===cap.x&&previous.y===cap.y&&
      previous.z===cap.z&&previous.r===cap.r&&previous.gain===cap.gain&&previous.cap2===cap.cap2)return
    previous=cap
    const xyz=position.array,n=normal.array
    xyz.set(rest);n.set(restN)
    if(cap)for(let i=0;i<rest.length;i+=3){
      const r=cap.r,z=rest[i+2]
      if(z<=.5)continue
      const x=r*rest[i],y=r*rest[i+1],lift=liftAt(cap,x,y)
      if(!lift)continue
      xyz[i+2]=z+lift/r
      const h=.025
      const nx=rest[i]/z-(liftAt(cap,x+h,y)-liftAt(cap,x-h,y))/(2*h)
      const ny=rest[i+1]/z-(liftAt(cap,x,y+h)-liftAt(cap,x,y-h))/(2*h)
      const iz=1/Math.sqrt(1+nx*nx+ny*ny)
      n[i]=nx*iz;n[i+1]=ny*iz;n[i+2]=iz
    }
    position.needsUpdate=normal.needsUpdate=true
  }
  return {geometry,update}
}
