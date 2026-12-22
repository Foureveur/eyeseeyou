// The solver feeds physical measurements to the head's skin material.
// These four tables carry distances, strain, displacement and anatomy.
// There is no colour target, pre-render, screen pass or alternate camera.
import * as T from 'three'
import {bySide} from './ref515/src/config.js'
import {browProfile} from './ref515/src/render/brow.js'
import {contourCache,samples} from './ref515/src/render/contour.js'
import {createPeriocular,foldWidth,foldHeight} from './ref515/src/render/periocular.js'
import {volumeRows,volumeColumns} from './ref515/src/render/project.js'
import shape from './orbit-shape.glsl'
import {projectorGLSL} from './spotlight.js'
import skin from './orbit-light.glsl'
import dermal from './dermal-response.glsl'
import lake from './orbit-lake.glsl'

function field(data,w,h,half=false){
  const t=new T.DataTexture(data,w,h,half?T.RedFormat:T.RGBAFormat,half?T.HalfFloatType:T.FloatType)
  if(half)t.magFilter=t.minFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
export function attachOrbit(material,texture,rig,spot){
  const raw=texture.clone()
  raw.flipY=false
  raw.colorSpace=T.NoColorSpace
  raw.needsUpdate=true
  const support=field(new Uint16Array(69*114),69,114,true)
  const folds=createPeriocular(),fold=field(folds.data,foldWidth,foldHeight)
  const profiles=contourCache(),profile=field(null,samples,3)
  const solid=field(rig.orbitVolume.data,volumeColumns,2*volumeRows)
  const uniforms={...spot.uniforms}
  let last=''
  const stage=material.studyStage={value:4}
  uniforms.studyStage=stage
  function set(values){
    for(const k in values){
      if(!uniforms[k])uniforms[k]={value:values[k]}
      else uniforms[k].value=values[k]
    }
  }
  const lamp=new T.Vector3(),viewer=new T.Vector3(),shadowScale=new T.Vector3()
  const toHead=new T.Matrix3(),rotation=new T.Matrix4()
  set({useTissue:false,toHead,shadowScale,distantSun:lamp,dermalView:viewer,skinMap:raw,supportMap:support,profileMap:profile,foldMap:fold,membraneMap:solid})
  function pose(settings,frame,light,inverse){
    // Once linked, retain the same program and uniform references through
    // profile edits. Switching cached programs can reuse stale sampler slots.
    uniforms.useTissue.value=!!settings.originEye && settings.subject!=='cyclops'
    if(!uniforms.useTissue.value)return
    if(!uniforms.lookL)material.needsUpdate=true
    const c=rig.orbitVolume.config
    const left=bySide(c,-1),right=bySide(c,1)
    const shape=profiles(c)
    const signature=[c.distance,c.skinTension,c.symmetry,c.browProjection,c.browHeight,JSON.stringify(settings.sculpt515)].join('/')
    if(last!==signature||shape.changed){
      last=signature
      profile.image.data=shape.data
      profile.needsUpdate=true
      const brows=[-1,1].map(side=>browProfile(c,side))
      for(const [side,b] of brows.entries())for(let x=0;x<69;x++){
        const column=b.column(x-34)
        for(let y=0;y<57;y++)support.image.data[(side*57+y)*69+x]=T.DataUtils.toHalfFloat(column.depth(y-28))
      }
      support.needsUpdate=true
      const [a,b]=brows
      set({browArcL:a.arc,browArcR:b.arc,browEndsL:a.ends,browEndsR:b.ends,browSlopeL:a.slopes,browSlopeR:b.slopes})
    }
    const v=rig.orbitVolume
    if(folds.update(v.lids,c,left,right))fold.needsUpdate=true
    if(v.version!==solid.userData.seen){solid.needsUpdate=true;solid.userData.seen=v.version}
    toHead.setFromMatrix4(rotation.makeRotationFromQuaternion(inverse))
    lamp.copy(light.position).applyQuaternion(inverse).normalize()
    const l=frame.left,r=frame.right
    const gaze=g=>[g.x,g.y,g.pupil,g.blink]
    const axis=(eye,tilt)=>{
      const a=eye.s*Math.max(-19,Math.min(19,tilt||0))*Math.PI/180
      return [eye.center[0],eye.center[1],Math.cos(a),Math.sin(a)]
    }
    set({
      veinsMap:rig.eyes[0].nova.uniforms.veinsMap.value,film:frame.wetness??1,
      scleraTone:[1+.25*settings.scleraTone,1-.10*settings.scleraTone,1-.23*settings.scleraTone].map(x=>x*settings.sclera),
      lidDrive:[...rig.eyes[0].drive,...rig.eyes[1].drive],
      eyeDepths:[rig.eyes[0].center[2],rig.eyes[1].center[2]],
      originL:axis(rig.eyes[0],settings.eyeTiltL),originR:axis(rig.eyes[1],settings.eyeTiltR),
      softness:c.softness,asym:c.asymmetry,breath:frame.breath||0,detail:1,
      skinContact:true,skinTension:c.skinTension,volumetric:true,foldDrag:v.drag,
      skullForm:[c.templeStart,c.orbitalRim,c.cheekHeight],
      faceForm:[c.faceCurve,c.templeDepth,c.cheekVolume,c.faceReveal],
      axisL:shape.left,axisR:shape.right,socketShade:c.socketShade,
      canthalParams:[...left.canthus,...right.canthus],tipOffsets:v.tips,
      globeDepth:[left.globeDepth,right.globeDepth],
      shapeL:left.shape,shapeR:right.shape,joinL:left.join,joinR:right.join,
      lowerL:left.under,lowerR:right.under,closedDome:c.closedDome,upperSoftness:c.upperSoftness,
      foldL:left.fold,foldR:right.fold,sphere:[c.globeRadius,c.corneaRadius,c.apex,c.ior],
      tearParams:[c.caruncle,c.tearWidth,c.tearSpec,c.filmGain],
      nose:[c.noseWidth,c.showNose?c.noseReveal:0],
      wrinklesL:left.wrinkles,wrinklesR:right.wrinkles,facialL:left.facial,facialR:right.facial,
      orbit:[c.wrapGlobe,c.noseBridge,c.skinWrinkles],
      complexion:[settings.roughness,c.skinSpec,c.skinFlush,c.skinScatter],
      upperShade:[c.creaseOcclusion,c.foldCast,c.lidCast,c.penumbra],
      lookL:gaze(l),lookR:gaze(r),lids:[l.upper,l.lower,r.upper,r.lower],
      anatomy:[c.distance/2,c.opening,c.tilt,c.radius],
      grainScale:Math.max(.05,Math.abs(settings.poreSize??1)),
      finish:[settings.grain,settings.pores,settings.tearSpec,settings.lashLength],
      layers:[settings.relief,1,settings.veins,1]
    })
  }
  function shadowSize(source){
    const sh=source.shadow.camera
    if(source.isSpotLight){
      const d=source.position.distanceTo(source.target.position)
      const span=2*d*Math.tan(source.angle)
      // Derivative of perspective depth at the focus plane, in mm.
      shadowScale.set(span,span,d*d*(sh.far-sh.near)/(sh.far*sh.near))
    }else shadowScale.set(sh.right-sh.left,sh.top-sh.bottom,sh.far-sh.near)
  }
  const base=material.onBeforeCompile
  material.customProgramCacheKey=()=>uniforms.lookL?'skin-orbit':'skin'
  material.onBeforeCompile=(shader,renderer)=>{
    base(shader,renderer)
    if(!uniforms.lookL)return
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='varying vec3 localSkinPoint,beamPoint,beamLocal; uniform vec3 beamSource;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlocalSkinPoint=position; beamPoint=(modelMatrix*vec4(position,1.)).xyz; beamLocal=(beamSource-beamPoint)*mat3(modelMatrix);')
    shader.fragmentShader='#define MOBILE_LIDS\n'+shape+'\n'+projectorGLSL+'\n'+skin.replace('// DERMAL_RESPONSE',dermal).replace('// MEDIAL_RETURN',lake)+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(useTissue){
        bool resolved=false;
        if(abs(localSkinPoint.y)<40.&&localSkinPoint.z>-40.)
          resolved=shadeOrbit(outgoingLight,diffuse,wetReturn,innerRim);
        if(studyStage>=4&&!resolved)outgoingLight+=shadeHead();
      }
      if(useTissue&&studyStage==5)outgoingLight*=irradianceRatio();
      if(useTissue&&studyStage>=3)outgoingLight=filmResponse(outgoingLight);
      #include <opaque_fragment>`)
  }
  material.addEventListener('dispose',()=>{for(const t of [support,profile,solid,fold,raw])t.dispose()})
  return {pose,viewer,shadowSize}
}
