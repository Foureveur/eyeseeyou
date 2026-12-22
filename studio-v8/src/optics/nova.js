import {originGLSL} from './origin.js'
import {apertureGLSL} from './aperture.js'

// Port of EyeSeeYou V5.23 globe.glsl. Local coordinates, independent of
// the face mesh's UV layout. Iris and veins rotate, tear margins do not.
export const vertex = /* glsl */ `
varying vec3 eyePoint;
#ifdef CONJUNCTIVAL_RETURN
attribute vec3 lacrimal;
attribute vec3 lacEdge;
varying vec3 liningGap;
varying vec3 foldCoord,foldNormal;
#endif
void main(){
    eyePoint = position;
#ifdef CONJUNCTIVAL_RETURN
    foldCoord = lacrimal;
    liningGap = lacEdge;
    foldNormal = normal;
#endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`

export const fragment = /* glsl */ `
varying vec3 eyePoint;
#ifdef CONJUNCTIVAL_RETURN
varying vec3 liningGap;
varying vec3 foldCoord,foldNormal;
#endif
uniform sampler2D irisMap, veinsMap, studioMap;
uniform vec4 opticsLab; // model, apex-to-iris distance in mm, fibre depth, studio exposure
uniform bool flipped, linearIris, originEye;
uniform float meshRadius, filmMoisture;
#ifdef CORNEAL_DOME
uniform float domeGain;
#endif
uniform float pupil, irisRadius, limbus, side, blink, cutX;
uniform vec3 observer, sun;
uniform vec4 irisTone;       // tint, melanin, saturation, relief
uniform vec2 irisBand;       // limbic half-intensity position and feather
uniform vec3 whiteEye;       // vascularity, luminance, warm/cold balance
uniform vec3 highlights;     // studio intensity, window scale, tear glint
uniform vec2 gaze, span;
uniform vec2 lids[LID_SEGMENTS+1];

float saturate1(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
float hash21(vec2 a){
    vec3 p=fract(vec3(a.xyx)*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float grain(vec2 a){
    vec2 i=floor(a), f=fract(a);
    f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),
               mix(hash21(i+vec2(0.,1.)),hash21(i+1.),f.x),f.y);
}
mat3 eyeBasis(){
    vec2 a=gaze*radians(vec2(28.,20.));
    vec3 z=vec3(sin(a.x)*cos(a.y),sin(a.y),cos(a.x)*cos(a.y));
    vec3 x=normalize(vec3(1.,0.,0.)-z.x*(z+vec3(0.,0.,1.))/(1.+z.z));
    return mat3(x,cross(z,x),z);
}
vec2 rotate2(vec2 a,float v){
    float c=cos(v), b=sin(v);
    return mat2(c,b,-b,c)*a;
}

${apertureGLSL}

// The radial atlas reserves its innermost 31% for the pupil. Stretch
// stromal fibres as the aperture changes and leave the limbus fixed.
vec2 fiberUV(vec2 ir,float opening) {
    float r=length(ir);
    float u=saturate1((r-opening)/(1.-opening));
    float material=.31+.665*u+.085*(opening-.35)*sin(u*3.14159);
    float angle=side>0. ? 1.967+.037*ir.x : -.218;
    vec2 uv=vec2(.495,.496)+rotate2(ir/max(r,.0001),angle)*(.49*material);
    if(flipped)uv.y=1.-uv.y;
    return uv;
}
vec3 fibers(vec2 uv) {
    vec3 raw=texture2D(irisMap,uv).rgb;
    // V5 uses the uncorrected photographic values before pigmentation.
    return linearIris ? pow(max(raw,vec3(0.)),vec3(1./2.2)) : raw;
}
float stroma(vec2 uv){return dot(fibers(uv),vec3(.43,.48,.09));}

vec3 irisColor(vec2 plane, vec2 slope, vec3 light, float aa) {
    float radial=length(plane);
    vec3 hole=apertureField(plane,radial);
    vec2 tissue=plane-hole.yz;
    float opening=pupil, tissueR=length(tissue), warp=0., lip=0.;
    if(aperture.y>0.) {
        float reach=(1.-smoothstep(.0,.54,abs(hole.x)))*(1.-smoothstep(.88,1.,radial));
        opening=mix(pupil,clamp(tissueR-hole.x,-.4,.96),reach);
        warp=aperture.y*saturate1(aperture.x+length(pupilAxes.xy-1.)+length(pupilOffset));
        opening=mix(opening,min(.14,pupil),.47*warp*(1.-smoothstep(.64,.99,radial)));
        lip=warp*exp(-abs(hole.x)*16.);
    }
    vec2 uv0=fiberUV(tissue,opening);
    vec2 shift=slope*(.32*(stroma(uv0)-.32)*irisTone.w/((originEye?meshRadius:15.7)*irisRadius));
    vec2 uv=fiberUV(tissue+shift,opening);
    vec2 e=vec2(.0021,0.);
    vec2 grad=vec2(stroma(uv+e)-stroma(uv-e),stroma(uv+e.yx)-stroma(uv-e.yx));
    if(flipped)grad.y=-grad.y;
    vec3 pigment=mix(fibers(uv),fibers(fiberUV(tissue-.043*slope,opening)),.16*irisTone.w);
    // Three strata at different depths along the refracted view ray.
    // The projected light ray tests how much the upper fibres occlude
    // the pigment below them. Depth is inferred, not a measured height map.
    float layers=originEye?0.:opticsLab.x*opticsLab.z;
    if(layers>0.) {
        float path=layers*irisTone.w*.43/max(.9,15.7*irisRadius);
        float relief=stroma(uv);
        vec2 under=tissue-slope*path*(.44+.51*relief);
        vec3 middle=fibers(fiberUV(under,opening));
        vec3 deep=fibers(fiberUV(under-.71*path*slope,opening));
        float canopy=stroma(fiberUV(under+path*light.xy,opening));
        float shelter=clamp(1.0+.92*(relief-canopy),.59,1.32);
        float blendWeight=min(layers,1.)*(1.-smoothstep(.85,1.,radial));
        vec3 bed=(.64*middle+.36*deep)*shelter;
        pigment=mix(pigment,bed,.32*blendWeight*(1.-smoothstep(.17,.75,relief)));
        pigment*=1.+blendWeight*(.26*(relief-.22)+.078*irisTone.y);
    }
    if(warp>0.) {
        // A ring or crescent exposes the polar singularity of the radial
        // atlas. Use a small Cartesian patch of the same stroma there.
        vec2 q=rotate2(tissue+shift,side>0.?1.64:-.53);
        vec2 patchUV=vec2(.495+side*(.285+.119*tanh(3.9*q.x)),.496+.47*q.y);
        if(flipped)patchUV.y=1.-patchUV.y;
        float weight=smoothstep(.03,.81,warp)*(1.-smoothstep(.11,.49,tissueR));
        pigment=mix(pigment,fibers(patchUV),weight);
        grad*=1.-.72*weight;
    }
    float fiber=clamp(1.+irisTone.w*dot(grad,rotate2(light.xy,side>0.?1.967:-.218))*1.65,.53,1.8);
    float caustic=.92-.69*dot(plane,light.xy);
    float r=length(plane+shift);
    float center=1.-irisBand.x;
    float feather=max(originEye?.00001:.79*aa,irisBand.x*irisBand.y);
    float absorption=limbus*smoothstep(center-feather,center+feather,r);
    float sourceRadius=length(uv-vec2(.495,flipped?.504:.496))/.49;
    float falloff=.45*smoothstep(.82,1.,sourceRadius);
    float nativeBand=.29*smoothstep(.78,.97,r);
    if(!originEye)pigment/=1.-falloff*(1.-saturate1(absorption/max(.0001,nativeBand)));
    float val=dot(pigment,vec3(.32,.54,.14));
    pigment=max(vec3(.0),mix(vec3(val),pigment,irisTone.z));
    if(originEye) {
        vec3 tint=irisTone.x<0.?vec3(.57,.98,1.23):vec3(1.14,.72,.44);
        pigment=mix(pigment,val*tint,abs(irisTone.x)*smoothstep(.35,.76,r));
    } else {
        pigment=mix(pigment,val*vec3(1.14,.72,.44),.18*smoothstep(.35,.76,r));
        vec3 tint=irisTone.x<0.?vec3(.39,.97,1.48):vec3(1.29,.94,.33);
        pigment=mix(pigment,val*tint,abs(irisTone.x)*mix(.48,1.,smoothstep(.24,.63,r)));
    }
    vec3 color=pow(pigment,vec3(2.15))*fiber*max(.35,caustic)*(1.-absorption)*mix(.58,1.16,saturate1(light.z));
    float thickness=irisTone.y*(.82+.24*smoothstep(.42,.94,r)+.30*(.48-val));
    color*=exp(-vec3(1.02,1.90,2.32)*thickness);
    color*=vec3(1.+.17*lip,1.-.11*lip,1.-.26*lip)*(1.-.59*lip*lip);
    float penumbra=max(.0075,.55*min(.14,fwidth(hole.x)))+.087*pupilEdge.y*aperture.y;
    float mask=smoothstep(.0035-penumbra,.0035+penumbra,hole.x);
    return mix(vec3(.0026,.0019,.0015),color,mask);
}

vec3 studio(vec3 R, vec3 normal, float rough) {
    vec3 X=normalize(cross(vec3(0.,1.,0.),sun));
    vec2 q=vec2(dot(R,X),dot(R,cross(sun,X)))-vec2(side*.012,0.);
    vec2 d=abs(q)-vec2(.188,.126)*highlights.y;
    float b=max(d.x,d.y);
    float front=smoothstep(.6,.9,dot(R,sun));
    float panel=front*(1.-smoothstep(-rough,rough,b));
    float grid=smoothstep(.003,.017+rough,abs(q.x+.052*highlights.y));
    float fringe=grain(originEye?vec2((q.x+.51*q.y)*48.,side*1.41):R.xy*48.+side);
    panel*=1.-smoothstep(.025,.146,q.y)*(.24+.69*fringe);
    vec3 env=vec3(1.,.945,.84)*panel*(5.+37.*grid)*(.9+.9*q.y);
    if(originEye)env+=vec3(1.,.82,.64)*front*(4.*bell(length(q)*4.3)+1.2*bell(length(q)*2.));
    else env+=vec3(1.,.82,.64)*front*(4.*bell(length(q)*3.)+.31*bell(length(q)*1.5));
    vec2 r=R.xy-vec2(.72,.15);
    env+=vec3(.64,.79,1.)*smoothstep(.3,.55,R.z)*(16.*bell(length(r)*43.)+1.6*bell(length(r)*8.));
    env+=vec3(.27,.34,.45)*smoothstep(-.29,.5,R.y)*(1.-smoothstep(.25,.55,abs(R.x)));
    if(!originEye && opticsLab.x>.5 && opticsLab.w>0.) {
        vec3 d=vec3(dot(R,X),dot(R,cross(sun,X)),dot(R,sun));
        vec3 room=vec3(d.x,.9483*d.y+.3174*d.z,.9483*d.z-.3174*d.y);
        vec2 latlong=vec2(.65225+atan(room.x,room.z)*.15915494,.5+asin(clamp(room.y,-1.,1.))*.31830989);
        vec4 hdr=texture2D(studioMap,latlong,.35);
        vec3 radiance=hdr.rgb*(112.*hdr.a*hdr.a);
        // Keep a separately scalable studio card, and let the softboxes
        // travel in perspective across the wet surface as the observer moves.
        // Flag the fill lamp on the right, retaining a weaker catchlight.
        radiance*=.84-.68*smoothstep(.22,.81,d.x);
        radiance*=.38+.62*smoothstep(-.43,.26,room.y);
        env*=mix(1.,.46,min(1.,opticsLab.w));
        env+=radiance*opticsLab.w;
    }
    return env*(.025+.975*pow(1.-saturate1(dot(R,normal)),5.));
}

// y values and local slopes; both edges sampled in one lookup. The top
// slope orients the penumbra when the eye narrows or the head turns.
vec4 lidProfile(float u){
    float i=saturate1(u)*float(LID_SEGMENTS);
    int k=min(int(i),LID_SEGMENTS-1);
    vec2 a=lids[k],b=lids[k+1];
    vec2 left=lids[max(k-1,0)], right=lids[min(k+2,LID_SEGMENTS)];
    vec2 tangent=.5*mix(b-left,right-a,i-float(k));
    return vec4(mix(a,b,i-float(k)),tangent*float(LID_SEGMENTS)/(span.y-span.x));
}

// Relief and analytic slopes of the medial fold in its own local frame.
// The wet lip is a narrow ridge following the edge of a softer lobe.
vec3 ridge(vec2 point,vec2 size,float dxdy){
    vec2 k=point/size, slope=-2.*k/size;
    return exp(-dot(k,k))*vec3(1.,slope.x,slope.y+dxdy*slope.x);
}
vec3 plica(vec3 color,vec3 p,vec3 ray,float x,float gap,float direct,float contact,float aa){
    float origin=side>0.?lids[0].x:lids[LID_SEGMENTS].x;
    float y=(p.y-origin)*15.7-.18+.2*blink;
    vec2 uv=vec2(x,y)+side*vec2(.71,2.38);
    float fine=grain(uv*10.)-.5, folds=grain(uv*3.)-.5;
    float crease=x-1.72+.21*sq(y+.14)+.08*folds+.04*fine;
    float bend=.42*(y+.14);
    vec3 lobe=ridge(vec2(x-.91-.16*y,y),vec2(.86,.74),-.16);
    vec3 groove=ridge(vec2(crease+.24,y),vec2(.10,.99),bend);
    vec3 lip=ridge(vec2(crease,y),vec2(.19,1.1),bend);
    vec3 relief=.31*lobe-.046*groove+.115*lip;
    vec2 slope=relief.yz+vec2(.094*folds+.12*fine,.16*fine);
    vec3 normal=normalize(p+vec3(-side*slope.x,-slope.y,0.));
    float diffuse=.20+.80*saturate1(.72*dot(normal,sun)+.28);
    vec3 pink=vec3(.57,.19,.15)*(.90+.16*folds+.24*fine)*diffuse;
    pink*=mix(.32,1.,direct)*(.48+.52*contact)*(1.-.27*groove.x);
    float highlight=saturate1(dot(normal,normalize(sun-ray)));
    float glint=pow(highlight,2.4/sq(.083+aa*.37))*(.36+.44*lobe.x+.24*lip.x);
    pink+=vec3(.88,.77,.71)*smoothstep(.03,.38,gap)*(glint+.066*pow(highlight,25.));
    return mix(color,pink,1.-smoothstep(-.25,.78,crease));
}

${originGLSL}

vec3 eyeRadiance(){
    vec3 p=normalize(eyePoint);
    // Keep the sphere's sub-triangle interpolation on the sclera. Rays on
    // the protruding surface must originate on the cap, not back inside it.
#ifdef CORNEAL_DOME
    if(originEye && dot(eyePoint,eyePoint)>1.00001)p=eyePoint;
#endif
    mat3 M=eyeBasis();
    vec3 local=transpose(M)*p;
    vec3 ray=normalize(p-observer);
    float pixelSize=clamp(max(length(dFdx(p)),length(dFdy(p))),.0002,.12);
    float u=(p.x-span.x)/(span.y-span.x);
    vec4 lid=lidProfile(u);
    vec2 dist=(lid.xy-p.y)*vec2(1.,-1.)*inversesqrt(vec2(1.)+lid.zw*lid.zw);
    vec2 gap=max(vec2(0.),dist)*15.7;
    float t=clamp((2.*u-1.)*side,-1.,1.);
    float corner=min(u,1.-u)*(span.y-span.x)*15.7;
    // Exposed anatomy must not inherit the removed skin's tear line
    // or a black occlusion band when the hidden eyelid closes.
    bool exposed=p.x>cutX;
    if(originEye)return originGlobe(p,M,ray,lid,t,exposed,pixelSize);
    if(exposed)gap=vec2(4.);
    float rimGap=min(gap.x,gap.y);

    // Keep the sphere as the eyelid collision surface. Intersect a virtual
    // anterior cap along the real view ray so the iris has binocular parallax.
    // The conic join follows iris size, including a wider stylised iris.
    float extent=clamp(1.09*irisRadius+.017,.43,.965);
    float apex=1.+1.84/15.7;
    float centerZ=(apex*apex-1.)/(2.*(apex-sqrt(1.-extent*extent)));
    float radius=apex-centerZ;
    vec3 C=M[2]*centerZ;
    float along=dot(p-C,ray);
    float discr=along*along+radius*radius-dot(p-C,p-C);
    vec3 cap=p-ray*(along+sqrt(max(.00001,discr)));
    vec3 Nc=normalize(cap-C);
    vec3 V=transpose(M)*refract(ray,Nc,1./1.376);
    vec3 origin=transpose(M)*cap;
    float depth=5.18;
    if(opticsLab.x>.5) {
        // Posterior curved interface. The outer cap scales with the
        // stylised iris. Its inner radius keeps the same ratio.
        float rearRadius=radius*(6.8/7.7);
        vec3 posterior=vec3(0.,0.,apex-.53/15.7-rearRadius);
        vec3 delta=origin-posterior;
        float b=dot(V,delta);
        float disc=b*b-dot(delta,delta)+rearRadius*rearRadius;
        float path=-b-sqrt(max(0.,disc));
        vec3 back=origin+V*path;
        vec3 inner=refract(V,normalize(back-posterior),1.376/1.336);
        if(disc>.00001 && path>0. && path<.16 && inner.z<-.05){
            origin=back;
            V=inner;
        }
        depth=opticsLab.y;
    }
    vec2 slope=V.xy/min(-.18,V.z);
    vec2 plane=(origin.xy+(apex-depth/15.7-origin.z)*slope)/irisRadius;
    float radial=length(plane);
    float aa=clamp(fwidth(radial),.0001,.14);
    float zone=smoothstep(-.04,.045,along+sqrt(max(.00001,discr)))*
        smoothstep(.0,.02,discr)*smoothstep(.02,.23,local.z);
    vec3 N=normalize(mix(p,Nc,zone));
    vec2 angular=vec2(atan(local.x,max(-.87,local.z)),asin(clamp(local.y,-1.,1.)));
    vec2 vesselUV=vec2(.5)+angular*vec2(.19*side,.28)+side*vec2(.014,.064);
    float veins=texture2D(veinsMap,vesselUV).r;
    float blush=smoothstep(.34,1.,abs(t));
    vec3 sclera=mix(vec3(.58,.592,.603),vec3(.58,.36,.33),blush);
    sclera*=mix(vec3(1.),vec3(.85,.25,.19),saturate1(whiteEye.x*veins*(.52+1.13*blush)));
    sclera*=whiteEye.y*vec3(1.+.25*whiteEye.z,1.-.1*whiteEye.z,1.-.23*whiteEye.z);
    sclera*=vec3(.28,.25,.24)+vec3(.7,.74,.78)*saturate1(dot(p,sun)*.65+.35);
    float edge=max(.065,aa);
    float ring=1.-smoothstep(1.-edge,1.+max(.23,edge),radial);
    sclera*=mix(vec3(1.),vec3(.5,.63,.74),zone*ring*smoothstep(0.,.29,limbus));
    vec3 iris=irisColor(plane,slope,transpose(M)*sun,aa);
    float coverage=zone*(1.-smoothstep(1.-edge,1.+edge,radial+.019*(grain(p.xy*94.)-.5)));
    vec3 color=mix(sclera,iris,coverage);

    vec2 north=normalize(vec2(-lid.z,1.));
    float lit=smoothstep(-.44,1.,dot(north,sun.xy));
    float stand=1.16-.37*zone;
    float offset=stand*(.27+1.5*lit)/max(.76,sun.z);
    float width=.63+.64*stand;
    float shade=1.-smoothstep(-1.78,1.78,(gap.x-offset)/width);
    float direct=.055+.945*exp(-shade*(.74+1.56*lit));
    float contact=(1.-.82*exp(-rimGap*2.4))*(1.-.44*t*t);
    color*=max(.01,contact*direct);
    color+=vec3(.014,.004,.002)*(1.-direct)*contact*(1.-coverage);

    float open=smoothstep(.0,1.9,gap.x)*smoothstep(.05,.46,rimGap);
    vec3 R=reflect(ray,N);
    float feather=.023+.062*(1.-zone)+min(.055,.54*pixelSize);
    if(opticsLab.x>.5) {
        // Upper eyelid shades the reflected environment too. Use its
        // measured tangent so the boundary follows asymmetric blinks.
        float horizon=dot(north,R.xy)*1.86/max(.50,R.z);
        open*=.12+.88*smoothstep(-.64,.82,gap.x-horizon);
        // A cap blended into the sclera sweeps some reflection directions
        // twice. Suppress the sharp return on the rough limbal join.
        open*=1.-.985*smoothstep(.69,1.,radial);
    }
    color+=studio(R,N,feather)*open*mix(.087,1.,zone)*highlights.x;

    // The pink medial crescent stays anchored to the canthus. The lower
    // tear meniscus catches the light even while the lids close.
    float nasal=(1.+t)*.5*(span.y-span.x)*15.7;
    float speck=grain(vec2(p.x*220.+side,2.7*gap.y));
    if(!exposed&&nasal<2.8)color=plica(color,p,ray,nasal,rimGap,direct,contact,pixelSize*15.7);
    float trail=grain(vec2(p.x*49.,side*11.));
    float wet=bell((gap.y-.117-.036*trail)/(.034+pixelSize*6.6));
    float light=.65+.35*bell((t+sun.x*.61)/.45);
    float glint=(.012+pow(trail,3.)*(.24+.80*speck))*wet*light;
    glint+=.095*(1.-smoothstep(.0,2.38,corner))*bell((gap.y-.16)/(.056+pixelSize*9.))*sq(.22+.89*speck);
    color+=vec3(1.,.93,.84)*glint*smoothstep(.11,.72,gap.x)*smoothstep(.01,.08,gap.y)*highlights.z;
    if(!exposed)color*=1.-.52*smoothstep(.83,1.,blink);
    return color;
}
void main(){
    #ifdef USE_PROJECTOR
      #define PROJECTOR_BEFORE_FILM
      vec3 color=irradianceRatio()*eyeRadiance()*vec3(1.0196,1.,.972);
    #else
      vec3 color=eyeRadiance()*vec3(1.0196,1.,.972);
    #endif
    vec3 mapped=color*(1.+color*.21)/(1.+color*.89);
    gl_FragColor=vec4(mapped,1.);
    #ifdef CONJUNCTIVAL_RETURN
      gl_FragColor.a=liningGap.z;
    #endif
    #include <colorspace_fragment>
}`
