// The tear lake is part of the continuous HM08 eyelid skin. Transport
// its section coordinates on the actual lid rings, independent of gaze.
import {joinStrength} from './optics/conjunctiva.js'
const bell=x=>Math.exp(-x*x)
const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

export function makeMedialCanthus(data,sub){
  // The repeated seam of the loop lies opposite the medial attachment.
  const source=new Float32Array(data.positions.length)
  for(const rows of [data.left,data.right])rows.forEach((row,r)=>{
    row.forEach((vertex,j)=>{
      if(j>=14||j<3)source.set([r,j<3?j+28-21.55:j-21.55,1],3*vertex)
    })
  })
  const field=sub.apply(source),mask=new Float32Array(2*field.length/3)
  const ids=[],height=[],lobeHeight=[]
  for(let i=0,k=0;i<field.length;i+=3,k+=2){
    const support=field[i+2]
    if(support<.88)continue
    const r=field[i]/support,d=field[i+1]/support
    if(Math.abs(d)>6||r>6.45)continue
    mask[k]=r
    mask[k+1]=d
    if(r<=.6||r>=5.8||Math.abs(d)>=4.75)continue
    // A convex skin edge turns abruptly into wet tissue, then a soft
    // caruncle fills the hollow before returning beneath the globe.
    const sector=smooth(4.75,1,Math.abs(d))
    const entry=2.36+.19*d*d
    const edge=.21*bell((r-entry+.42)/1.15)
    const hollow=.065*bell((r-entry-.13)/.39)
    const lobe=1.36*bell((r-4.02)/1.23)*bell((d+.05)/1.82)
    const skin=.39*smooth(.5,2.7,r)*smooth(5.4,3.8,r)
    const end=smooth(.6,1.3,r)*smooth(5.8,4.7,r)
    const dz=sector*end*(skin+edge-hollow+lobe)
    ids.push(i)
    height.push(dz)
    // A small fleshy volume at the base of the reflected conjunctiva.
    // Its attachment and both visible margin curves stay exactly in place.
    lobeHeight.push(.17*end*sector*bell((r-4.46)/.48)*bell((d+.17)/1.14)*smooth(4,4.35,r))
  }
  function medial(eyes,p,c){
    if((c.subject==='cyclops'&&c.podSurface!=='tissue')||c.innerRim===0)return
    const input=Math.min(1.35,Math.max(0,c.innerRim??1))
    const value=input>.86?.86+(input-.86)/(1+1.6*(input-.86)):input
    // At closure, the upper and lower margins meet in front of the
    // return. Read the actual aperture, including independent squints.
    const weight=eyes.map(({s,upper,lower})=>{
      const a=s>0?upper[12]:upper[upper.length-13]
      const b=s>0?lower[12]:lower[lower.length-13]
      return value*smooth(1.,5.2,p[3*a+1]-p[3*b+1])
    })
    const join=joinStrength(c)
    for(let n=0;n<ids.length;n++){
      const i=ids[n]
      p[i+2]+=(height[n]+join*lobeHeight[n])*weight[p[i]>0?1:0]
    }
  }
  medial.mask=mask
  return medial
}
