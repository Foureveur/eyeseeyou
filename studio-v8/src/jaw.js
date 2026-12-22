import {biteAmount} from './lip-bite.js'
// Coordinates are in millimetres. The pivot joins the two upper posterior
// condylar clusters of the registered mandible. Both morphs share the same
// x-axis. The small forward glide starts with the rotation.
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
// A smile can bare both rows of teeth with almost no jaw rotation.
// Only cancel the automatic opening. A manual jaw command always wins.
export function smileOcclusion(c){
  const tone=key=>{
    const clip=c.smileTracks?.[key]
    const gain=key==='left'?c.smileLeft:c.smileRight
    return ramp(.08,.98,(clip?.smile??c.smile??0)*(gain??1))
  }
  return .92*Math.min(1,Math.max(0,c.smileClose??0))*.5*(tone('left')+tone('right'))
}
export function jawPose(c){
  const m=c.masculine??0
  const auto=(1-smileOcclusion(c))*(c.jawFollow??1)*(.048*(c.part??0)+.058*(c.mouthOpen??0))
  const angle=Math.min(.165,auto+.024*biteAmount(c)+.142*(c.jawOpen??0))
  const slide=(c.jawSlide??1)*angle*(7+38*angle)
  return {angle,py:-19.14-.88*m,pz:-58.62-5.56*m,dy:-.38*slide,dz:slide,
    sin:Math.sin(angle),cos:Math.cos(angle)-1}
}
export function moveJaw(p,i,weight,j){
  const y=p[i+1]-j.py,z=p[i+2]-j.pz
  p[i+1]+=weight*(j.cos*y-j.sin*z+j.dy)
  p[i+2]+=weight*(j.sin*y+j.cos*z+j.dz)
}

// At the lip seam projected height alone would also move the upper lip.
// Use the actual lower bank of the mouth in this region. Blend back into
// a wide influence reaching the chin, cheeks and mandibular angles.
const skins=new WeakMap()
function bindSkin(rest,banks){
  const ids=[],weights=[],corner=[]
  for(let i=0;i<rest.length;i+=3){
    const u=Math.abs(rest[i]),y=rest[i+1],z=rest[i+2]
    if(y>-29||u>66||z<-69)continue
    const front=ramp(-66,-20,z)*ramp(65,49,u)
    const neck=ramp(-57,-6,z)*(1-ramp(-85,-106,y)*(1-ramp(-34,-5,z)))
    const width=ramp(9,43,u)
    const anchor=ramp(-48+width*17,-80+width*5,y)
    const full=front*anchor*(1-ramp(-86,-103,y)*(1-neck))
    const local=ramp(20,8,u)*ramp(-44,-54,y)*ramp(-77,-66,y)*ramp(4,17,z)
    const bank=banks[i/3]
    const carry=bank===-1?.81-.25*ramp(0,15,u):bank===1?0:.77*ramp(-56,-65,y)
    const weight=full*(1-local)+carry*local
    if(weight>0){
      ids.push(i);weights.push(weight)
      // Broad transition across both lip banks, falling to zero at
      // the lower central lip, where the mandible should still carry it.
      const support=Math.exp(-(((u-22)/12.6)**2+((y+60)/13.5)**2))
      corner.push(support*ramp(5,17,u)*ramp(2,14,z))
    }
  }
  const skin={ids:Uint32Array.from(ids),weights:Float32Array.from(weights),corner:Float32Array.from(corner)}
  skins.set(rest,skin)
  return skin
}
export function articulateSkin(p,rest,c,banks,action){
  const j=jawPose(c)
  if(!j.angle)return
  const {ids,weights,corner}=skins.get(rest)??bindSkin(rest,banks)
  for(let k=0;k<ids.length;k++){
    const i=ids[k]
    const lift=(rest[i]<0?action?.left:action?.right)?.suspension??0
    moveJaw(p,i,weights[k]*Math.max(0,1-1.10*corner[k]*lift),j)
  }
}

// Fixed portions of the masseter and connective tissues stay on the
// zygomatic arch. Soft tissue below the lip follows only part of the arc.
export function jawWeights(name,base){
  let weight
  if(/Mentalis|Depressor labii inferioris|Depressor anguli oris/i.test(name))
    weight=(x,y)=>.45+.53*ramp(-53,-78,y)
  else if(/masseter|medial pterygoid/i.test(name))weight=(x,y)=>ramp(-24,-66,y)
  else if(/lateral pterygoid/i.test(name))weight=(x,y,z)=>ramp(-35,-54,z)
  else if(/temporalis muscle/i.test(name))weight=(x,y,z)=>ramp(-14,-38,y)*ramp(-65,-25,z)
  else if(/orbicularis oris/i.test(name))
    weight=(x,y)=>ramp(-55,-66,y)*(.77+.21*ramp(-67,-79,y))*(1-.5*ramp(14,26,Math.abs(x)))
  else if(/risorius|zygomaticus major/i.test(name))weight=(x,y)=>.32*ramp(-35,-67,y)
  if(!weight)return null
  const w=new Float32Array(base.length/3)
  for(let i=0;i<w.length;i++)w[i]=weight(base[3*i],base[3*i+1],base[3*i+2])
  return w
}
