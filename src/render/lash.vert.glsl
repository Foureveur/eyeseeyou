// Rubans sous-pixel. Chaque instance est un cil paramétrique indépendant.
layout(location=0) in vec4 root;  // tempe, rangée, signe orbite, paupière
layout(location=1) in vec4 hair;  // longueur, inclinaison, courbure, diamètre
uniform float steps;
uniform float lowerFan;
uniform bool shadow;
out vec2 xy;
flat out float orb;
out vec3 ink;
out vec3 tint;
vec3 bend(float a,vec2 origin,float s,float top,float blink){
    float len=hair.x*max(.0001,finish.w)*mix(lashParams.z,1.,top);
    float fan=smoothstep(.22,.96,root.x)*top;
    float outward=(.29*root.x+.131+hair.y*lashParams.y*mix(1.67,1.12,top))*a+(.148*root.x+.105*fan)*a*a;
    float pitch=mix(.145+hair.y*.36+root.y*.52,.041+hair.y*.46+root.y*.72,top)-blink*mix(.02,.84,top);
    pitch-=(.33-.96*root.y)*fan*(1.-blink);
    float rise=pitch*a+hair.z*lashParams.x*a*a*(1.-.36*top*(1.-blink));
    // The lower fringe leaves the skin almost tangentially then curls
    // down. Keep the two rows independent, including during closure.
    float sweep=lowerFan*(1.-top);
    float reach=smoothstep(-.50,.69,root.x);
    // Avoid a cusp where a nearly perpendicular follicle turns down.
    // The thin central hairs turn sooner than the long temporal ones.
    float scatter=clamp(2.8*root.y,-.6,.6);
    float fanX=.21+.55*reach+hair.y*lashParams.y*1.24+.19*scatter;
    float fanY=.061+.22*scatter+.18*hair.y-.15*reach;
    float arch=hair.z*lashParams.x*(.72+.37*reach);
    float travel=.69+.33*reach+.07*sin(9.*root.x+root.z);
    outward=mix(outward,travel*a*(fanX-(.065+.18*reach)*a),sweep);
    rise=mix(rise,travel*a*(fanY+arch*a),sweep);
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
    float dist=foldsFor(s).x*mix(.77,.39,top)*(1.-.52*smoothstep(.35,1.03,abs(root.x)));
    float low=lowerFan*(1.-top);
    dist*=1.-.15*low;
    vec2 origin=vec2(s*(lidAxis(s).x+root.x*widthOf(s)), y+root.w*max(.06,dist+root.y*mix(1.67-.74*low,1.,top)));
    vec3 a=bend(u,origin,s,top,g.w);
    vec3 T=normalize(bend(u+.03,origin,s,top,g.w)-bend(u-.03,origin,s,top,g.w));
    // Projection parallèle de chaque cil sur le plan tangent au globe.
    float spread=0.;
    if(shadow) {
        vec2 shift=sun.xy/max(.52,sun.z);
        a.xy-=(a.z+.94)*shift;
        T.xy-=T.z*shift;
        spread=(.155+.095*a.z)*softness;
    }
    vec2 side=normalize(vec2(-T.y,T.x)+.0001);
    // Une normale stable par ruban évite de replier la pénombre
    // lorsque la tangente projetée est presque nulle.
    if(shadow) side=normalize(vec2(sun.y,-sun.x)+vec2(.13,.01));
    float emergence=smoothstep(.0,.22,u);
    float diameter=hair.w*lashParams.w*(1.-pow(u,1.54))*(.86+.19*emergence);
    // A little optical blur along the shaft prevents a cut-paper silhouette.
    float aa=sqrt(sq(pixel())+sq(.033+.021*u+.013*abs(root.y)));
    float width=diameter*.5+.66*aa+spread;
    vec2 pos=a.xy+side*edge*width;
    xy=pos; orb=s;
    gl_Position=vec4((pos+center(s)-view.zw)*2./view.xy,0.,1.);
    float shine=pow(max(0.,1.-sq(dot(normalize(sun+vec3(0,0,1)),T))),12.);
    tint=(vec3(.062,.035,.027)+vec3(.116,.089,.057)*shine+vec3(.07,.05,.024)*u)*finish.x;
    // Roots emerge through warm translucent tissue. Near the nose only a few
    // short lashes remain. Break up the otherwise very regular bottom row.
    float base=smoothstep(.0,mix(.32,.24,top),u);
    tint=mix(vec3(.179,.081,.061)*sqrt(finish.x),tint,base);
    float coverage=smoothstep(-.79,-.415,root.x)*(1.-.4*smoothstep(.84,1.,root.x));
    float density=mix(.42+.73*root.y,.88+.39*root.y,top)*(.85+.15*hair.z);
    density*=1.+low*(.34+.23*hair.z);
    coverage*=1.-low*(1.-smoothstep(-.69,-.21,root.x));
    ink=vec3(edge,width/aa,(.91-.37*u)*coverage*min(1.,diameter/aa)*density*sqrt(base));
    if(shadow){
        tint=vec3(.039,.015,.006);
        ink=vec3(edge,1.,.26*diameter/width*smoothstep(.0,.44,u));
    }
}
