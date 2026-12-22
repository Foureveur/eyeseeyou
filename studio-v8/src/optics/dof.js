// Thin lens in the same millimetre frame as the head. All samples of a
// disk/regular polygon have equal area. Prefixes of 8, 16 and 32 cover the
// pupil, so the sharp regions cost fewer taps. No per-frame random jitter.
function aperture(points,blades){
  for(let i=0;i<points.length;i++){
    let bits=i,radial=0
    for(let w=.5;w>=1/32;w*=.5){radial+=(bits&1)*w;bits>>=1}
    const r=Math.sqrt(radial+1/64),angle=(i*.61803398875)%1
    if(blades===0){
      const theta=2*Math.PI*angle
      points[i].set(r*Math.cos(theta),r*Math.sin(theta))
    }else{
      const k=angle*blades,t=k-Math.floor(k),sector=2*Math.PI/blades
      const a=sector*Math.floor(k)+Math.PI/2,b=a+sector
      points[i].set(r*((1-t)*Math.cos(a)+t*Math.cos(b)),r*((1-t)*Math.sin(a)+t*Math.sin(b)))
    }
  }
}

const fragmentShader=`
varying vec2 coord;
uniform sampler2D imageMap;
uniform highp sampler2D depthMap;
uniform vec2 pixel;
uniform vec2 planes;
uniform vec2 offsets[32];
uniform float focusMM,halfBand,coefficient,maxRadius;

// Positive in front of focus. Empty texels are not a distant surface.
float radiusAt(vec2 uv){
  float d=texture2D(depthMap,uv).r;
  if(d>=1.)return 0.;
  float z=planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
  float delta=focusMM-z;
  return sign(delta)*min(maxRadius,coefficient*max(abs(delta)-halfBand,0.)/z);
}
float spread(vec2 stepUV,bool empty){
  vec4 c=vec4(radiusAt(coord+vec2(stepUV.x,0.)),radiusAt(coord-vec2(stepUV.x,0.)),
              radiusAt(coord+vec2(0.,stepUV.y)),radiusAt(coord-vec2(0.,stepUV.y)));
  if(empty)c=abs(c);
  return max(max(c.x,c.y),max(c.z,c.w));
}
vec4 gatherLens(){
  vec4 centre=texture2D(imageMap,coord);
  bool empty=centre.a<.0001;
  float coc=radiusAt(coord);
  float radius=abs(coc);
  // A near object can spread across a focused pixel. Search for its
  // footprint without allowing distant colour to cover a sharp edge.
  float reach=spread(pixel*maxRadius*.72,empty);
  if(empty||radius<2.)reach=max(reach,spread(pixel*min(3.,maxRadius*.3),empty));
  float search=max(radius,reach);
  if(search<.55)return centre;
  int count=search<2.8?8:search<7.?16:32;
  vec4 base=centre;
  float weight=1.;
  vec4 overlay=vec4(0.);
  for(int i=0;i<32;i++){
    if(i>=count)break;
    vec2 shift=offsets[i]*search;
    vec2 uv=coord+shift*pixel;
    float r=radiusAt(uv);
    vec4 colour=texture2D(imageMap,uv);
    float dist=length(shift);
    float inside=smoothstep(dist-.65,dist+.65,abs(r));
    // Composite the additional footprint of a nearer, defocused layer
    // over the base, keeping the CSS backdrop transparent at silhouettes.
    float over=empty?inside:inside*smoothstep(.6,2.,r-max(0.,coc));
    overlay+=colour*over;
    float w=smoothstep(dist-.65,dist+.65,radius);
    if(colour.a>.001)w*=mix(inside,1.,smoothstep(.2,1.8,coc-r));
    w*=1.-over;
    base+=colour*w;
    weight+=w;
  }
  overlay/=float(count);
  vec4 result=overlay+(1.-overlay.a)*base/weight;
  return mix(centre,result,smoothstep(.55,1.55,search));
}
void main(){
  vec4 linear=gatherLens();
  // Unassociate for the nonlinear display conversion, then associate
  // again only when requested by the canvas compositing convention.
  gl_FragColor=vec4(max(linear.rgb,vec3(0.))/max(linear.a,.00001),linear.a);
  #include <colorspace_fragment>
  #ifdef PREMULTIPLIED_ALPHA
    gl_FragColor.rgb*=gl_FragColor.a;
  #endif
}`

export function makeLensPass(THREE,renderer){
  const size=new THREE.Vector2()
  let target=null,quad=null,previousBlades=-1
  const screen=new THREE.Scene(),ortho=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={
    imageMap:{value:null},depthMap:{value:null},
    pixel:{value:new THREE.Vector2()},planes:{value:new THREE.Vector2()},
    focusMM:{value:0},halfBand:{value:0},coefficient:{value:0},maxRadius:{value:0},
    offsets:{value:Array.from({length:32},()=>new THREE.Vector2())}
  }
  return function render(scene,camera,{focus,fStop=2.8,blades=0,amount=0,limit=15,band=0}={}){
    if(!(amount>0)||!(focus>0)){
      if(target){
        target.dispose()
        target=null
        uniforms.imageMap.value=uniforms.depthMap.value=null
      }
      return renderer.render(scene,camera)
    }
    renderer.getDrawingBufferSize(size)
    if(!size.x||!size.y)return
    if(!quad){
      const material=new THREE.ShaderMaterial({
        uniforms,depthTest:false,depthWrite:false,blending:THREE.NoBlending,
        premultipliedAlpha:renderer.getContextAttributes().premultipliedAlpha,
        toneMapped:false,fragmentShader,
        vertexShader:`varying vec2 coord;
          void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`
      })
      quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
      quad.frustumCulled=false
      screen.add(quad)
    }
    if(!target){
      // Full framebuffer resolution for eyes in focus. Avoid a separate
      // multisample buffer on high-density screens.
      const floating=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
      target=new THREE.WebGLRenderTarget(size.x,size.y,{
        type:floating?THREE.HalfFloatType:THREE.UnsignedByteType,
        depthTexture:new THREE.DepthTexture(size.x,size.y),
        samples:renderer.getPixelRatio()<=1.25&&size.x*size.y<=1550000?2:0
      })
      uniforms.imageMap.value=target.texture
      uniforms.depthMap.value=target.depthTexture
    }
    target.setSize(size.x,size.y)
    const n=blades>0?Math.max(5,Math.min(9,Math.round(blades))):0
    if(n!==previousBlades){
      aperture(uniforms.offsets.value,n)
      previousBlades=n
    }
    const f=12*camera.projectionMatrix.elements[5]
    // CoC radius = f² |S-z| / (2 N (S-f) z), projected on a 24 mm gate.
    const magnification=f/Math.max(1,focus-f)
    uniforms.planes.value.set(camera.near,camera.far)
    uniforms.pixel.value.set(1/size.x,1/size.y)
    uniforms.focusMM.value=focus
    uniforms.halfBand.value=.5*Math.max(0,band)
    uniforms.coefficient.value=Math.min(2,amount)*f*magnification*size.y/(48*Math.max(.1,fStop))
    uniforms.maxRadius.value=Math.min(32,Math.max(.5,limit))*renderer.getPixelRatio()
    const old=renderer.getRenderTarget()
    const face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    try{
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
    }finally{
      renderer.setRenderTarget(old,face,mip)
    }
    renderer.render(screen,ortho)
  }
}
