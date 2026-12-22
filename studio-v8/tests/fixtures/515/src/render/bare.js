import {stamp} from '../cranial.js'
import {skullKeys,bySide} from '../config.js'

// Keep the CT mesh out of the installation's HTTP startup path. The
// standalone build inlines both lazy modules and needs no external files.
export function createSkullPlate(gl){
  const texture=gl.createTexture()
  gl.activeTexture(gl.TEXTURE11)
  gl.bindTexture(gl.TEXTURE_2D,texture)
  for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,name,gl.LINEAR)
  for(const name of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,name,gl.CLAMP_TO_EDGE)
  function clear(){
    gl.activeTexture(gl.TEXTURE11)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  }
  clear()
  let loading,modelData,geometry,atlasRenderer,canvas,atlas,meshKey,plateKey,failed=false
  function fail(error){
    failed=true
    clear()
    window.dispatchEvent(new CustomEvent('atlaserror',{detail:error}))
  }
  function update(c,view,width,height,sun){
    if(failed)return
    if(!geometry){
      loading??=Promise.all([import('../../bench/atlas-model.mjs'),import('../../bench/atlas-gl.mjs')])
        .then(([model,renderer])=>{
          modelData=model
          geometry=model.geometry
          atlasRenderer=renderer.atlasRenderer
          window.dispatchEvent(new Event('atlasready'))
        }).catch(fail)
      return
    }
    if(!modelData.available(c.baseId)){
      if(plateKey){clear();plateKey=null}
      if(loading!==c.baseId){
        loading=c.baseId
        modelData.prepareMesh(c.baseId).then(()=>window.dispatchEvent(new Event('atlasready'))).catch(fail)
      }
      return
    }
    const shape=stamp(c)+skullKeys.map(k=>c[k]).join('/')
    const key=[shape,...view,width,height,c.angle,c.elevation,c.globeRadius,
      c.level,c.levelR,c.globeDepth,c.globeDepthR,c.symmetry,c.asymmetry].join('/')
    if(key===plateKey)return
    try{
      if(!canvas){
        canvas=document.createElement('canvas')
        canvas.addEventListener('webglcontextlost',event=>event.preventDefault())
        canvas.addEventListener('webglcontextrestored',()=>{
          atlas=meshKey=plateKey=null
          window.dispatchEvent(new Event('atlasready'))
        })
      }
      atlas??=atlasRenderer(canvas,{plate:true})
      if(meshKey!==shape){
        atlas.upload(...geometry(c))
        meshKey=shape
      }
      // A plate is static between camera, light or anatomy edits. Cap the
      // second framebuffer on Retina displays independently of the eyes.
      const scale=Math.min(1,Math.sqrt(4.5e6/(width*height)))
      const w=Math.max(1,Math.round(scale*width)),h=Math.max(1,Math.round(scale*height))
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const eyes=[-1,1].map(s=>{
        const eye=bySide(c,s)
        const drift=c.symmetry==='natural'?.1*c.asymmetry*s:0
        return [s*c.distance/2,eye.join[2]+drift,-eye.globeDepth,c.globeRadius]
      })
      atlas.draw({view,eyes,light:sun})
      gl.activeTexture(gl.TEXTURE11)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
      try{
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
      }finally{gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)}
      plateKey=key
    }catch(error){fail(error)}
  }
  return {update}
}
