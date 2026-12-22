// Rubans sous-pixel. Chaque instance est un cil paramétrique indépendant.
layout(location=0) in vec4 root;  // tempe, rangée, signe orbite, paupière
layout(location=1) in vec4 hair;  // longueur, inclinaison, courbure, diamètre
uniform float steps;
uniform bool shadow;
out vec2 xy;
flat out float orb;
out vec3 ink;
out vec3 tint;
vec3 bend(float a,vec2 origin,float s,float top,float blink){
    float len=hair.x*finish.w;
    float outward=(.32*root.x+.162+hair.y*.78)*a+.104*root.x*a*a;
    float pitch=mix(.19+hair.y*.29,.043+hair.y*.38,top)-blink*mix(.02,.84,top);
    float rise=pitch*a+hair.z*a*a;
    vec3 pos=vec3(s*outward,root.w*rise,1.15*a-.38*a*a);
    return vec3(origin,0.)+len*pos;
}
void main(){
    float u=float(gl_VertexID/2)/steps;
    float edge=float((gl_VertexID%2)*2-1);
    float s=root.z, top=step(0.,root.w);
    vec4 g=eye(s);
    vec2 lid=margin(root.x,s,g);
    float y=mix(lid.y,lid.x,top);
    float dist=mix(.77,.37,top)*(1.-.52*smoothstep(.35,1.03,abs(root.x)));
    vec2 origin=vec2(root.x*s*widthOf(s), y+root.w*max(.06,dist+root.y));
    vec3 a=bend(u,origin,s,top,g.w);
    vec3 T=normalize(bend(u+.03,origin,s,top,g.w)-bend(u-.03,origin,s,top,g.w));
    // Projection parallèle de chaque cil sur le plan tangent au globe.
    float spread=0.;
    if(shadow) {
        vec2 shift=sun.xy/max(.52,sun.z);
        a.xy-=(a.z+.94)*shift;
        T.xy-=T.z*shift;
        spread=.155+.095*a.z;
    }
    vec2 side=normalize(vec2(-T.y,T.x)+.0001);
    // Une normale stable par ruban évite de replier la pénombre
    // lorsque la tangente projetée est presque nulle.
    if(shadow) side=normalize(vec2(sun.y,-sun.x)+vec2(.13,.01));
    float diameter=hair.w*(1.-pow(u,1.54));
    float aa=pixel();
    float width=diameter*.5+.66*aa+spread;
    vec2 pos=a.xy+side*edge*width;
    xy=pos; orb=s;
    gl_Position=vec4((pos+center(s)-view.zw)*2./view.xy,0.,1.);
    float shine=pow(max(0.,1.-sq(dot(normalize(sun+vec3(0,0,1)),T))),12.);
    tint=(vec3(.062,.035,.027)+vec3(.116,.089,.057)*shine+vec3(.07,.05,.024)*u)*finish.x;
    ink=vec3(edge,width/aa,(.91-.37*u)*min(1.,diameter/aa)*mix(.66,.94,top)*smoothstep(.0,.194,u));
    if(shadow){
        tint=vec3(.039,.015,.006);
        ink=vec3(edge,1.,.26*diameter/width*smoothstep(.0,.44,u));
    }
}
