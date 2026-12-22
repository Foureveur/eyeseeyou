// Axes écran en mm. t > 0 vers la tempe dans les deux orbites.
precision highp float;
uniform vec4 view;             // étendue XY et centre
uniform vec2 size;
uniform vec4 lookL, lookR;     // x, y, pupille, blink
uniform vec4 lids;             // TL, BL, TR, BR (fermeture)
uniform vec4 anatomy;          // demi-écart, ouverture, inclinaison, rayon irien
uniform vec4 finish;           // peau, détails, humidité, longueur des cils
uniform vec4 grade;            // EV linéaire, chaleur, gain reflets, pigmentation
uniform vec4 layers;           // relief du stroma, réfraction, vaisseaux, ombres
uniform vec3 sun;
uniform float environment, time, breath, film, detail;
uniform sampler2D skinMap, irisMap, veinsMap, roomMap;
uniform bool room, skinContact;

float sat(float x){ return clamp(x,0.,1.); }
float sq(float x){ return x*x; }
float bell(float x){ return exp(-x*x); }
float pixel(){ return view.x/size.x; }
uniform float diagnostic, softness, asym;
uniform vec4 sphere, shapeL, shapeR, archL, archR, foldL, foldR;
uniform vec4 joinL, joinR;  // courbure nasale, temporale, hauteur centre, sillon lacrymal
uniform vec4 tearParams;    // volume caroncule, ménisque, éclat, film humide
uniform vec4 lashParams;
float variation(float s){return s*asym;}
vec4 shapeFor(float s){return s<0.?shapeL:shapeR;}
vec4 foldsFor(float s){return s<0.?foldL:foldR;}
vec4 joints(float s){return s<0.?joinL:joinR;}
#define SCULPTED_LIDS
uniform highp sampler2D profileMap;
uniform vec4 axisL,axisR,tipOffsets;
uniform float socketShade;
uniform vec2 globeDepth;
uniform vec4 faceForm; // cranial arc, temple recession, malar pad, framing
uniform vec3 skullForm; // temporal transition, orbital rim, malar height
// Local X is positive towards the temple. Match face.js in millimetres.
float headCurve(float x){
    float sag=-.0038*x*(2.*anatomy.x+x);
    float d=x-skullForm.x;
    float side=.5*(d+sqrt(d*d+12.25))*smoothstep(0.,12.,x);
    return faceForm.x*sag*inversesqrt(1.+sag*sag/196.)-.62*faceForm.y*side;
}
float outerSupport(float x){
    float d=max(x-sphere.x,0.);
    float factor=x<0.?smoothstep(sphere.x,sphere.x+10.,-x):1.08*d*d/(26.+d*d);
    return headCurve(x)*factor;
}
// Same frame as socketOffset in membrane.js. Local optical intersections
// use the globe's centre. Only the resulting depth is in the skull frame.
float socketOffset(vec2 p,float s){
    float depth=s<0.?globeDepth.x:globeDepth.y;
    return outerSupport(p.x*s)-depth*(1.-smoothstep(.80,1.46,dot(p,p)/sq(sphere.x)));
}
// The depth plate spans the recessed temples and the ridge of the nose.
// With a 12 mm radius, black = -8 mm and white = +24 mm.
float faceDepth(float z){return sat((z-sphere.x+20.)/32.);}
uniform float closedDome;
vec2 tips(float s){return s<0.?tipOffsets.xy:tipOffsets.zw;}
vec4 lidAxis(float s){return (s<0.?axisL:axisR)+vec4(0.,0.,tips(s));}
float widthOf(float s){return lidAxis(s).y;}
float lidT(float x,float s){return (x*s-lidAxis(s).x)/widthOf(s);}
vec2 center(float s){ return vec2(s*anatomy.x, joints(s).z+.1*variation(s)+breath*.091); }
vec3 eyeAxis(vec2 g){
    vec2 a=g*radians(vec2(28.,20.));
    return vec3(sin(a.x)*cos(a.y),sin(a.y),cos(a.x)*cos(a.y));
}
// Support commun de la conjonctive et des paupières. La pente se
// prolonge sans cassure en direction des deux commissures.
float ocularShell(vec2 p,out float shoulder,out float roll){
    float q=dot(p,p), limit=sq(sphere.x)*.70139;
    shoulder=sqrt(sq(sphere.x)-min(q,limit));
    float drop=shoulder-.395*sphere.x;
    roll=exp(-max(q-limit,0.)/(2.*shoulder*drop));
    return shoulder-drop*(1.-roll);
}
float corneaWeight(float cap,float shell,float facing,float radial){
    float zone=smoothstep(-.19,.18,cap-shell)*smoothstep(.48,.78,facing);
    return skinContact?zone*smoothstep(0.,.14*sphere.y,radial):zone;
}
vec4 eye(float s){ return s<0. ? lookL : lookR; }
float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Orthographic section of the cubic Bézier contours. Two nearest texel
// reads work on WebGL2 without an optional float filtering extension.
vec4 profileRow(float t,int row){
    int last=textureSize(profileMap,0).x-1;
    float x=(.5+.5*clamp(t,-1.,1.))*float(last);
    ivec2 ij=ivec2(min(int(x),last-1),row);
    return mix(texelFetch(profileMap,ij,0),texelFetch(profileMap,ij+ivec2(1,0),0),x-float(ij.x));
}
vec4 sectionAt(float t,float s){
    return profileRow(t,s>0.?1:0);
}
float lowerGap(float t,float s){
    vec2 gap=profileRow(t,2).xy;
    return s>0.?gap.y:gap.x;
}
vec2 margin(float t, float s, vec4 g) {
    vec2 close=s<0. ? lids.xy:lids.zw;
    vec4 profile=sectionAt(t,s);
    float span=shapeFor(s).y*max(0.,1.-t*t);
    float shift=g.x*s*.43*t*span;
    vec2 travel=profile.yz+vec2(shift,-shift-.45*g.y*span);
    // Une fois étalée, la paupière descend un peu plus au centre.
    // Les deux marges et les racines des cils partagent cette trajectoire.
    float aim=.99*closedDome, roomY=.82*max(0.,profile.z);
    float reach=aim*roomY*inversesqrt(sq(aim)+sq(roomY)+.0001);
    float bow=reach*smoothstep(.2,1.,g.w)*sq(max(0.,1.-t*t));
    vec2 shiftY=tips(s);
    float tug=(t<0.?shiftY.x:shiftY.y)*smoothstep(.54,1.,abs(t));
    return (profile.x-bow+tug)+vec2(1.,-1.)*max(vec2(0.),travel)*(1.-close);
}
uniform vec2 nose; // width and visibility
float medialWeight(float x){
    return 1.-smoothstep(0.,clamp(anatomy.x-13.5,4.,16.),abs(x));
}
float worldY(float y,float s){return y+joints(s).z+.1*variation(s);}
uniform bool inspectSkin;
float socket(vec2 p, float t, float s) {
    // In the forehead study only, move the installation's vignette
    // beyond the working area so it doesn't conceal the compressed skin.
    if(inspectSkin)return 1.-smoothstep(22.,26.,p.y);
    // Let the brow read in light before falling off into the installation.
    float vertical=mix(.062,.047,smoothstep(-3.,8.,p.y));
    float q=length(vec2(t*.617,(p.y+.25)*vertical));
    float old=(1.-smoothstep(.52,1.18,q))*(1.-smoothstep(1.2,1.72,abs(t)));
    float x=abs(anatomy.x+p.x*s),y=worldY(p.y,s);
    // Reveal the outer cheek and temporal slope. A single light pool is
    // continuous over the bridge, with a separate cut when the nose is off.
    float along=x/(anatomy.x+27.);
    float verticalSpan=(y>1.6?23.6:20.8)+3.*smoothstep(.72,1.,faceForm.w)*step(y,1.6);
    float radius=sqrt(sq(sq(along))+sq((y-1.6)/verticalSpan));
    float pool=1.-smoothstep(.51+.23*smoothstep(.72,1.,faceForm.w),1.,radius);
    float medialMask=1.-smoothstep(4.,max(9.,anatomy.x-5.),x);
    float connected=pool*mix(1.,nose.y,medialMask);
    // Keep a full lip of skin even for a very wide sculpted aperture.
    connected=max(connected,old*(1.-smoothstep(.94,1.22,abs(t)))*bell(p.y/8.));
    float reveal=faceForm.w;
    if(t>-.42)return mix(old,connected,reveal);
    // Wide, closely spaced sockets can overlap at the midline. Fade only
    // inside the gap between each sculpted inner corner and the centre.
    if(t< -1. && nose.y<.5){
        float gap=max(.001,anatomy.x+lidAxis(s).x-widthOf(s));
        // Curve the inner edge away from the brow and cheek.
        float inset=(1.-sat(x/gap))*(1.+2.5*sq((p.y+.25)*vertical));
        float separate=1.-smoothstep(.06,.76,inset);
        old*=mix(separate,1.,smoothstep(0.,.5,nose.y));
    }
    // Ease the separation out as the bridge becomes visible, including
    // transitions through the first few percent of visibility.
    float split=1.-smoothstep(.0,.48,nose.y);
    float innerEdge=t-min(.44,.22*sq((p.y+.25)*vertical));
    connected*=mix(1.,smoothstep(-1.51,-.89,innerEdge),split);
    // One light falloff in face space, continuing the two orbital pools.
    float bridge=1.-smoothstep(.14,1.,abs(y-1.)/(y>1.?22.:18.+4.*bell(x/6.)));
    float medial=1.-smoothstep(5.,min(24.,max(9.,anatomy.x-6.)),x);
    float fill=bridge*medial*nose.y*(1.-smoothstep(-.88,-.42,t));
    float framed=old+(1.-old)*fill;
    return mix(framed,connected,reveal);
}
