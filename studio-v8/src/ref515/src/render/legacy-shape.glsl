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
uniform bool room;

float sat(float x){ return clamp(x,0.,1.); }
float sq(float x){ return x*x; }
float bell(float x){ return exp(-x*x); }
float pixel(){ return view.x/size.x; }
float widthOf(float s){return 14.15+s*.12;}
vec2 center(float s){ return vec2(s*anatomy.x, .1*s+breath*.091); }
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
// La couture commune impose une occlusion complète, même en oblique.
// Son point bas est sous le centre du globe. La zone nasale s'aplatit.
vec2 margin(float t, float s, vec4 g) {
    vec2 close=s<0. ? lids.xy:lids.zw;
    float a=clamp(t,-1.,1.);
    float arch=pow(max(0.,1.-a*a),.837-.161*bell((a+.99)/.098));
    float tilt=anatomy.z+.11*s;
    float tear=bell((a+.86)/.09);
    float axis=tilt*a-.58-.16*tear;
    float seam=axis-arch*(2.85+.5*a-.16*s)+.06*sin(7.*a+s);
    float roof=8.91-1.16*a+.18*s+.14*cos(4.5*a-1.);
    float floorH=2.24+.92*a-.05*s+.11*cos(5.5*a);
    float pull=g.x*s*.43*a;
    float inner=smoothstep(-1.,-.66,a);
    float up=arch*(roof+pull)*mix(.77,1.,inner);
    float lo=arch*(floorH-pull-.45*g.y)*mix(1.7,1.,inner);
    return seam + vec2(up,-lo)*(1.-close)*anatomy.y;
}
float socket(vec2 p, float t) {
    float q=length(vec2(p.x*.047,(p.y+.8)*.076));
    return (1.-smoothstep(.42,1.16,q))*(1.-smoothstep(1.15,1.65,abs(t)));
}
