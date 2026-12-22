// Distribute motion beyond the visible vermilion. The oral sphincter,
// cheek wall and short elevators share the drive but have different
// attachment depths. Units are artistic displacements in model mm.
import {tractionSide} from './traction.js'
const limit=(v,a,b)=>Math.max(a,Math.min(v,b))
function ramp(a,b,x){
  const u=limit((x-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
const bell=(v,r)=>Math.exp(-v*v/(r*r))
const cache=new WeakMap()
function bind(rest,layer){
  const deep=layer!=='skin',ids=[],weights=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],s=Math.sign(x),u=Math.abs(x),h=rest[i+1]+59.5,z=rest[i+2]
    if(u<5||u>=49||h<=-30||h>=29||z< -22)continue
    // Feather the field below the nasal vestibule, away from the hidden
    // oral seam and the handle itself. Deeper fibres pivot near bone.
    const tip=h+Math.max(0,20-u)*.68
    const front=deep?ramp(-20,5,z):ramp(-8,11,z+.48*(u-22))
    const shell=deep?1:ramp(2,9,Math.hypot(Math.max(0,u-21),h))
    const mask=front*shell*ramp(5,15,u)*ramp(49,31,u)*ramp(-30,-18,h)*ramp(16,6,tip)*ramp(6,16,u)
    if(!mask)continue
    const belt=bell(u-23,13.4)*bell(h,15)
    const high=bell(u-18-.28*h,9.5)*bell(h-10,10)
    const low=bell(u-15+.16*h,11)*bell(h+10,9.8)
    const wall=bell(u-28,13)*bell(h+1,17)
    ids.push(i)
    weights.push(s,mask*belt,mask*high,mask*low,mask*wall)
  }
  const link={ids:Uint32Array.from(ids),weights:Float32Array.from(weights)}
  cache.set(rest,link)
  return link
}
export function recruitMouth(p,rest,c,action,layer='skin'){
  const gain=limit(c.perioralMobility??1,0,2.1)
  if(!gain)return
  const advance=limit(((c.lipAdvance??0)+.65*(c.lipUpperZ??0)+.4*(c.lipLowerZ??0))/5,0,1.35)
  const press=limit((c.lipSeal??0)+.3*(c.rollUpper??0)+.3*(c.rollLower??0),-.5,1.4)
  const side=(sign,drive)=>{
    const suffix=sign<0?'L':'R'
    const {pull,lift}=tractionSide(c,sign)
    const up=limit(((c.lipUpperY??0)*.62+(c['lipUpper'+suffix]??0))/3,-1,1.4)
    const down=limit((-(c.lipLowerY??0)*.55-(c['lipLower'+suffix]??0))/3,-1,1.5)
    const high=up*limit(c.upperMobility??1,0,2)
    const low=down*limit(c.lowerMobility??1,0,2)
    const spread=drive.surface
    const raise=.72*drive.upper+.28*drive.lift
    return {
      pull:.85*spread+.15*pull-1.42*advance-.81*press,
      lift:1.04*spread+.17*lift+.23*(high-low),
      roll:.88*advance+.4*press+.18*raise,
      up:1.37*high+.52*raise,down:1.54*low+.37*drive.depressor,
      tension:.54*press+.79*advance-.54*spread
    }
  }
  const L=side(-1,action.left),R=side(1,action.right)
  if(!Object.values(L).some(Boolean)&&!Object.values(R).some(Boolean))return
  const {ids,weights:w}=cache.get(rest)??bind(rest,layer)
  for(let n=0,j=0;n<ids.length;n++,j+=5){
    const i=ids[n],s=w[j],belt=w[j+1],high=w[j+2],low=w[j+3],wall=w[j+4]
    const d=s<0?L:R
    p[i]+=gain*s*(belt*d.pull-.35*wall*d.tension)
    p[i+1]+=gain*(belt*d.lift+high*d.up-low*d.down)
    p[i+2]+=gain*(belt*d.roll+wall*.35*d.tension+.27*(high*d.up-low*d.down))
  }
}
