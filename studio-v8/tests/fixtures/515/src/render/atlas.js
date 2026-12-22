// The full geometry is loaded only for inspection. The installation
// samples the registered anterior envelope of the original CT triangles.
// Source, transformations and CC BY attribution in assets/skull/CREDITS.md.
import {base} from '../cranial.js'
import {headCurve,orbitSection} from './face.js'
import {defaults} from '../config.js'

export const nativeDistance=58.56
const references=new Map()
function reference(id){
  if(!references.has(id))references.set(id,{...defaults,distance:base(id).distance})
  return references.get(id)
}
const clamp=v=>Math.min(1,Math.max(0,v))
const ramp=v=>{const t=clamp(v);return t*t*(3-2*t)}
const bell=x=>Math.exp(-x*x)

// Vertical samples are in the shared world frame. They never follow a
// canthus, a blink or an edit to the aperture. X,Y and Z are in mm.
export function sampleScan(x,y,soft=false,id){
  const field=base(id).field
  if(Math.abs(x)>68+1e-9||Math.abs(y)>40+1e-9)return -54
  // Inverse scaling can land one ULP beyond the last measured sample.
  x=Math.max(-68,Math.min(68,x))
  y=Math.max(-40,Math.min(40,y))
  const i=Math.min(67,Math.floor(x)),j=Math.min(39,Math.floor(y))
  const a=2*((j+40)*137+i+68)+Number(soft),u=x-i,v=y-j
  const a0=field[a]*(1-u)+field[a+2]*u
  const a1=field[a+274]*(1-u)+field[a+276]*u
  return (a0*(1-v)+a1*v)/128
}

// Stretch each lateral wall about the orbital axis. This linear side
// segment has a closed-form inverse, so the sampled Z profile and the
// vertices in the OBJ are registered even after a width edit.
export function atlasX(x,c){
  const nativeDistance=base(c.baseId).distance,centre=.5*nativeDistance
  const u=Math.abs(x)
  return Math.sign(x)*(u<=centre?u*c.distance/nativeDistance:.5*c.distance+c.cranialWidth*(u-centre))
}
export function localX(x,c){
  const nativeDistance=base(c.baseId).distance,centre=.5*nativeDistance
  const u=Math.abs(x)
  return Math.sign(x)*(u<=.5*c.distance?u*nativeDistance/c.distance:centre+(u-.5*c.distance)/c.cranialWidth)
}
// Vertical stretch is local to the orbital band. A ray at a fixed world
// position maps to the same point when solving its inverse below.
function orbitalScale(x,c){
  const centre=.5*base(c.baseId).distance
  return 1+(c.orbitScale-1)*bell((Math.abs(x)-centre)/19)
}
export function atlasY(x,y,c){
  const u=Math.abs(y),t=orbitalScale(x,c)
  return Math.sign(y)*(Math.min(16,u)*t+Math.max(0,u-16)*(y>0?c.vaultHeight:1))
}
function localY(x,y,c){
  const u=Math.abs(y),t=orbitalScale(x,c),end=16*t
  return Math.sign(y)*(Math.min(end,u)/t+Math.max(0,u-end)/(y>0?c.vaultHeight:1))
}

// The atlas remains immutable. In art mode all deltas are relative to the
// native study. Apply the same mapping to the solid and to CT vertices.
export function warpColumn(nativeX,c){
  const neutral=reference(c.baseId),nativeDistance=neutral.distance
  const hybrid=c.boneBlend>0&&c.donorId!==c.baseId
  const half=c.distance*.5,offset=Math.abs(atlasX(nativeX,c))
  const x=offset-half,sx=Math.abs(nativeX)-nativeDistance*.5
  const root=1-ramp(offset/Math.max(4,Math.min(16,half-13.5)))
  const shape=headCurve(x,c)-headCurve(sx,neutral)
  const nose=offset<18?c.noseBridge:0
  return (y,z)=>{
    const fade=ramp((z+58)/47)*ramp((62-Math.abs(y))/29)
    const sagittal=z+Math.min(z+28,0)*(c.vaultDepth-1)
    const forehead=c.foreheadSlope*ramp((y-14)/41)*ramp((z+72)/63)
    if(!fade)return sagittal+forehead
    const width=.94+.09*ramp((5.75-y)/17)+.45*ramp((y-1)/14)
    const bridge=9*(nose*bell(offset/(c.noseWidth*width))*(1-ramp((offset-8)/10))-
      bell(nativeX/(neutral.noseWidth*width))*(1-ramp((Math.abs(nativeX)-8)/10)))
    const delta=shape+orbitSection(x,y,root,c)-orbitSection(sx,y,root,neutral)+bridge
    const brow=c.browProjection*bell((y-15-.08*x)/8)*bell(x/23)
    const transfer=hybrid?borrow(nativeX,localY(nativeX,y,c),c)*ramp((z+31)/27):0
    return sagittal+forehead+fade*(delta+brow+transfer)
  }
}

export function scanColumn(worldX,c){
  const x=localX(c.symmetry==='mirror'?-Math.abs(worldX):worldX,c)
  const warp=warpColumn(x,c)
  return (y,soft=false)=>{
    const h=localY(x,y,c)
    let z=sampleScan(x,h,soft,c.baseId)
    // The mirror tool uses the left support on both sides. The CT source
    // and the independent sculpting modes retain anatomical asymmetry.
    return warp(y,z)
  }
}

// Correspondence in the orbital coordinate frame. Preserve the midline,
// the axis of each orbit and lateral distances to the temporal wall.
function relativeX(x,from,to){
  const a=base(from).distance*.5,b=base(to).distance*.5
  return Math.sign(x)*(Math.abs(x)<a?Math.abs(x)*b/a:Math.abs(x)-a+b)
}
function borrow(x,y,c){
  const lateral=Math.abs(x)-base(c.baseId).distance*.5
  const shape=c.boneZone
  const weight=shape==='brow'?bell((y-15-.085*lateral)/7.8)*bell(lateral/20):
    shape==='cheek'?bell((y+13-.18*lateral)/8.8)*bell((lateral-8)/15):
    shape==='nose'?bell(x/9)*bell((y-3)/16):
    shape==='orbit'?bell(((lateral/17)**2+(y/13)**2-1)/.82):1
  const coverage=ramp((64-Math.abs(x))/10)*ramp((34-Math.abs(y))/8)
  if(!coverage||weight<1e-6)return 0
  const u=relativeX(x,c.baseId,c.donorId)
  const dz=sampleScan(u,y,true,c.donorId)-sampleScan(x,y,true,c.baseId)
  return 7*Math.tanh(dz/7)*weight*c.boneBlend*coverage
}

// Fit the soft padding to the registered anatomy, retaining the hand
// sculpted eyelid on top. Never project the sharp edge of a cavity.
export function tissueShift(worldX,c){
  if(c.baseId==='female'&&!c.boneBlend)return ()=>0
  const X=localX(c.symmetry==='mirror'?-Math.abs(worldX):worldX,c)
  const target=relativeX(X,c.baseId,'female')
  const cover=ramp((64-Math.abs(X))/11)
  return y=>{
    const h=localY(X,y,c)
    const dz=sampleScan(X,h,true,c.baseId)-sampleScan(target,h,true,'female')
    const mix=c.boneBlend&&c.donorId!==c.baseId?borrow(X,h,c):0
    return cover*ramp((33-Math.abs(h))/8)*3.1*Math.tanh((dz+mix)/5.5)
  }
}
