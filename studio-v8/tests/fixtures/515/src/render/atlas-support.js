import {stamp as boneStamp} from '../cranial.js'
import {browKeys} from '../config.js'

// Static per morphology. One half-float in mm per sample. Half-float
// interpolation is core WebGL2 and enables a 4-tap bicubic reconstruction.
const w=69,h=57
export function createAtlasSupport(gl){
  gl.activeTexture(gl.TEXTURE12)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R16F,w,2*h)
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR)
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
  const data=new Float32Array(w*h*2)
  let previous
  function update(c,left,right){
    const stamp=[boneStamp(c),c.symmetry,c.distance,c.asymmetry,c.globeRadius,c.level,c.levelR,
      c.faceCurve,c.templeDepth,c.templeStart,c.orbitalRim,c.cheekVolume,c.cheekHeight,
      c.cranialWidth,c.vaultHeight,c.vaultDepth,c.foreheadSlope,c.browProjection,c.orbitScale,
      c.noseBridge,c.noseWidth,...browKeys.flatMap(k=>[c[k],c[k+'R']])].join('/')
    if(stamp===previous)return
    for(const [side,profile] of [left,right].entries())for(let x=0;x<w;x++){
      const column=profile.column(x-34)
      for(let y=0;y<h;y++)data[(side*h+y)*w+x]=column.depth(y-28)
    }
    gl.activeTexture(gl.TEXTURE12)
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h*2,gl.RED,gl.FLOAT,data)
    previous=stamp
  }
  return {update,bytes:2*data.length}
}
