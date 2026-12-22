// Short elastic sheets across the canthi and lower lids. The solver's
// compression axis follows the vertical fibres, the other axis follows
// the lid contour. Geometry is in local lid coordinates, in millimetres.
import {elasticSheet} from './sheet.js'
import {flank,nx} from './solid.js'

const across=25,along=17,span=17.4,step=span/(across-1)
// First six tiles are the canthi and lower lids. The next six cover the
// upper lid, forehead and cheek. The last two scanlines store the large
// movements of the crease, even when fine surface folds are disabled.
export const foldWidth=along,foldHeight=12*across+2
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const ramp=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
const last=nx-1-flank
const heights=[9,6.6,7.2,6.2,9,7.8]
const seeds=[349,185,770,428,73,203]

function region(zone,seed){
  const sheet=elasticSheet(seed,{columns:across,rows:along,steps:26,rowSpacing:1.04,insertion:zone===3?.125:0})
  const edges=new Float64Array(8*along),previous=new Float64Array(edges.length)
  let signature=''
  function update(samples,c,data,slot){
    for(let j=1;j<along-1;j++){
      const q=j/(along-1),k=8*j
      const index=zone>=2?flank+1+j:zone===1?flank+1:last-1
      const [up,down,blink,compress,forehead,cheek]=samples[index]
      const other=samples[zone>=2?index:zone===1?index+1:index-1]
      const lift=.56*up+.44*other[0],drop=.56*down+.44*other[1]
      // These transfer ratios set the character, not a medical calibration.
      const support=zone>=2?ramp(q/.29)*ramp((1-q)/.26):
        ramp(q/.34)*ramp((1-q)/.70)
      let amount,share
      if(zone===3){
        amount=clamp(.325+.22*compress,0,.79)
        share=.08
      }else if(zone===4){
        amount=Math.min(.86,.61*forehead)
        share=.32
      }else if(zone===5){
        amount=Math.min(.79,1.66*cheek)
        share=.46
      }else{
        const squeeze=clamp(3.1*lift+(zone===2?.08:.96)*drop,0,1)
        const preload=zone===0?.245:zone===1?.204:.14
        amount=preload+.52*squeeze+(zone===2?.06:.095)*blink
        share=zone===2?.22:clamp(.34+.44*lift-.30*drop,.18,.66)
      }
      amount*=support
      // Quantise the input, never a delta against the last pose. The
      // neutral shape must be independent of the previous blink.
      const a=Math.round(2000*amount*(1+share))/2000
      const b=-Math.round(2000*amount*(1-share))/2000
      edges[k]=a;edges[k+2]=a*.48
      edges[k+4]=b;edges[k+6]=b*.48
    }
    const key=c.skinTension+'/'+c.tissueDepth
    if(signature===key&&previous.every((p,i)=>p===edges[i]))return false
    previous.set(edges);signature=key
    sheet.solve(edges,span,c.skinTension,clamp(c.tissueDepth,.55,1.6))
    // Invert the deformed rows before the GPU's cubic reconstruction.
    // R = height, G = inverse material shift, B = local concavity.
    const scale=heights[zone]/span,{u,w}=sheet
    for(let j=0;j<along;j++){
      const first=across*j
      let i=0
      for(let y=0;y<across;y++){
        while(i<across-2&&(i+1)*step+u[first+i+1]<y*step)i++
        const n=first+i
        const t=clamp(((y-i)*step-u[n])/Math.max(.02,step+u[n+1]-u[n]),0,1)
        const d=4*((slot*across+y)*along+j)
        const taper=ramp(y/6)*ramp((across-1-y)/6)
        data[d]=taper*scale*(w[n]+t*(w[n+1]-w[n]))
        data[d+1]=taper*scale*((i+t-y)*step)
      }
    }
    for(let y=2;y<across-2;y++)for(let j=0;j<along;j++){
      const d=4*((slot*across+y)*along+j)
      data[d+2]=Math.max(0,Math.min(data[d-8*along],data[d+8*along])-data[d])
    }
    return true
  }
  return {update}
}

export function createPeriocular(){
  const data=new Float32Array(4*foldWidth*foldHeight)
  const cache=new Map()
  let lastMirror
  function update(lids,c,L,R){
    const mirror=c.symmetry==='mirror'
    let changed=false
    if(mirror!==lastMirror){cache.clear();lastMirror=mirror}
    for(let eye=0;eye<2;eye++){
      const samples=lids[2*eye].strain
      const gains=eye?R:L
      for(let j=0;j<along;j++){
        const d=4*((12*across+eye)*along+j)
        const [, , ,compression, ,cheek,shift,descent]=samples[flank+1+j]
        const strength=clamp(1+.31*compression,.1,1.46)
        const drive=[shift,strength,descent,cheek]
        for(let i=0;i<4;i++){
          const x=Math.fround(drive[i])
          if(data[d+i]!==x){data[d+i]=x;changed=true}
        }
      }
      if(!c.skinWrinkles)continue
      for(let zone=0;zone<6;zone++){
        const slot=eye*3+zone+(zone>=3?3:0)
        if(!(zone>=3?gains.facial:gains.wrinkles)[zone%3])continue
        if(!cache.has(slot))cache.set(slot,region(zone,seeds[zone]+(mirror?0:eye*41)))
        changed=cache.get(slot).update(samples,c,data,slot)||changed
      }
    }
    return changed
  }
  return {data,update}
}
