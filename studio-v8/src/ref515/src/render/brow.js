import {headCurve,orbitSection} from './face.js'
import {scanColumn,tissueShift} from './atlas.js'
import {keyFor,tangents} from '../config.js'

// Local X goes from nose to temple. Reference positions are fixed on
// the orbit, independent of changes to the canthi, gaze and eyelid.
export const headX=-13.5,tailX=15.5
const sq=x=>x*x
const bell=x=>Math.exp(-x*x)
const ease=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}

// Pack coefficients once for both the section viewer and the skin shader.
// The 0.133 mm offset preserves the vertex of the original parabola.
export function browProfile(c,s){
  const read=k=>c[keyFor(c,k,s)]
  const v=c.symmetry==='natural'?s*c.asymmetry:0
  const cy=read('level')+.1*v
  const peak=read('browPeak'),height=read('browHeight')+.133+.35*v
  const arch=read('browArch')/sq(14.15),breadth=read('browBreadth')
  const head=read('browHead'),tail=read('browTail'),pad=read('browPad')
  const slopes=tangents.map(read)
  return {
    slopes,
    arc:[peak,height,arch,breadth],ends:[head,tail,pad,read('browHair')],
    column(x){
      const t=x/14.15
      // Continue the curve smoothly beyond the editable endpoints.
      // An unbounded parabola would run down the side of the nose.
      const over=x-Math.max(headX,Math.min(tailX,x))
      const d=x-over+over/Math.sqrt(1+sq(over/4))-peak
      // Measure medial distances from the centre of the face. Both
      // orbits meet the same bridge even with independent lid heights.
      const offset=x+c.distance/2
      const root=1-ease(Math.abs(offset)/Math.max(4,Math.min(16,c.distance/2+headX)))
      // Hermite tangent offsets leave each landmark in place. The
      // value and first derivative are shared with the skin shader.
      let browY=height-arch*d*d+(d<0?head*ease(-d/(peak-headX)):tail*ease(d/(tailX-peak)))
      if(slopes.some(Boolean)){
        const len=d<0?peak-headX:tailX-peak
        const u=(d<0?1:0)+d/len
        if(u>0&&u<1)browY+=len*u*(1-u)*((1-u)*slopes[d<0?0:2]-u*slopes[d<0?1:3])
      }
      const y=browY+(11.7-cy-browY)*root
      const gain=9.05*bell((t+.08)/1.32)*(1-root)
      const curve=headCurve(x,c)
      const skull=c.globeRadius-4.34-1.16*t-.41*t*t
      // Above the brow the forehead recedes slowly. Its height, slope
      // and curvature match the orbital slope at the crest (skin.glsl).
      const relief=h=>{
        const d=(h-y)/breadth
        return gain*pad*Math.exp(-d*d/(1+2.55*sq(Math.max(0,d))))
      }
      // The glabella broadens into the forehead. Just below it the
      // root dips before the ridge projects forward toward the cheeks.
      // Keep these coefficients in step with faceBase in skin.glsl.
      const tissue=h=>{
        const eye=skull+3.16*bell((h+14.2-1.6*t)/6.9)*bell((t-.19)/1.26)
        const surface=curve+orbitSection(x,h,root,c)
        if(Math.abs(offset)>=18)return eye+relief(h)+surface
        const Y=h+cy,shaft=ease((5.75-Y)/17),forehead=ease((Y-1)/14)
        const z=c.globeRadius-3.63+5.68*forehead
        const rise=6.2+5.2*shaft-3.65*forehead-1.02*bell((Y-4.4)/3.7)
        const width=c.noseWidth*(.94+.09*shaft+.45*forehead)
        const nose=c.noseBridge*rise*bell(offset/width)
        return surface+eye+(z-eye)*root+relief(h)+nose*(1-ease((Math.abs(offset)-8)/10))
      }
      // Rigid skull and a broader attachment measured on the CT surface.
      // No inferred orbital walls are drawn through the deep cavities.
      const scan=scanColumn(s*offset,c),shift=tissueShift(s*offset,c)
      const sampled=(h,soft)=>scan(h+cy,soft)
      const bone=h=>{
        const z=sampled(h,false)
        return z< -35?null:z
      }
      const cushion=h=>2.24+(1-root)*(.74*bell((h-y)/5)+
          1.65*bell((h+12-c.cheekHeight)/7)+.62*ease((x-9)/12))
      // Below the nasal bones the CT opening recedes abruptly. Carry the
      // *soft tissue only* over that opening, from a section above the
      // rim. The bone contact and cross-section still use the raw scan.
      const supportWidth=Math.max(2.5,c.noseWidth*1.6)
      const bridge=bell(offset/supportWidth)
      const origin=sampled(-4-cy,true)
      const depth=h=>{
        const soft=tissue(h)+shift(h+cy)
        const Y=h+cy,run=Math.max(0,-Y-2)
        const skin=sampled(h,true)
        const continuation=origin+(.56*bridge+.12)*(run-2)
        const weight=ease(run/4)*ease((16-Math.abs(offset))/7)
        const floor=skin+weight*(continuation-skin)+cushion(h)
        // The soft envelope can bridge low bone. A rounded lower limit
        // keeps the nasal ridge and the superior orbital margins legible.
        return .5*(soft+floor+Math.hypot(soft-floor,1.8))
      }
      // Rest material fills the space between the envelope and the broad
      // attachment, and continues as a mobile sheet across the aperture.
      const clearance=h=>cushion(h)+Math.max(0,4-sampled(h,true))*.24
      return {y,gain,depth,root,bone,clearance}
    }
  }
}

export function browAt(x,c,s){
  const {y,depth}=browProfile(c,s).column(x)
  return {y,z:depth(y)}
}
