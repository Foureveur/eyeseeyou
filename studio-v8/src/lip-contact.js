// Vertical lip contact. Project the two connected lip surfaces into the
// horizontal plane (x,z). Two points merely superposed in the camera cannot
// generate pressure unless their depth ranges overlap as well.
const scale=5, width=64*scale+1, depth=36*10+1
const column=x=>(x+32)*scale
const row=z=>(z-6)*10
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

function heights(p,faces,sign,field){
  field.fill(Infinity)
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2]
    const x=column(p[a]),z=row(p[a+2]),y=p[a+1]
    const bx=column(p[b]),bz=row(p[b+2]),cx=column(p[c]),cz=row(p[c+2])
    const dx=bx-x,dz=bz-z,ex=cx-x,ez=cz-z
    const det=dx*ez-ex*dz
    if(Math.abs(det)<1e-8)continue
    const l=Math.max(0,Math.ceil(Math.min(x,bx,cx))),r=Math.min(width-1,Math.floor(Math.max(x,bx,cx)))
    const f=Math.max(0,Math.ceil(Math.min(z,bz,cz))),t=Math.min(depth-1,Math.floor(Math.max(z,bz,cz)))
    const du=ez/det,dv=-dz/det,by=p[b+1]-y,cy=p[c+1]-y
    for(let j=f;j<=t;j++){
      let u=((l-x)*ez-(j-z)*ex)/det,v=((j-z)*dx-(l-x)*dz)/det
      for(let k=l+j*width,h=r+j*width;k<=h;k++,u+=du,v+=dv){
        if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)field[k]=Math.min(field[k],sign*(y+by*u+cy*v))
      }
    }
  }
}

export function lipContact(rest,tri,bank){
  const upper=[],lower=[],ids=[],falloff=[],pad=[]
  for(let k=0;k<bank.length;k++){
    const i=3*k
    if(!bank[k])continue
    const f=ramp(8,2.4,Math.abs(rest[i+1]+59.5))*ramp(19.3,17.4,Math.abs(rest[i]))
    if(f){
      ids.push(i)
      falloff.push(f)
      const h=Math.abs(rest[i+1]+59.5),x=Math.abs(rest[i])
      // A compressed lip displaces soft tissue into the dry vermilion.
      // Keep the wet margin and its return free of any added projection.
      const bulge=Math.sin(Math.PI*ramp(1.25,8,h))
      pad.push(bulge*ramp(19,10,x)*ramp(23,29,rest[i+2]+.024*x*x))
    }
  }
  for(let k=0;k<tri.length;k+=3){
    const a=tri[k],b=tri[k+1],c=tri[k+2]
    if(!bank[a]||bank[b]!==bank[a]||bank[c]!==bank[a]||Math.abs(rest[3*a+1]+59.5)>4.8)continue
    const list=bank[a]===1?upper:lower
    list.push(3*a,3*b,3*c)
  }
  const ceiling=new Float32Array(width*depth),floor=ceiling.slice()
  const pressure=new Float32Array(width),envelope=pressure.slice()
  const last=new Float32Array(ids.length*3).fill(NaN)
  // Contact stays identical while only gaze or lighting changes.
  function solve(p){
    let different=false
    for(let n=0;n<ids.length;n++){
      const i=ids[n]
      for(let j=0;j<3;j++){
        const k=3*n+j,v=p[i+j]
        if(v!==last[k])different=true
        last[k]=v
      }
    }
    if(!different)return
    heights(p,upper,1,ceiling)
    heights(p,lower,-1,floor)
    pressure.fill(0)
    for(let i=0;i<ceiling.length;i++){
      const overlap=-floor[i]-ceiling[i]
      if(overlap>-.14)pressure[i%width]=Math.max(pressure[i%width],overlap+.14)
    }
    // A broad support smooths the correction without averaging away peaks.
    // Soften the clearance continuously as the two lips separate.
    for(let k=0;k<width;k++){
      let d=0
      for(let i=Math.max(0,k-8);i<=Math.min(width-1,k+8);i++)
        d=Math.max(d,pressure[i]-.011*(i-k)**2)
      envelope[k]=d
    }
    for(let k=2;k<width-2;k++)
      pressure[k]=(envelope[k-2]+4*envelope[k-1]+6*envelope[k]+4*envelope[k+1]+envelope[k+2])/16
  }
  return (p,c)=>{
    solve(p)
    const seal=c.lipSeal||0
    const share=.46+.23*(c.lipBalance??0)
    for(let n=0;n<ids.length;n++){
      const i=ids[n],x=column(p[i]),k=Math.floor(x)
      if(k<0||k>=width-1)continue
      const load=pressure[k]+(pressure[k+1]-pressure[k])*(x-k)
      const d=load*falloff[n]
      // The response saturates under large opposing handle displacements.
      // No contact, no bulge. This is an approximate volume correction.
      if(seal&&load>0)p[i+2]+=seal*pad[n]*.44*load/(1+.24*load)
      p[i+1]+=d*(bank[i/3]>0?share:share-1)
    }
  }
}
