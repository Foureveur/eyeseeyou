// The wet edge travels under the upper central incisors. All coordinates
// are in the unplaced oral frame, after jaw motion, before placeMouth.
const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export function biteAmount(c){
  const gap=Math.max(c.jawOpen||0,c.mouthOpen||0,c.part||0,c.tongueOut||0)
  return Math.max(0,Math.min(1,c.lipBite||0))*smooth(.55,.05,gap)
}
export function incisorTips(groups,c){
  const tips=[]
  for(const g of groups){
    if(!g.mesh.name.startsWith('Upper medial incisor.'))continue
    const a=g.rest
    let j=0
    for(let i=3;i<a.length;i+=3)if(a[i+1]<a[j+1])j=i
    tips[a[j]<0?0:1]=a.slice(j,j+3)
  }
  // The head-only rig can also run without an atlas (no visible teeth).
  return [-1,1].map((s,k)=>tips[k]??[s*4.5,-62.12-6*c.masculine,21.37])
}
export function biteLip(p,rest,c,bank,tips,ring){
  const amount=biteAmount(c)
  if(!amount)return
  const close=smooth(.56,1,amount),tuck=smooth(.12,1,amount)
  const lift=smooth(0,.84,amount)
  const offsets=tips.map(([x,y,z],k)=>{
    const step=k===0?1:-1
    let a=3*ring[84],b=a
    for(let n=1;n<14;n++){
      b=3*ring[84+step*n]
      if(Math.abs(p[b])>=Math.abs(x))break
      a=b
    }
    const t=Math.max(0,Math.min(1,(x-p[a])/(p[b]-p[a]||1)))
    const at=i=>p[a+i]+t*(p[b+i]-p[a+i])
    return [lift*(y-at(1)-.18-1.42*(1-close)),tuck*(z-at(2)+.18)]
  })
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],u=Math.abs(x),h=rest[i+1]+59.5,z=rest[i+2]
    if(u>=21||h>16||h< -24||z<11)continue
    const face=smooth(11,21,z)*smooth(20,6,u)
    const upper=bank[i/3]?bank[i/3]===1:h>0
    if(upper){
      const high=lift*face*smooth(16,3,h)
      p[i+1]+=high*(2.45-.7*close)*smooth(16,6,u)
      p[i+2]+=.24*high
    }else{
      const t=smooth(-4,4,x),l=offsets[0],r=offsets[1]
      const pull=face*smooth(-20,-2,h)
      // Roll the outer belly in with the wet edge. Let the lip compress
      // vertically against its basal insertion instead of making a shelf.
      p[i+1]+=face*tuck*1.12*smooth(-17,-8,h)*smooth(-1,-6,h)
      p[i+1]+=pull*(l[0]+t*(r[0]-l[0]))
      p[i+2]+=pull*(l[1]+t*(r[1]-l[1]))*smooth(-15,-.5,h)
    }
  }
}
