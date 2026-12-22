import * as T from 'three'

// One light and one aperture for the whole scene. The optics are measured
// in mm at the focus distance. Project each incident ray onto that plane,
// in lamp space. Neither the camera nor any anatomical landmarks enter here.
export const projectorGLSL=`
varying vec3 beamPoint;
uniform vec3 beamSource,beamAxis,beamRight,beamUp;
uniform vec4 beamLens;
float irradianceRatio(){
    if(beamLens.w==0.)return 1.;
    vec3 ray=beamPoint-beamSource;
    float depth=dot(ray,beamAxis);
    if(depth<=0.)return 0.;
    vec2 uv=vec2(dot(ray,beamRight),dot(ray,beamUp))/(depth*beamLens.xy);
    // A soft horizontal slot with rounded ends. The cone of the shadow
    // camera encloses the slot even when the shutters are fully open.
    float radius=length(vec2(uv.x*uv.x,uv.y));
    // Softer vertical shutters than the lateral cut.
    float softEdge=beamLens.z*mix(1.,1.85,smoothstep(.35,.91,abs(uv.y)/max(.001,radius)));
    float transmission=1.-smoothstep(1.-min(1.,softEdge),1.,radius);
    return transmission*transmission*beamLens.w/max(dot(ray,ray),1.);
}
`

// The globe, oral cavity and fibres have their own linear response instead
// of Three's built-in lights. Feed them the very same incident flux upstream
// of film mapping and sRGB conversion, including when rendering to the lens.
function receiveSpot(material,uniforms){
  const before=material.onBeforeCompile
  material.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='#define USE_PROJECTOR\nvarying vec3 beamPoint;\n'+shader.vertexShader
      .replace(/void\s+main\s*\(\s*\)\s*\{/, '$&\nbeamPoint=(modelMatrix*vec4(position,1.)).xyz;\n')
    shader.fragmentShader='#define USE_PROJECTOR\n'+projectorGLSL+shader.fragmentShader
      .replace(/#include <(tonemapping|colorspace)_fragment>/,`
        #ifndef PROJECTOR_BEFORE_FILM
          gl_FragColor.rgb*=irradianceRatio();
        #endif
        $&`)
  }
  material.needsUpdate=true
}

export function createProjector(scene,head,key,studio){
  const defaults=Object.freeze({width:113,height:67,softness:.25,x:-10,y:2.4,power:1.01})
  const settings={...defaults}
  const distance=1800,focusZ=9
  const lamp=new T.SpotLight(key.color,key.intensity*distance*distance,0,.1,.05,2)
  lamp.name='Spot du regard'
  lamp.visible=false
  lamp.castShadow=true
  const shadow=lamp.shadow
  shadow.mapSize.set(1024,1024)
  Object.assign(shadow.camera,{near:distance-220,far:distance+300})
  shadow.camera.updateProjectionMatrix()
  Object.assign(shadow,{radius:8,blurSamples:7,normalBias:.24,bias:-.00015})
  scene.add(lamp,lamp.target)
  const black=new T.Color(0),background=scene.background
  const axis=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),lens=new T.Vector4()
  const uniforms={beamSource:{value:lamp.position},beamAxis:{value:axis},beamRight:{value:right},
    beamUp:{value:up},beamLens:{value:lens}}
  const connected=new WeakSet()
  function connect(mesh){
    const material=mesh.material
    if(!material?.isShaderMaterial||connected.has(material))return
    connected.add(material)
    receiveSpot(material,uniforms)
  }
  function update(active){
    lamp.visible=active
    for(const light of studio)light.visible=!active
    scene.background=active?black:background
    if(active)head.traverseVisible(connect)
    const {width,height,softness,x,y,power}=settings
    lamp.position.copy(key.position).normalize().multiplyScalar(distance)
    lamp.position.z+=focusZ
    lamp.target.position.set(x,y,focusZ)
    axis.subVectors(lamp.target.position,lamp.position)
    const d=axis.length()
    axis.normalize()
    // Roll the projector to keep its long axis level in the scene.
    right.set(1,0,0).addScaledVector(axis,-axis.x)
    if(right.lengthSq()<1e-6)right.set(0,0,1)
    right.normalize()
    up.crossVectors(right,axis).normalize()
    // Independent horizontal/vertical shutters. Correct the lamp's
    // oblique incidence so the projected edges are upright at the focus.
    if(Math.abs(up.y)>.65)right.addScaledVector(up,-right.y/up.y)
    const hx=.5*width*Math.max(.65,right.x),hy=.5*height*Math.max(.65,up.y)
    lamp.angle=Math.atan(1.22*Math.hypot(hx,hy)/d)
    lamp.intensity=key.intensity*power*distance*distance
    lens.set(hx/d,hy/d,softness,active?lamp.intensity/key.intensity:0)
  }
  return {defaults,settings,lamp,uniforms,update}
}
