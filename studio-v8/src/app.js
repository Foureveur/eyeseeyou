import {createProjector} from './spotlight.js'
import {installSkinStudy} from './skin-study.js'
import {attachOrbit} from './orbit-material.js'
import {attachCloseup} from './eye-closeup.js'
import {installQuickViews} from './quick-views.js'
import {mountSpeech} from './parole.js'
import * as THREE from 'three'
import {bindNeck} from './neck.js'
import {lensMeter} from './optics/lens.js'
import {makeLensPass} from './optics/dof.js'
import {vault16} from './vault.js'
import {driveEyes} from './mirror-motion.js'
import {mountMirror} from './mirror.js'
import {installHome} from './home.js'
import {mountOutput} from './output.js'
import {makeCyclops,podDefaults} from './cyclops.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {sampleGaze,axisDefaults} from './presence/performance.js'
import {Presence} from './presence/index.js'
import {makeEye,opticalDefaults} from './optics/eye.js'
import {ocularSurface} from './optics/cornea.js'
import {conjunctiva} from './optics/conjunctiva.js'
import {groomDefaults,makeScalp,scalpUniforms} from './scalp.js'
import {makeHair} from './hair.js'
import {createRig,defaults,neutral} from './rig.js'
import {finish,skinLooks} from './materials.js'
import {attachAtlas} from './atlas.js'
import {panel,behaviour} from './panel.js'
import {sampleSmile} from './smile-cycle.js'
import {createOral} from './oral.js'
import {upperEdge,lowerEdge} from './mouth.js'

const url=f=>window.packed?.[f]??'assets/'+f
async function bytes(f){
  const res=await fetch(url(f))
  if(!res.ok)throw Error(f)
  return res
}
async function main(){
  const tex=new THREE.TextureLoader()
  const [data,buffer,iris,grain,ao,studio]=await Promise.all([
    bytes('head.json').then(r=>r.json()),bytes('atlas.bin').then(r=>r.arrayBuffer()),
    tex.loadAsync(url('iris.webp')),tex.loadAsync(url('skin.webp')),bytes('ao.bin').then(r=>r.arrayBuffer()),
    tex.loadAsync(url('studio.png'))
  ])
  studio.wrapS=THREE.RepeatWrapping
  studio.premultiplyAlpha=false
  const view=document.querySelector('main')
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  const canvas=renderer.domElement
  canvas.id='scene'
  view.prepend(canvas)
  renderer.localClippingEnabled=true
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.VSMShadowMap
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(23,1,1,2500)
  const controls=new OrbitControls(camera,canvas)
  controls.minDistance=105;controls.maxDistance=1250
  controls.rotateSpeed=.55
  const light=new THREE.DirectionalLight(0xfff8ef,2.49)
  light.castShadow=true
  Object.assign(light.shadow.camera,{top:151,bottom:-158,left:-150,right:150,near:5,far:1100})
  light.shadow.mapSize.set(1024,1024)
  light.shadow.radius=8
  light.shadow.blurSamples=7
  light.shadow.normalBias=.24
  light.shadow.bias=-.00015
  light.target.position.set(0,0,-36)
  const rim=new THREE.DirectionalLight(0xd1e4ff,1.75)
  rim.position.set(190,130,-220)
  const fill=new THREE.DirectionalLight(0xdbe7ff,.43)
  fill.position.set(210,35,180)
  const ambient=new THREE.HemisphereLight(0xf7f7ff,0xffd5c0,.82)
  scene.add(ambient,light,light.target,rim,fill)

  const engine=new Presence()
  const c={...defaults,...skinLooks.Naturelle,...groomDefaults,...opticalDefaults,...behaviour,...axisDefaults,...podDefaults,
    skinTone:'#b07d69',
    mode:'clay',strainMap:false,slipMap:false,bypassFat:false,bypassTissue:false,motion:false,azimuth:-33,cut:0,focal:23,speed:1}
  const rig=createRig(data), atlas=new THREE.Group(), hairs=new THREE.Group()
  const updateAtlas=attachAtlas(THREE,atlas,rig.groups,data,buffer)
  // Display options only. Never change the character or the live pose.
  const clayColor={eyes:false,brows:false}
  const natural={...c,originEye:true,spacing:56,opening:0,canthusTilt:0,canthusWrap:0,corneaRelief:0}
  const naturalRest=rig.pose(natural,engine.snapshot(natural)).positions.slice()
  const cook=makeHair(THREE,hairs,data,naturalRest,rig.eyes)
  // Map the material halfway through a blink so the upper lid has some
  // exposed surface in the reference pose, even with a wide aperture.
  const tissue=rig.pose(c,engine.snapshot({...c,blink:.52})).positions.slice()
  const init=rig.pose(c,engine.snapshot(c)).positions
  cook(init,c)
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('medial',new THREE.BufferAttribute(rig.medialMask??new Float32Array(init.length/3*2),2))
  geo.setAttribute('reference',new THREE.BufferAttribute(init.slice(),3))
  geo.setAttribute('tissue',new THREE.BufferAttribute(tissue,3))
  geo.setAttribute('position',geo.attributes.tissue)
  geo.setIndex(new THREE.BufferAttribute(data.tri,1))
  geo.computeVertexNormals()
  geo.setAttribute('restNormal',geo.attributes.normal.clone())
  geo.setAttribute('position',new THREE.BufferAttribute(init,3))
  geo.setAttribute('nasalDepth',new THREE.BufferAttribute(rig.nostrils.depth,1))
  geo.setAttribute('cavity',new THREE.BufferAttribute(new Uint8Array(ao),1,true))
  const scalp=scalpUniforms(THREE)
  const groom=makeScalp(THREE,hairs,geo,scalp)
  const clay=finish(THREE,grain,true),skin=finish(THREE,grain,false,scalp)
  const diagnostic=new THREE.MeshStandardMaterial({roughness:.92})
  const strain=new THREE.BufferAttribute(rig.tissue.field,1)
  geo.setAttribute('shortening',strain)
  diagnostic.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float shortening; varying float load;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nload=shortening;')
    shader.fragmentShader='varying float load;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 cold=vec3(.105,.114,.135),mid=vec3(.038,.39,.49);
        vec3 warm=vec3(1.,.51,.115),hot=vec3(.86,.06,.025);
        vec3 heat=mix(cold,mid,smoothstep(.005,.10,load));
        heat=mix(heat,warm,smoothstep(.10,.23,load));
        diffuseColor.rgb=mix(heat,hot,smoothstep(.23,.40,load));`)
  }
  const face=new THREE.Mesh(geo,clay)
  face.castShadow=face.receiveShadow=true
  const solo=makeCyclops(THREE,rig,geo.attributes.reference.array,geo.attributes.cavity.array,skin,tissue)
  solo.mesh.geometry.setAttribute('nasalDepth',new THREE.BufferAttribute(new Float32Array(solo.mesh.geometry.attributes.position.count),1))
  const anchorNeck=bindNeck(geo.attributes.reference.array)
  const head=new THREE.Group(),pivot=new THREE.Vector3(0,-14,-44)
  const inverse=new THREE.Quaternion(),viewer=new THREE.Vector3()
  scene.add(head)
  const spot=createProjector(scene,head,light,[light,ambient,rim,fill])
  const orbit=attachOrbit(skin,grain,rig,spot)
  head.add(face,hairs,atlas,solo.mesh)
  const oral=createOral(THREE,rig.groups,data.tri,geo.attributes.reference.array)
  head.add(oral.root)
  const eyeClay=new THREE.MeshStandardMaterial({color:0xbdbdbd,roughness:.5})
  for(const eye of rig.eyes){
    eye.nova=makeEye(THREE,eye.s,iris,studio)
    eye.surface=ocularSurface(THREE)
    eye.mesh=new THREE.Mesh(eye.surface.geometry,eyeClay)
    eye.fold=conjunctiva(THREE,eye)
    eye.samples=[eye.upper,eye.lower].map(line=>line.map(()=>new THREE.Vector2()))
    eye.observer=new THREE.Vector3()
    head.add(eye.mesh)
  }
  const split=new THREE.Plane(new THREE.Vector3(-1,0,0),0)
  const meter=lensMeter(camera,controls,face,rig.eyes),renderLens=makeLensPass(THREE,renderer)
  let present,lab,configured=false
  let changed=true,atlasDirty=true,drawn=0,frame,sceneKey=''
  const planeB=new THREE.Plane()
  let sidePreview=null
  function compareSide(version=null){
    if(sidePreview===version)return
    sidePreview=version
    changed=true
    draw()
  }
  let smilePhase=null
  function previewSmile(value){
    smilePhase=value
    changed=true
    if(!c.motion)draw()
  }
  function pose(dt){
    const shot=lab?.sequence?.pose
    const rest=lab?.anchorEditor?.active||lab?.closeup?.sculpture.active
    const restPose=rest?{...c,...neutral,mouthOpen:0,motion:false,x:0,y:0,near:0}:null
    frame=shot?sampleGaze(engine,shot,0):rest?sampleGaze(engine,restPose,0):lab?.quickViews?.tracking?lab.quickViews.track(dt):sampleGaze(engine,c,dt)
    const sampled=smilePhase==null||c.subject==='cyclops'?c:{...c,...sampleSmile(c,smilePhase)}
    const hand=lab?.handles?.compose(sampled)??sampled
    const live=!shot&&lab?.handles?.source==='mirror'?lab.mirror?.drive:null
    const current=shot??restPose??(live?{...c,...live.pose}:hand)
    // Compare at the exact same camera and pose, without changing the saved character.
    const expression=sidePreview==='16'?{...current,...vault16}:sidePreview
      ?{...current,orbitalWall:0,canthusWrap:0,canthusTilt:0,
          ...(sidePreview==='15'?{}:{templeInset:0,faceOval:0}),
          ...(sidePreview==='13.3'?{sideTurn:0}:{})}
      :current
    const m=live?.pose.mimic
    frame=driveEyes(frame,live?.eyes)
    const angle=(key,max)=>c.subject==='cyclops'||rest?0:
      Math.min(max,Math.max(-max,expression[key]||0))*Math.PI/180
    head.rotation.set(-(m?.pitch??angle('headPitch',32)),m?.yaw??angle('headYaw',58),
      m?.roll??angle('headRoll',32),'YXZ')
    head.position.copy(pivot).applyQuaternion(head.quaternion).negate().add(pivot)
    if(m){
      head.position.x+=m.tx
      head.position.y+=m.ty
      head.position.z+=m.tz
    }
    inverse.copy(head.quaternion).invert()
    head.updateMatrix()
    const result=rig.pose(expression,frame)
    for(const eye of rig.eyes)eye.surface.update(eye.cap)
    if(result.changed)lab?.readVault?.(rig.dimensions)
    const p=result.positions
    if(expression.neckMode==='fixed'&&c.subject!=='cyclops')anchorNeck(p,head)
    const map=(c.strainMap||c.slipMap)&&c.subject!=='cyclops'&&(c.mode==='skin'||c.mode==='clay')
    const cut=c.mode==='split', color=c.mode==='skin'&&!map
    const single=c.subject==='cyclops'
    face.visible=!single&&(map||cut||color||c.mode==='clay')
    solo.mesh.visible=single
    atlas.visible=!single
    face.material=map?diagnostic:color?skin:clay
    if(map){
      if(c.slipMap){
        // Diagnostic colour thresholds at 0.25, 0.575 and 1 mm.
        const f=rig.tissue.slipField
        if(strain.array===rig.tissue.field)strain.array=new Float32Array(f.length)
        for(let i=0;i<f.length;i++)strain.array[i]=.4*f[i]
      }else strain.array=rig.tissue.field
      strain.needsUpdate=true
    }
    const slips=document.getElementById('slipReadout')
    if(slips)slips.textContent=rig.tissue.fat.stats.peak.toFixed(2).replace('.',',')+' mm'
    const readout=document.getElementById('strainReadout')
    if(readout)readout.textContent=Math.round(100*rig.tissue.stats.peak)+' %'
    if(color){skin.setSkin(shot??c,p[3*upperEdge+1]-p[3*lowerEdge+1]);skin.color.set(c.skinTone)}
    const plain=c.mode==='clay'&&!map
    hairs.visible=color||(plain&&!single)
    if(sceneKey!==(map?'strain':c.mode)){
      face.material.clippingPlanes=cut?[split]:null
      face.material.needsUpdate=true
      for(const g of rig.groups){
        g.material.clippingPlanes=cut?[planeB]:null
        g.material.needsUpdate=true
      }
      sceneKey=map?'strain':c.mode
      atlasDirty=true
    }
    split.normal.set(-1,0,0)
    split.constant=c.cut
    if(cut)split.applyMatrix4(head.matrix)
    planeB.copy(split).negate()
    const lightY=Number.isFinite(c.referenceLight)?400*Math.tan(c.referenceLight*Math.PI/180):310
    light.position.set(Math.sin(c.azimuth*Math.PI/180)*400,lightY,Math.cos(c.azimuth*Math.PI/180)*400)
    const naturalLight=c.originEye&&c.subject!=='cyclops'
    rim.intensity=naturalLight?.45:1.75
    fill.color.setHex(naturalLight?0xffefe3:0xdbe7ff)
    rim.color.setHex(naturalLight?0xfff4e9:0xd1e4ff)
    if(color)orbit.pose(expression,frame,light,inverse)
    if(face.visible){
      geo.attributes.position.needsUpdate=true
      geo.computeVertexNormals()
    }
    if(hairs.visible){
      cook(p,plain?{...c,lashDensity:0}:shot??c,color||clayColor.brows,frame)
      const lashes=hairs.getObjectByName('Cils')
      const half=lashes.geometry.index.count/2
      lashes.geometry.setDrawRange(single?half:0,single?half:2*half)
      if(single)hairs.getObjectByName('Sourcils').visible=false
    }
    if(single)solo.pose(p,c,color?skin:clay)
    groom(single?{...c,hairDensity:0}:c,result.changed,light)
    atlasDirty ||= result.changed
    if(!single)updateAtlas(expression,atlasDirty,frame,rig.eyes,p,rig.tissue.fat)
    oral.update(expression,atlasDirty,light,planeB,result.oralPositions)
    atlasDirty=single
    for(const eye of rig.eyes){
      const {mesh,center,radius,s,nova}=eye
      mesh.position.fromArray(center);mesh.scale.setScalar(radius)
      mesh.material=color||(plain&&clayColor.eyes)||(!face.visible&&!single)||cut?nova:eyeClay
      mesh.visible=c.mode!=='skull'&&c.mode!=='oral'&&(!single||s<0)
      mesh.receiveShadow=mesh.material===eyeClay
      for(const [k,line] of [eye.upper,eye.lower].entries()){
        line.forEach((v,j)=>eye.samples[k][j].set((p[3*v]-center[0])/radius,(p[3*v+1]-center[1])/radius))
      }
      const side=single?{...frame.left,x:frame.x,y:frame.y}:s<0?frame.left:frame.right
      eye.fold.pose(p,expression,side)
      nova.uniforms.cutX.value=cut?(c.cut-center[0])/radius:face.visible||single?2:-2
      nova.pose({...side,iris:c.iris,limbus:c.limbus,upper:eye.samples[0],lower:eye.samples[1],radius,wetness:frame.wetness,optics:c})
      nova.uniforms.sun.value.copy(light.position).applyQuaternion(inverse).normalize()
    }
    changed=false
  }
  function draw(dt=0){
    if(changed||dt>0)pose(dt)
    if(!configured)return
    // Three directs a directional light from position to target. The eye
    // uses the direction from the origin. Align these only for the studio.
    lab?.updateStudy?.()
    const studio=c.originEye&&c.subject==='face'&&c.mode==='skin'&&face.material===skin
    light.target.position.z=studio&&skin.studyStage.value>=3?0:-36
    spot.update(studio&&skin.studyStage.value===5)
    // The eyelid opening would otherwise let light pass through the
    // empty eye socket and reach the far side of the head.
    for(const eye of rig.eyes)eye.mesh.castShadow=spot.lamp.visible
    orbit.shadowSize(spot.lamp.visible?spot.lamp:light)
    camera.fov=c.focal
    camera.updateProjectionMatrix()
    viewer.copy(camera.position).sub(head.position).applyQuaternion(inverse)
    orbit.viewer.copy(viewer)
    for(const e of rig.eyes)e.nova.uniforms.observer.value.copy(viewer).sub(e.mesh.position).divideScalar(e.radius)
    const lens=meter(c)
    if(lab)lab.lens=lens
    renderLens(scene,camera,lens)
    lab?.closeup?.updateTools()
    lab?.lensPanel?.report()
    lab?.handles?.project()
    lab?.anchorEditor?.project()
    if(!drawn){
      document.getElementById("wait").hidden=true
      document.body.classList.remove("preparing")
    }
    drawn++
    present?.()
  }
  let lastSubject='face'
  function refresh(values){
    Object.assign(c,values)
    if(controls.zoomToCursor!==!!c.originEye){
      controls.zoomToCursor=!!c.originEye
      controls.minDistance=c.subject==='cyclops'?49:c.originEye?44:105
    }
    if('mode' in values||'subject' in values||'strainMap' in values||'slipMap' in values)lab?.syncClay?.()
    changed=true
    const resetCamera=lastSubject!==c.subject
    lastSubject=c.subject
    draw()
    if(resetCamera)setView(0)
  }
  function setView(angle=0,zoom=1){
    controls.minDistance=c.subject==='cyclops'?49:c.originEye?44:105
    if(c.subject==='cyclops'){
      const direction=Number(angle)*Math.PI/180
      const r=zoom>1.3?110*Math.max(1,1.08/camera.aspect):Math.max(164,c.podHeight*7.2,c.podWidth*5.9/camera.aspect)
      controls.target.fromArray(rig.eyes[0].center)
      camera.position.set(Math.sin(direction)*r,0,Math.cos(direction)*r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(zoom==='iris'){
      controls.minDistance=44
      const r=105*Math.max(1,1.14/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(rig.eyes[0].center[0],0,13)
      camera.position.set(0,0,r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(typeof angle==='string'&&angle.startsWith('vault-')){
      const key=angle.slice(6),top=key==='dessus'
      const yaw=({angle:34,profil:90,dos:180}[key]??0)*Math.PI/180
      const r=(top?710:781)*Math.max(1,.83/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(0,top?0:-19,top?-48:-61)
      camera.position.set(Math.sin(yaw),top?1:0,top?.0001:Math.cos(yaw)).normalize().multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(zoom==='brow'){
      const yaw=Number(angle)*Math.PI/180
      const r=197*Math.max(1,1.22/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(0,10,9)
      camera.position.set(Math.sin(yaw),0,Math.cos(yaw)).multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(zoom==='canthus'){
      const yaw=Number(angle)*Math.PI/180
      const r=109*Math.max(1,.9/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(rig.eyes[0].center[0]+12,-3,14)
      camera.position.set(Math.sin(yaw),0,Math.cos(yaw)).multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(zoom==='corner'){
      const yaw=Number(angle)*Math.PI/180
      const r=115*Math.max(1,.95/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(rig.eyes[1].center[0]+8,2,9)
      camera.position.set(Math.sin(yaw),.017,Math.cos(yaw)).normalize().multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(zoom==='eyes'||zoom==='portrait'){
      const yaw=Number(angle)*Math.PI/180
      const eyes=zoom==='eyes'
      const r=(eyes?228:489)*Math.max(1,(eyes?1.37:1.04)/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(0,eyes?1:-22,eyes?8:-10)
      camera.position.set(Math.sin(yaw),0,Math.cos(yaw)).multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(zoom==='mirror'||lab?.handles?.active && zoom===1 && [0,34,-34,87].includes(Number(angle)) && (lab.handles.detail||Math.abs(Number(angle))===87)){
      const yaw=Number(angle)*Math.PI/180
      const r=182*Math.max(1,1.14/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(c.mouthX,-61-6*c.masculine+c.mouthY,19+c.mouthZ)
      camera.position.set(Math.sin(yaw),.015,Math.cos(yaw)).multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(lab?.handles?.active && zoom===1 && [0,34,-34].includes(Number(angle))){
      const yaw=Number(angle)*Math.PI/180
      const r=361*Math.max(1,1.04/camera.aspect)*Math.tan(23*Math.PI/360)/Math.tan(c.focal*Math.PI/360)
      controls.target.set(0,-37-4*c.masculine,13)
      camera.position.set(Math.sin(yaw),.015,Math.cos(yaw)).multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(typeof angle==='string'&&angle.startsWith('nose')){
      const below=angle==='noseBelow'
      const radius=(below?150:191)*Math.max(1,1.04/camera.aspect)
      const yaw=angle==='noseSide'?Math.PI*.48:angle==='noseAngle'?.73:0
      controls.target.set(0,(below?-35:-22)-4*c.masculine,27)
      camera.position.set(Math.sin(yaw),below?-.86:0,Math.cos(yaw)).normalize().multiplyScalar(radius).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(angle==='folds'||angle==='foldsAngle'){
      const side=angle==='foldsAngle'
      controls.target.set(side?-10:0,-42-5*c.masculine,20)
      const r=(side?219:247)*Math.max(1,1.04/camera.aspect)
      camera.position.set(side?-.61:0,.025,side?.793:1).multiplyScalar(r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(angle==='oral'){
      controls.target.set(0,-65-6*c.masculine,-4)
      const r=232*Math.max(1,1.04/camera.aspect)
      camera.position.set(.235*r,.08*r,r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(angle==='mouthSide'){
      const yaw=-78*Math.PI/180
      const d=141*Math.max(1,.95/camera.aspect)
      controls.target.set(0,-59-6*c.masculine,22)
      camera.position.set(Math.sin(yaw),Math.tan(7*Math.PI/180),Math.cos(yaw)).multiplyScalar(d).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(angle==='mouth'){
      controls.target.set(0,-60-6*c.masculine,24)
      const r=195*Math.max(1,1.04/camera.aspect)
      camera.position.set(0,0,r).add(controls.target)
      controls.update()
      draw()
      return
    }
    if(angle==='ear'||angle==='otherEar'){
      const s=angle==='ear'?1:-1
      controls.target.set(73*s,-20,-66)
      const distance=242*Math.max(1,.82/camera.aspect)
      camera.position.set(s*distance*.982,6,distance*.187).add(controls.target)
      controls.update()
      draw()
      return
    }
    const t=angle*Math.PI/180
    const room=Math.min(1.24,Math.max(1,810/view.clientHeight))
    const space=c.mode==='skin'&&c.hairDensity>0?1.032+.0011*c.hairLength:1
    const r=(zoom>1.3?554/zoom:654*room*space/zoom)*Math.max(1,(zoom>1.3?1.13:.9)/camera.aspect)
    controls.target.set(0,zoom>1.3?0:-11,zoom>1.3?10:-45)
    camera.position.set(Math.sin(t)*r,5,Math.cos(t)*r).add(controls.target)
    controls.update()
    draw()
  }
  function resize(){
    camera.aspect=view.clientWidth/view.clientHeight
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
    renderer.setSize(view.clientWidth,view.clientHeight,false)
    draw()
  }
  resize();setView(0)
  new ResizeObserver(resize).observe(view)
  controls.addEventListener('change',()=>draw())
  function advance(){
    c.motion=true
    draw(1/60)
    c.motion=false
    Object.assign(c,{x:frame.x,y:frame.y,blink:frame.blink})
  }
  lab={c,spot,clayColor,refresh,setView,draw,advance,canvas,rig,engine,controls,renderer,solo,head,face,atlas,hairs,oral,
    previewSmile,compareSide,get smilePhase(){return smilePhase},get frame(){return frame},get count(){return drawn}}
  if(new URLSearchParams(location.search).get('lab')==='parole'){
    configured=true
    window.lab=lab
    mountSpeech(lab)
    draw()
    return
  }
  panel(lab)
  lab.mirror=mountMirror(lab)
  present=mountOutput(lab)
  lab.closeup=attachCloseup(THREE,lab)
  installQuickViews(lab)
  installSkinStudy(lab,skin)
  lab.home=installHome(lab)
  configured=true
  draw()
  window.lab=lab
  let prev=performance.now()
  function tick(now){
    const dt=(now-prev)*.001
    prev=now
    if(lab.sequence?.active)lab.sequence.tick(now)
    else if((c.motion||lab?.quickViews?.tracking)&&!lab?.closeup?.sculpture.active&&!lab?.anchorEditor?.active&&!document.hidden)draw(Math.min(.05,Math.max(0,dt))*c.speed)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
main().catch(e=>{document.querySelector('#wait').textContent='Chargement impossible · '+e.message;console.error(e)})
