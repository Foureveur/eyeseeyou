// The same skin sample supplies pigment, relief and roughness.
uniform float grainScale;
uniform vec3 shadowScale;
uniform vec2 eyeDepths;
float directVisibility=1.;
uniform mat3 toHead;
struct SurfaceInput {
    vec3 base;
    vec3 N;
    float rough,access,wrap,sky,broad,specular;
};
SurfaceInput headSkin;

vec3 skinPigment(vec3 texel,float high) {
    vec3 tint=mix(vec3(.82,.588,.449),texel,clamp(high,0.,1.4));
    return pow(max(tint,vec3(.012)),vec3(2.2))*vec3(.80,.79,.91);
}
float skinVariation(float high,float pore,float pigment,float signal){
    return max(.5,1.+high*(1.1*pore+.75*pigment+.03*signal));
}
float skinRoughness(float high,float pore,float signal){
    return high*(.13*signal-.68*pore);
}
struct FaceGrain {
    vec3 colour;
    vec2 delta;
    float rough;
};
// Compute gradients before discarding unused projections. Each chart has
// its own footprint, including through the overlap across the bridge.
void grainPlane(vec2 uv,float weight,vec2 stride,inout vec3 texel,inout vec4 taps,inout float signal){
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    if(weight<=0.)return;
    vec2 u=dx*stride.x,v=dy*stride.y;
    texel+=weight*textureGrad(skinMap,uv,dx,dy).rgb;
    taps+=weight*vec4(textureGrad(skinMap,uv-u,dx,dy).g,textureGrad(skinMap,uv+u,dx,dy).g,
                      textureGrad(skinMap,uv-v,dx,dy).g,textureGrad(skinMap,uv+v,dx,dy).g);
    signal+=weight*noise(uv*vec2(48.,57.));
}
FaceGrain sampleFaceGrain(vec3 uv,vec3 w,vec3 pos,float high){
    vec2 scale=max(vec2(.001),vec2(length(dFdx(pos)),length(dFdy(pos))));
    vec2 pitch=max(vec2(.036),scale);
    vec2 stride=pitch/scale;

    // Continue the stationary part of the 5.15 lid chart. Match the actual
    // eye frame in the overlap, then anchor the skin to the neutral mesh
    // (60 mm spacing) so expression changes carry the marks on the cheeks.
    float s=pos.x<0.?-1.:1.;
    vec4 origin=s<0.?originL:originR;
    float follow=(1.-smoothstep(22.,44.,abs(pos.y)))*(1.-smoothstep(56.,70.,abs(pos.x)));
    vec2 live=mat2(origin.z,-origin.w,origin.w,origin.z)*(localSkinPoint.xy-origin.xy);
    vec2 rest=pos.xy-vec2(30.*s,-.58);
    vec2 p=mix(rest,live,follow)-vec2(0.,.1*s);
    float t=clamp(lidT(p.x,s),-2.5,2.5);
    // Offset successive repetitions on the forehead and jaw without
    // removing low-frequency pigment or changing the grain with zoom.
    vec2 drift=(1.-follow)*1.7*sin(pos.yx*.083+pos.xy*.041+pos.z*.037);
    vec2 lateral=vec2(p.x*s+.047*t*clamp(p.y,-30.,30.),p.y+.53*t*t)+drift;
    vec2 outerUV=.5+(vec2(.074,.11)*variation(s)+lateral/vec2(39.,-32.))/grainScale;
    // A single, unmirrored chart crosses the midline, including when the
    // two eyes are tilted or shifted independently.
    vec2 face=mix(pos.xy+vec2(0.,.58),localSkinPoint.xy-.5*(originL.xy+originR.xy),follow);
    vec2 bridgeUV=.5+(vec2(-.043,.03)+(face+drift)/vec2(38.,-33.))/grainScale;
    float medial=1.-smoothstep(3.,14.5,abs(face.x));

    // Prefer a single projection on frontal skin. At grazing angles switch
    // smoothly to the original rest-space charts for temples, scalp and neck.
    float front=smoothstep(-43.,-15.,pos.z)*smoothstep(.015,.60,w.z);
    vec3 planes=(1.-front)*w/max(.00001,dot(w,vec3(1.)));
    const vec2 aspect=vec2(1.,-39./32.);
    vec3 texel=vec3(0.);
    vec4 taps=vec4(0.);
    float signal=-.5;
    grainPlane(outerUV,front*(1.-medial),stride,texel,taps,signal);
    grainPlane(bridgeUV,front*medial,stride,texel,taps,signal);
    grainPlane(uv.xy*aspect,planes.z,stride,texel,taps,signal);
    grainPlane(uv.yz*aspect,planes.x,stride,texel,taps,signal);
    grainPlane(uv.zx*aspect,planes.y,stride,texel,taps,signal);
    float pigment=dot(texel,vec3(.29,.55,.16))-.61;
    float pore=texel.g-dot(taps,vec4(.25));
    // Divide by the median texture colour so changing the portrait's
    // tint remains independent of the amplitude of the microrelief.
    vec3 avg=skinPigment(vec3(.81818,.55228,.40175),high);
    vec3 colour=skinPigment(texel,high)*skinVariation(high,pore,pigment,signal)/avg;
    return FaceGrain(colour,.047*high*(taps.yw-taps.xz)*scale/pitch,skinRoughness(high,pore,signal));
}

// V5.15 lighting equations. Local occlusion and transmitted light are
// separate from the visibility of the source. Never darken a screen edge.
vec3 lightSkin(vec3 base,float nl,float wrap,float sky,float visibility,float broad,float occlusion){
    float lambert=sat((nl+wrap)/(1.+wrap));
    vec3 scatter=vec3(.126,.038,.019)*complexion.w*bell((nl+.14)/(.32+.17*softness));
    return base*(vec3(.144,.151,.166)*sky+
       (.77*lambert*visibility+scatter*(studyStage==5?visibility:mix(.56,1.,visibility)))*broad)*occlusion;
}
vec3 sheenSkin(float nh,float nl,float rough,float occlusion,float visibility,float boost){
    float spread=sq(rough)+.13*softness;
    float gloss=pow(sat(nh),max(4.,5.6/sq(spread)));
    return vec3(.041,.037,.032)*gloss*occlusion*visibility*complexion.y*boost
             *sat(nl+.24)*(.25+.36/spread);
}
vec3 shadeHead(){
    vec3 H=normalize(sun+normalize(dermalView-localSkinPoint));
    float nl=dot(headSkin.N,sun);
    vec3 light=lightSkin(headSkin.base,nl,headSkin.wrap,headSkin.sky,directVisibility,headSkin.broad,headSkin.access);
    vec3 reflection=sheenSkin(dot(headSkin.N,H),nl,headSkin.rough,headSkin.access,directVisibility,1.);
    return (light+reflection*headSkin.specular)*finish.x;
}
vec3 filmResponse(vec3 linearRGB){
    vec3 c=max(vec3(0.),linearRGB)*vec3(1.0196,1.,.972);
    return c*(1.+c*.21)/(1.+c*.89);
}
