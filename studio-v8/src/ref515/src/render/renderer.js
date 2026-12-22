import {createFibreView} from './fibres-view.js'
import {createAtlasSupport} from './atlas-support.js'
import {createSkullPlate} from './bare.js'
import {createPeriocular,foldWidth,foldHeight} from './periocular.js'
import {createVolume} from './volume.js'
import {createGlabella,cols as browCols,rows as browRows} from './glabella.js'
import {volumeRows,volumeColumns} from './project.js'
import {createMembrane,columns,rows} from './membrane.js'
import {contourCache,samples} from './contour.js'
import {distanceMap} from '../drawing.js'
import {bySide,choices} from '../config.js'
import {pupilUniforms} from '../pupils.js'
import {browProfile} from './brow.js'
import { brows, lashes, vessels } from './follicles.js'

const shader = async name => {
  const response = await fetch(new URL(name+'.glsl', import.meta.url))
  if (!response.ok) throw Error('Shader introuvable · '+name)
  return response.text()
}
const image = async name => {
  const img = new Image()
  img.src = new URL('../../assets/'+name+'.webp', import.meta.url)
  await img.decode()
  return img
}

function pipeline(gl, vertex, fragment) {
  function compile(kind, code) {
    const obj=gl.createShader(kind)
    gl.shaderSource(obj, '#version 300 es\n'+code)
    gl.compileShader(obj)
    if(!gl.getShaderParameter(obj, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(obj))
    return obj
  }
  const prog=gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const obj=compile(type,code)
    gl.attachShader(prog,obj); gl.deleteShader(obj)
  }
  gl.linkProgram(prog)
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog))
  const handles={}
  for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){
    const {name,type}=gl.getActiveUniform(prog,i)
    const loc=gl.getUniformLocation(prog,name)
    const fn=({[gl.FLOAT]:'uniform1f',[gl.SAMPLER_2D]:'uniform1i',[gl.BOOL]:'uniform1i',
      [gl.FLOAT_VEC2]:'uniform2fv',[gl.FLOAT_VEC3]:'uniform3fv',[gl.FLOAT_VEC4]:'uniform4fv'})[type]
    handles[name]=gl[fn].bind(gl,loc)
  }
  return (params) => {
    gl.useProgram(prog)
    for (const key in handles) handles[key](params[key])
  }
}

export function viewport(w,h,c) {
  const span=Math.max(109,44*w/h)/c.zoom
  return [span,span*h/w, c.focus*c.distance/2+c.panX,c.panY]
}

export async function makeRenderer(canvas,deformBrow=null) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false})
  if(!gl) throw Error('WebGL 2 indisponible. Vérifiez l’accélération graphique du navigateur.')
  const [shape,vs,skin,pupil,globe,main,hair,hairFrag,oldShape,oldSkin,oldGlobe,oldMain,oldHair,iris,dermis]=await Promise.all([
    ...['shape','field.vert','skin','pupil','globe','main.frag','lash.vert','lash.frag',
      'legacy-shape','legacy-skin','legacy-globe','legacy-main.frag','legacy-lash.vert'].map(shader),image('iris'),image('skin')])
  const source=(deformBrow?'#define BROW_MOTION 1\n':'')+shape+skin+pupil+globe+main
  const current={field:pipeline(gl,shape+vs,'#define WIDE 1\n'+source),
    fringe:pipeline(gl,shape+hair,shape+hairFrag)}
  let classic,macroField
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  let data=lashes(), counts='154/83'
  const roots=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,roots)
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  for(const i of [0,1]){
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16)
    gl.vertexAttribDivisor(i,1)
  }
  gl.bindVertexArray(null)
  const maps=[iris,dermis,vessels(),null]
  let textureBytes=0, cameraVersion=-1
  function upload(bitmap, dynamic) {
    if(bitmap) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  maps.forEach((bitmap,i)=>{
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,i===1?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE)
    upload(bitmap,i===3)
    if(bitmap) textureBytes+=bitmap.width*bitmap.height*4*4/3
  })
  let lastDrawing
  gl.activeTexture(gl.TEXTURE4)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([255]))
  const profiles=contourCache()
  gl.activeTexture(gl.TEXTURE5)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,samples,3)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  textureBytes+=samples*48
  // A sculpting preview must not consume a suspended blink.
  let live,preview,uploaded,volumeMode
  gl.activeTexture(gl.TEXTURE6)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RG32F,columns,rows)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.activeTexture(gl.TEXTURE7)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,volumeColumns,2*volumeRows)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  textureBytes+=columns*rows*8+volumeColumns*volumeRows*32
  const fibres=brows()
  gl.activeTexture(gl.TEXTURE8)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,fibres)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
  textureBytes+=fibres.width*fibres.height*4/3
  const folds=createPeriocular()
  const support=createAtlasSupport(gl)
  textureBytes+=support.bytes
  const plate=createSkullPlate(gl)
  gl.activeTexture(gl.TEXTURE10)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,foldWidth,foldHeight,0,gl.RGBA,gl.FLOAT,folds.data)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  textureBytes+=folds.data.byteLength
  const glabella=deformBrow?createGlabella():null
  if(glabella){
    gl.activeTexture(gl.TEXTURE9)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,browCols,browRows,0,gl.RGBA,gl.FLOAT,null)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    textureBytes+=glabella.data.byteLength
  }
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
  const maxSize=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
  const eye=e=>[e.x,e.y,e.pupil,e.blink]
  const stats={textureMiB:+(textureBytes/1048576).toFixed(2), draws:0}
  let drawFibres
  const newVolume=()=>createVolume(deformBrow)
  function render(frame,c,scale,cam){
    if(c.legacy&&!classic)classic={field:pipeline(gl,oldShape+vs,oldShape+oldSkin+oldGlobe+oldMain),
      fringe:pipeline(gl,oldShape+oldHair,oldShape+hairFrag)}
    const {fringe}=c.legacy?classic:current
    const bare=!!c.bareSkull&&!c.legacy
    const nextCounts=c.upperCount+'/'+c.lowerCount
    if(!bare&&counts!==nextCounts){
      data=lashes(c.upperCount,c.lowerCount)
      gl.bindBuffer(gl.ARRAY_BUFFER,roots)
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
      counts=nextCounts
    }
    const W=canvas.clientWidth,H=canvas.clientHeight
    const ratio=Math.min(scale,maxSize/Math.max(W,H),Math.sqrt(10000000/Math.max(1,W*H)))
    const w=Math.max(1,Math.round(W*ratio)), h=Math.max(1,Math.round(H*ratio))
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h)
    const low=c.quality==='eco'||(c.quality==='auto'&&ratio<.87)
    const steps=low?8:c.quality==='max'?20:14
    const {left:l,right:r}=frame
    if((c.pupilShape==='custom'||c.pupilOther==='custom')&&lastDrawing!==c.drawing){
      gl.activeTexture(gl.TEXTURE4)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,distanceMap(c.drawing))
      lastDrawing=c.drawing
    }
    const reflection=c.reflection&&c.videoMix>0&&c.videoPower>0&&cam?.reflection
    if(reflection && cameraVersion!==cam.version) {
      gl.activeTexture(gl.TEXTURE3)
      upload(reflection,true)
      cameraVersion=cam.version
    } else if(!reflection && cameraVersion!==-1) {
      gl.activeTexture(gl.TEXTURE3);upload(null,true);cameraVersion=-1
    }
    const a=c.angle*Math.PI/180, b=c.elevation*Math.PI/180
    const L=bySide(c,-1),R=bySide(c,1)
    const browL=browProfile(c,-1),browR=browProfile(c,1)
    if(!c.legacy)support.update(c,browL,browR)
    const profile=profiles(c)
    if(profile.changed){
      gl.activeTexture(gl.TEXTURE5)
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,samples,3,gl.RGBA,gl.FLOAT,profile.data)
    }
    const contact=c.skinContact&&!c.legacy&&!bare
    const volumetric=contact&&c.volumetric
    if(volumeMode!==volumetric){
      live=preview=uploaded=null
      volumeMode=volumetric
    }
    let membrane
    if(contact){
      const create=volumetric?newVolume:createMembrane
      membrane=frame.state==='sculpture'?(preview??=create()):(live??=create())
      if(membrane.update(frame,c)||uploaded!==membrane){
        gl.activeTexture(volumetric?gl.TEXTURE7:gl.TEXTURE6)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,volumetric?volumeColumns:columns,volumetric?2*volumeRows:rows,
          volumetric?gl.RGBA:gl.RG,gl.FLOAT,membrane.data)
        uploaded=membrane
      }
    }else live=preview=uploaded=null
    if(volumetric&&folds.update(membrane.lids,c,L,R)){
      gl.activeTexture(gl.TEXTURE10)
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,foldWidth,foldHeight,gl.RGBA,gl.FLOAT,folds.data)
    }
    if(glabella&&volumetric&&glabella.update(membrane.lids,c.distance,c)&&glabella.active){
      gl.activeTexture(gl.TEXTURE9)
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,browCols,browRows,gl.RGBA,gl.FLOAT,glabella.data)
    }
    const relief=volumetric&&glabella?.active?(c.glabellaGain??1):0
    if(glabella){
      stats.compression=volumetric?glabella.strain:0
      stats.convergence=volumetric?glabella.shortening:0
      stats.furrow=glabella.depth*relief
      stats.bulge=glabella.peak*relief
    }
    const fibres=volumetric&&c.muscles&&c.diagnostic==='fibres'
    const diagnostic=bare||(!fibres&&c.diagnostic==='fibres')?0:Object.keys(choices.diagnostic).indexOf(c.diagnostic)
    const view=viewport(w,h,c),sun=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(b)*Math.cos(a)]
    if(bare)plate.update(c,view,w,h,sun)
    const macro=viewport(W,H,c)[0]<65||diagnostic>0
    const field=c.legacy?classic.field:macro?(macroField??=pipeline(gl,shape+vs,source)):current.field
    const showLashes=!bare&&c.lashes&&(diagnostic===0||c.legacy)&&data.length>0&&c.length>0
    const params={
      ...pupilUniforms(c,frame),diagnostic,inspectSkin:+!!c.inspectSkin,softness:c.softness,asym:c.symmetry==='natural'?c.asymmetry:0,
      bareSkull:+bare,skullPlate:11,supportMap:12,
      skinContact:+contact,skinTension:c.skinTension,volumetric:+volumetric,membraneMap:volumetric?7:6,foldDrag:membrane?.drag??[0,0],
      skullForm:[c.templeStart,c.orbitalRim,c.cheekHeight],
      faceForm:[c.faceCurve,c.templeDepth,c.cheekVolume,c.faceReveal],
      profileMap:5,axisL:profile.left,axisR:profile.right,socketShade:c.socketShade,
      canthus:[...L.canthus,...R.canthus],tipOffsets:membrane?.tips??[0,0,0,0],
      globeDepth:[L.globeDepth,R.globeDepth],
      browSlopeL:browL.slopes,browSlopeR:browR.slopes,
      browMap:8,browArcL:browL.arc,browArcR:browR.arc,browEndsL:browL.ends,browEndsR:browR.ends,
      shapeL:L.shape, shapeR:R.shape, archL:L.arch,archR:R.arch, joinL:L.join,joinR:R.join,
      lowerL:L.under,lowerR:R.under,closedDome:c.closedDome,upperSoftness:c.upperSoftness,
      foldL:L.fold,foldR:R.fold, sphere:[c.globeRadius,c.corneaRadius,c.apex,c.ior],
      melanin:c.melanin,optics:[c.irisDepth,c.limbus,c.saturation,c.roughness],whiteEye:[c.sclera,c.scleraTone,c.shadowGain,0],
      tearParams:[c.caruncle,c.tearWidth,c.tearSpec,c.filmGain],
      lowerFan:c.lowerFan,
      lashParams:[c.curl,c.spread,c.lowerLength,c.lashWidth],
      nose:[c.noseWidth,c.showNose?c.noseReveal:0],
      browMotion:[l.brow?.weight??0,r.brow?.weight??0],glabellaMap:9,glabellaGain:relief,
      foldMap:10,wrinklesL:L.wrinkles,wrinklesR:R.wrinkles,facialL:L.facial,facialR:R.facial,
      orbit:[c.wrapGlobe,c.noseBridge,c.skinWrinkles],
      complexion:[c.skinRough,c.skinSpec,c.skinFlush,c.skinScatter],
      upperShade:[c.creaseOcclusion,c.foldCast,c.lidCast,c.penumbra],
      windowLight:[c.windowPower,c.windowW,c.windowH,c.windowAngle*Math.PI/180],returnLight:c.bounce,
      roomView:[c.videoSize,c.videoX,c.videoY,c.videoMix],
      roomTone:[c.videoContrast,c.videoColor,2**c.videoEv,c.videoBlur],
      roomLens:[c.videoPower,c.videoWarp,c.videoStereo,0],
      size:[w,h], view, lookL:eye(l), lookR:eye(r),
      lids:[l.upper,l.lower,r.upper,r.lower], anatomy:[c.distance/2,c.opening,c.tilt,c.radius],
      finish:[c.skin?c.skinGain:0,c.pores,c.tear,c.length], grade:[2**c.ev,c.warmth,c.glints,c.iris],
      sun,
      layers:[c.relief,+c.refraction,c.veins,+c.shadows],
      environment:({window:0,sky:1,spot:2})[c.environment],
      irisMap:0, skinMap:1, veinsMap:2, roomMap:3, customMap:4,room:+!!reflection, film:frame.wetness,
      steps,breath:bare?0:frame.breath,time:c.grain?frame.time%3000:0,detail:low?0:1
    }
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
    field(params)
    gl.drawArrays(gl.TRIANGLES,0,3)
    if(showLashes){
      gl.enable(gl.BLEND)
      gl.bindVertexArray(vao)
      if(c.shadows&&!low) {
        params.shadow=1
        fringe(params)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(steps+1),data.length/8)
      }
      params.shadow=0
      fringe(params)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(steps+1),data.length/8)
    }
    if(fibres){
      drawFibres??=createFibreView(gl)
      const drift=frame.breath*.091,asym=.1*params.asym
      drawFibres(membrane.lids,view,[[-c.distance/2,L.join[2]-asym+drift],[c.distance/2,R.join[2]+asym+drift]])
    }
    Object.assign(stats,{width:w,height:h,scale:ratio,draws:1+Number(fibres)+Number(showLashes)+Number(showLashes&&c.shadows&&!low),strands:showLashes?data.length/8:0,steps})
    return stats
  }
  return {render,stats,glabella}
}
