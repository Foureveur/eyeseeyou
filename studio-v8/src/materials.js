import {furrowTexture,vermilionGLSL,boundaryGLSL,paintGLSL,roughnessGLSL,normalGLSL} from './vermilion.js'
import {poreTexture,tileWidth} from './pores.js'
import {scalpGLSL,scalpUniforms} from './scalp.js'

export const skinLooks={
  Fine:{grain:.88,pores:.27,poreSize:.85,roughness:.54},
  Naturelle:{grain:1.55,pores:.96,poreSize:1,roughness:.49},
  Marquée:{grain:1.95,pores:1.48,poreSize:1.18,roughness:.46}
}

// On the moving eyelid a single visibility test samples either side of
// the orbital ridge. Integrate over a small disk in the key light's map.
// The slope of the transfer function is bounded even at zero variance.
const skinShadow=`
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_VSM) && (NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SPOT_LIGHT_SHADOWS > 0)
float skinShadow(sampler2D mapTex,vec2 size,float strength,float bias,float radius,vec4 projected){
  vec3 p=projected.xyz/projected.w;
  if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
  #ifdef MOBILE_LIDS
    if(useTissue&&studyStage>=3){
      // A receiver near the occluder sees a compact shadow. Further
      // away, the same source covers a larger disk on the shadow map.
      // Convert the depth gap at the subject to mm for this source.
      vec2 texel=1./size;
      float blocker=0.;
      for(int i=0;i<5;i++){
        float a=float(i)*1.57079633;
        vec2 shift=i==0?vec2(0.):vec2(cos(a),sin(a))*radius*.92;
        vec2 m=texture2DDistribution(mapTex,p.xy+texel*shift);
        float gap=max(0.,p.z+bias-m.x-.60*m.y)*shadowScale.z;
        blocker+=gap*(i==0?.40:.15);
      }
      // A smaller apparent emitter produces a narrower penumbra
      // than the studio panel. Limit VSM light leaks behind the head.
      float penumbra=studyStage==5?min(3.,blocker*.042):min(9.,blocker*(.14+.15*softness));
      vec2 width=texel*radius*.39+penumbra/shadowScale.xy;
      float sumLight=0.;
      for(int j=0;j<12;j++){
        float fi=float(j);
        vec2 disk=sqrt(fi/11.)*vec2(cos(2.399963*fi),sin(2.399963*fi));
        vec2 m=texture2DDistribution(mapTex,p.xy+disk*width);
        float spread=max(.0015,m.y);
        float d=max(0.,p.z+bias-m.x);
        sumLight+=smoothstep(studyStage==5?.30:.06,.98,spread*spread/(spread*spread+d*d));
      }
      directVisibility=mix(1.,sumLight/12.,strength*(studyStage==5?1.:.9));
      return directVisibility;
    }
  #endif
  vec2 stepUV=radius*.54/size;
  float light=0.;
  for(int i=0;i<5;i++){
    float fi=float(i);
    vec2 delta=sqrt(fi/4.)*vec2(cos(fi*2.399963),sin(fi*2.399963));
    vec2 moments=texture2DDistribution(mapTex,p.xy+stepUV*delta);
    float spread=max(.0015,moments.y);
    float d=max(0.,p.z+bias-moments.x);
    float probability=spread*spread/(spread*spread+d*d);
    light+=smoothstep(.10,.99,probability);
  }
  return mix(1.,light/5.,strength*.9);
}
#else
  #define skinShadow getShadow
#endif
`

// Coordinates and blending weights are attached to the neutral head.
// Gradients are transported to the deformed surface using its derivatives.
export function finish(THREE,texture,clay,scalp=scalpUniforms(THREE)){
  texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping
  texture.colorSpace=THREE.SRGBColorSpace
  const m=new THREE.MeshStandardMaterial({roughness:clay?.68:.52,color:clay?0xd6d5d4:0xb07d69})
  const relief=new THREE.Vector3()
  // Keep the eye's grain, the canthus and the scalp noise independent.
  // Change only the V6 pore amplitude in the existing skin shader.
  let extraPores, strength=0, natural=false
  if(!clay)m.setExtraPores=enabled=>{
    extraPores=enabled
    relief.y=(enabled??!natural)?strength:0
  }
  const moisture={value:1},inner={value:1},gloss={value:0},textureAmount={value:.55},bounce={value:0}
  const tension={value:0},study={value:0},furrows=clay?null:furrowTexture(THREE)
  const detail=clay?null:poreTexture(THREE)
  if(!clay)m.setSkin=({grain,pores,poreSize,roughness,lipGloss=0,lipTexture=.55,oralBounce=1,tearSpec=1,innerRim=1,originEye,subject,podSurface,oralFinish,smile=0},gap=0)=>{
    study.value=Number(subject!=='cyclops'&&oralFinish==='detail')
    moisture.value=Math.min(5,Math.max(0,tearSpec))
    inner.value=subject==='cyclops'&&podSurface!=='tissue'?0:Math.min(1.35,Math.max(0,innerRim))
    bounce.value=oralBounce*Math.max(0,Math.min(1,(gap+.25)/7))
    tension.value=Math.min(1,Math.max(0,smile))*Math.min(1,Math.max(0,gap/8))
    gloss.value=lipGloss
    textureAmount.value=lipTexture
    strength=pores
    natural=!!originEye&&subject!=='cyclops'
    relief.set(grain,(extraPores??!natural)?strength:0,poreSize)
    m.roughness=roughness
  }
  if(detail)m.addEventListener('dispose',()=>{detail.dispose(); furrows.dispose()})
  m.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:texture}
    if(!clay){
      Object.assign(shader.uniforms,scalp)
      shader.uniforms.skinDetail={value:relief}
      shader.uniforms.mucosalWet=moisture
      shader.uniforms.innerRim=inner
      shader.uniforms.lipTension=tension
      shader.uniforms.lipGloss=gloss
      shader.uniforms.lipTexture=textureAmount
      shader.uniforms.lipBounce=bounce
      shader.uniforms.poreMap={value:detail}
      shader.uniforms.lipField={value:furrows}
      shader.uniforms.lipStudy=study
      shader.fragmentShader=vermilionGLSL+scalpGLSL+'uniform sampler2D poreMap; uniform vec3 skinDetail; uniform float lipGloss,lipTexture,lipBounce,innerRim,mucosalWet;\n'+shader.fragmentShader
    }
    shader.vertexShader='attribute float cavity, nasalDepth; attribute vec2 medial; varying vec2 canthus; attribute vec3 reference, tissue, restNormal; varying float ao,nasal; varying vec3 pos0; varying vec3 normal0;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>\n ao=cavity; nasal=nasalDepth; canthus=medial; pos0=${clay?'reference':'tissue'}; normal0=restNormal;`)
    shader.fragmentShader='uniform sampler2D grain; varying vec2 canthus; varying float ao,nasal; varying vec3 pos0; varying vec3 normal0;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 p=vec3(abs(pos0.x),pos0.yz);
        float front=smoothstep(-6.,12.,p.z);
        vec2 mouth=vec2(p.x/22.,(p.y+61.+.5*cos(p.x*.47)+.95*cos(.17*p.x))/8.8);
        float lip=(1.-smoothstep(.72,1.08,length(mouth)))*smoothstep(17.,25.,p.z);
        float under=smoothstep(0.,8.,-p.y)*exp(-dot((p.xy-vec2(29.,-6.))/vec2(19.,12.),(p.xy-vec2(29.,-6.))/vec2(19.,12.)));
        float lid=1.-smoothstep(.6,1.28,length((p.xy-vec2(28.,0.))/vec2(17.,10.)));
        float nostril=smoothstep(.045,.59,nasal);
        float pinna=smoothstep(58.,70.,p.x)*(1.-smoothstep(.72,1.22,length((p.yz-vec2(-20.,-67.))/vec2(36.,24.))));
        // A dynamic fold supplies its own occlusion. Keep the painted
        // socket only for the original material with static lid coordinates.
        float paintedLid=lid;
        #ifdef MOBILE_LIDS
          if(useTissue)paintedLid=0.;
        #endif
        diffuseColor.rgb*=max(.021,pow(1.-ao*(1.-.26*pinna),2.15))*(1.-.91*nostril-.17*paintedLid*front);
        ${clay?'':`
          ${boundaryGLSL}
          // Dephase the mirrored colour atlas across the nose and forehead.
          vec3 coord=(pos0+vec3(.21,-.27,.14)*pos0.yzx+
            1.68*sin(pos0.zxy*.12+pos0.yzx*.064))/39.+vec3(.59,.62,.27);
          vec3 w=pow(abs(normalize(normal0)),vec3(4.));
          w/=w.x+w.y+w.z+.00001;
          vec3 pores=texture2D(grain,coord.xy).rgb*w.z+texture2D(grain,coord.yz).rgb*w.x+texture2D(grain,coord.zx).rgb*w.y;
          float cheek=exp(-dot((p.xy-vec2(38.,-27.))/vec2(23.,17.),(p.xy-vec2(38.,-27.))/vec2(23.,17.)));
          // A broader, independent field changes pore prominence and breaks
          // up repeating motifs. Keep skin grain at a constant spatial scale.
          float nose=front*exp(-dot((p.xy-vec2(4.,-25.))/vec2(15.,25.),(p.xy-vec2(4.,-25.))/vec2(15.,25.)));
          float fineSkin=front*max(lid,.6*under);
          float region=(.57+.56*nose+.40*cheek*front)*(1.-.78*fineSkin)*(1.-.88*lip);
          vec3 q=pos0+vec3(.16,-.18,.13)*pos0.yzx+
            1.16*sin(pos0.zxy*.23+pos0*.13)+.18*sin(pos0.yzx*.84);
          vec3 uv=q/(${tileWidth}*skinDetail.z);
          vec4 xy=texture2D(poreMap,uv.xy);
          vec4 yz=texture2D(poreMap,uv.yz+vec2(.34,.62));
          vec4 zx=texture2D(poreMap,uv.zx+vec2(.67,.14));
          vec4 field=xy*w.z+yz*w.x+zx*w.y;
          float variation=.83+.43*sin(dot(q,vec3(.63,.53,.27))+.9*sin(q.y*.64))*sin(q.x*.38+.32*q.z);
          // Surface coordinates span the dry lid ridge and its wet return.
          // Move the chromatic boundary with the tissue, including blinks.
          float along=canthus.y;
          float toRim=canthus.x-2.51-.22*along*along+.044*sin(along*4.);
          float feather=clamp(.65*fwidth(toRim),.072,.42);
          float extent=(1.-smoothstep(2.26,3.98,abs(along)))*smoothstep(.0,.8,innerRim);
          float wetReturn=extent*smoothstep(-feather,feather,toRim);
          float amount=skinDetail.y*region*variation*(1.-.94*wetReturn);
          vec3 albedo=pores/vec3(.62,.31,.2);
          vec3 base=mix(vec3(1.),albedo,.87);
          vec3 average=texture2D(grain,coord.xy,3.3).rgb*w.z+texture2D(grain,coord.yz,3.3).rgb*w.x+texture2D(grain,coord.zx,3.3).rgb*w.y;
          vec3 highPass=(pores-average)/vec3(.62,.31,.2);
          vec3 colourDetail=max(vec3(.1),base+.87*(skinDetail.x-1.)*highPass*(1.-.51*fineSkin));
          #ifdef MOBILE_LIDS
            bool transferGrain=useTissue&&studyStage>=2;
            float onSkin=(1.-lip)*(1.-wetReturn);
            FaceGrain micro515=FaceGrain(vec3(1.),vec2(0.),0.);
            if(transferGrain){
              micro515=sampleFaceGrain(coord/grainScale,w,pos0,finish.y);
              colourDetail=mix(colourDetail,micro515.colour,onSkin);
            }
          #endif
          diffuseColor.rgb*=colourDetail;
          diffuseColor.rgb*=clamp(1.+amount*(.057*field.a-.49*field.b),.42,1.12);
          #ifdef MOBILE_LIDS
            if(!useTissue)
          #endif
          diffuseColor.rgb*=mix(vec3(1.),vec3(.83,.61,.59),front*(.5*under+.75*lid));
          // Retain the original tint only in the legacy and diagnostic materials.
          #ifdef MOBILE_LIDS
            if(!useTissue||studyStage<4)
          #endif
          diffuseColor.rgb*=mix(vec3(1.),vec3(1.,.73,.73),cheek*front);
          ${paintGLSL}
          // Narrow furrows in the rest coordinates stretch with the vermilion.
          // Suppress unresolved detail at portrait scale and at grazing angles.
          float xLip=pos0.x*(1.-.009*(p.y+61.));
          float phase=7.2*xLip+1.9*sin(1.05*xLip+.35*sin(.75*p.y))+
            1.02*sin(2.4*xLip+.39*p.y)+.54*sin(.86*p.y+.71*xLip)+1.2*highPass.r;
          float fold=smoothstep(.22,.96,cos(phase));
          float groove=(1.-lipStudy)*lipTexture*lip*smoothstep(19.,26.,p.z)*(1.-smoothstep(.85,2.95,fwidth(phase)))*
            fold*(.52+.22*sin(p.y*1.03+xLip*.59)+.22*cos(.33*p.y+5.*xLip));
          diffuseColor.rgb*=1.-.16*groove;
          // Compression against the crescent at the scleral end of the
          // return. Keep both ridges stable as the angular size changes.
          float meniscus=0.,wetHeight=0.;
          if(wetReturn>0.){
            float pinkAxis=canthus.x-4.46+.085*along*along+.10*along+.045*sin(along*5.);
            float foldLine=exp(-pow(abs(toRim-.115)/(.12+feather),2.));
            float plica=exp(-pow(abs(pinkAxis)/(.16+.48*feather),2.));
            float valley=exp(-pow(abs(pinkAxis+.31)/(.16+.37*feather),2.));
            vec2 lobe=(canthus-vec2(3.54,-.32))/vec2(.59,1.07);
            float caruncle=exp(-dot(lobe,lobe));
            meniscus=exp(-pow(abs(toRim-.34)/(.072+.52*feather),2.));
            vec3 pink=mix(vec3(.267,.069,.061),vec3(.359,.146,.114),caruncle+.54*plica);
            pink=mix(pink,vec3(.26,.143,.126),smoothstep(.10,.82,pinkAxis));
            pink*=(.88+.20*field.a+.44*highPass.r)*(1.-.29*foldLine-.32*valley);
            pink*=1.-.32*smoothstep(-.4,1.9,along);
            diffuseColor.rgb=mix(diffuseColor.rgb,pink,.94*wetReturn);
            wetHeight=wetReturn*(.12*plica-.07*valley+.23*caruncle+.057*meniscus);
          }
          float edgeHair=hairline(pos0);
          float scattered=clamp(highPass.r*3.+1.9*(field.b-.05),-1.,1.);
          float rootCover=smoothstep(-4.,9.,edgeHair+2.*scattered)*hairEdge.x;
          rootCover*=clamp(.97+.44*scattered*(1.-smoothstep(0.,11.,edgeHair)),.42,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,fibreColour*.34,rootCover);
        `}
      `)
    // A grazing rim light must not light the inside of a closed mouth.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float mouthShade=smoothstep(.15,.74,ao)*(1.-smoothstep(8.,20.,abs(p.y+61.)))*smoothstep(6.,16.,p.z);
      #ifdef MOBILE_LIDS
        if(useTissue&&studyStage>=3){
          // The studio key and the projector are mutually exclusive.
          // Its direction, fragment normal and half vector are in view space.
          #if NUM_SPOT_LIGHTS > 0
            vec3 keyLight=normalize(spotLights[0].position+vViewPosition);
            sun=normalize(beamLocal);
          #else
            vec3 keyLight=directionalLights[0].direction;
            sun=distantSun;
          #endif
          vec3 halfVector=normalize(keyLight+normalize(vViewPosition));
          float nl=dot(normal,keyLight);
          float wrap=complexion.w*(.24+.14*softness)*.68;
          float sky=clamp(.65+.28*normal.y+.30*normal.z,.28,1.14);
          float broad=clamp(1.02+.46*sun.x*localSkinPoint.x/70.+.12*sun.y*localSkinPoint.y/65.,.56,1.30);
          if(studyStage>=4){
            // Carry the 5.15 lateral falloff onto the actual temple, also
            // outside the bony support grid. Distances are head-space mm.
            vec3 P=localSkinPoint;
            float eyeZ=P.x<0.?eyeDepths.x:eyeDepths.y;
            float depth=(P.z-eyeZ-sphere.x)/34.;
            float side=smoothstep(-7.,34.,abs(P.x)-anatomy.x);
            vec3 liveN=toHead*(normalize(vNormal)*mat3(viewMatrix));
            float recede=side*smoothstep(.30,1.10,abs(liveN.x))*.70;
            // The inverse square approximation in 5.15 is local to the
            // socket. Continue with a wider emitter on the curved skull.
            float range=clamp(depth,-.51,0.)*side*.54;
            float incidence=sq(max(0.,dot(normalize(vNormal),keyLight)));
            float skylight=inverseTransformDirection(normalize(vNormal),viewMatrix).y;
            sky=clamp(.59+.39*skylight+.30*liveN.z,.18,1.14)*(1.-.56*recede);
            broad*=(1.-.43*recede)*(1.+.36*(incidence-.46)*side)/sq(1.-range);
          }
          float access=max(.021,pow(1.-ao*(1.-.26*pinna),2.15))*(1.-.91*nostril);
          vec3 skinBase=diffuseColor.rgb*skinPigment(vec3(.81818,.55228,.40175),1.)/vec3(.43415,.20508,.14126);
          // In a dark room only the key can feed local bounce or
          // subsurface return. Shielded surfaces have no studio fill.
          if(studyStage==5){
            sky*=directVisibility*smoothstep(-.25,.25,nl);
          }
          float specMask=1.-.99*max(mouthShade,smoothstep(.03,.34,nasal));
          if(studyStage>=4){
            // Carry the actual deformed surface into the orbital calculation.
            // Resolve once, after the hinge, wet return and material are known.
            headSkin=SurfaceInput(skinBase/access,normalize(toHead*(normal*mat3(viewMatrix))),
                                  roughnessFactor,access,wrap,sky,broad,specMask);
            outgoingLight=vec3(0.);
          }else{
            vec3 reflection=sheenSkin(dot(normal,halfVector),nl,roughnessFactor,access,directVisibility,1.);
            outgoingLight=(lightSkin(skinBase,nl,wrap,sky,directVisibility,broad,1.)+reflection*specMask)*finish.x;
          }
        }else
      #endif
      outgoingLight-=totalSpecular*.99*max(mouthShade,smoothstep(.03,.34,nasal));
      ${clay?'':`
        // Static AO was baked on a closed mouth. Let a little light return
        // from the exposed enamel to the moist undersurface of the lips.
        if(wetReturn>.001){
          // Broad reflected source on the tear film and tiny highlights
          // on the raised plica and the meniscus along the lower bank.
          float wetLight=max(dot(normal,normalize(normalize(vViewPosition)+vec3(-.25,.55,.80))),0.);
          float sheen=.125*pow(wetLight,21.)+.69*pow(wetLight,127.);
          float beads=.38+.62*smoothstep(-.09,.12,highPass.r+.07*sin(29.*canthus.x+9.*along));
          float strip=meniscus*(1.-smoothstep(-2.,-.48,along))*(.24+.32*beads);
          outgoingLight+=vec3(1.,.90,.83)*wetReturn*mucosalWet*(strip+sheen*beads);
        }
        if(study>0.){
          // A narrow source across the moist, outward-turned lip.
          vec3 ray=reflect(-normalize(vViewPosition),normal);
          float panel=exp(-pow(abs((ray.y-.44)*6.8),2.))*smoothstep(.2,.8,ray.z);
          float wet=study*exposed*(.05+.95*inside)*lipGloss;
          // Broad reflected light on the free margin as it rolls out.
          float turned=study*lipTension*(1.-topBank)*smoothstep(17.,25.,p.z);
          float rimLight=lipBell((lipAxis+2.2)/2.05);
          outgoingLight+=turned*(vec3(.061,.026,.036)*rimLight*(.86+.44*pigmentNoise)+vec3(.028,.016,.018));
          outgoingLight+=vec3(.16,.137,.134)*panel*wet*(1.-pits)*(.48+.84*furrow.a);
          outgoingLight+=vec3(.09,.036,.048)*study*(.62+.38*topBank)*(1.-.53*ao)*(.92+.136*variation+.35*pigmentNoise);
        }
        float returnLight=mouthShade*(1.-smoothstep(4.,20.,p.x))*lipBounce;
        outgoingLight+=vec3(.030,.006,.0045)*returnLight*(.86+.14*variation);
      `}
      #include <opaque_fragment>
    `)
    if(!clay)shader.fragmentShader=shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>','#include <shadowmap_pars_fragment>\n'+skinShadow)
      .replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin
        .replace('getShadow( directionalShadowMap','skinShadow( directionalShadowMap')
        .replace('getShadow( spotShadowMap','skinShadow( spotShadowMap'))
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+amount*(.21*field.b-.085*field.a-.038*nose)+.10*(skinDetail.x-1.)*highPass.g+.25*rootCover,.26,.9);
        #ifdef MOBILE_LIDS
          if(transferGrain)roughnessFactor=clamp(roughnessFactor+onSkin*micro515.rough,.20,.95);
        #endif
        roughnessFactor=mix(roughnessFactor,.24,lip*lipGloss)+.055*groove;
        ${roughnessGLSL}
        roughnessFactor=mix(roughnessFactor,.42-.23*min(1.,mucosalWet)+.035*field.b,wetReturn);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
      vec3 sx=cross(dv,normal),sy=cross(normal,du);
      float h=dot(pores,vec3(.45,.4,.15))-.125*groove;
      float det=max(.00001,abs(dot(du,sx)));
      vec3 gradient=(dFdx(h)*sx+dFdy(h)*sy)/det;
      vec2 center=vec2(128./255.);
      vec3 slope=vec3(xy.rg-center,0.)*w.z+vec3(0.,yz.rg-center)*w.x+vec3(zx.rg-center,0.).yzx*w.y;
      vec3 local=(dot(dFdx(q),slope)*sx+dot(dFdy(q),slope)*sy)/det;
      vec3 micro=(1.-.76*wetReturn)*.135*skinDetail.x*gradient/(1.+.8*length(gradient));
      #ifdef MOBILE_LIDS
        if(transferGrain)micro=mix(micro,(micro515.delta.x*sx+micro515.delta.y*sy)/det,onSkin);
      #endif
      vec3 wetSlope=(dFdx(wetHeight)*sx+dFdy(wetHeight)*sy)/det;
      normal=normalize(normal-micro-1.23*amount*local/(1.+length(local))-wetSlope/(1.+.5*length(wetSlope)));
      ${normalGLSL}
    `)
  }
  m.customProgramCacheKey=()=>clay?'clay':'skin'
  return m
}
