// Rayons orthographiques. Le globe et la calotte tournent ensemble.
// L'orientation des deux méridiens limite la torsion en diagonale.
mat3 basis(vec2 g) {
    vec2 a=g*radians(vec2(28.,20.));
    vec3 f=vec3(sin(a.x)*cos(a.y),sin(a.y),cos(a.x)*cos(a.y));
    vec3 r=normalize(vec3(1.,0.,0.)-f*f.x/(1.+f.z)-vec3(0.,0.,f.x/(1.+f.z)));
    return mat3(r,cross(f,r),f);
}
vec2 rotate2(vec2 a,float v){
    float c=cos(v), b=sin(v);
    return mat2(c,b,-b,c)*a;
}
vec2 fiberUV(vec2 ir,float pupil,float s){
    float r=length(ir);
    float u=sat((r-pupil)/(1.-pupil));
    float material=.31+.665*u+.085*(pupil-.35)*sin(u*3.14159);
    float angle=s>0. ? 1.967+.037*ir.x : -.218;
    return vec2(.495,.496)+rotate2(ir/max(r,.0001),angle)*(.49*material);
}
float stroma(vec2 uv) { return dot(texture(irisMap,uv).rgb,vec3(.43,.48,.09)); }
vec3 irisColor(vec3 P, vec3 N, mat3 M, float pupil, float s, out float rim) {
    vec3 V=transpose(M)*refract(vec3(0.,0.,-1.),N,1./mix(1.,1.376,layers.y));
    vec3 origin=transpose(M)*P;
    vec2 slope=V.xy/min(-.18,V.z);
    vec2 plane=(origin.xy+(9.74-origin.z)*slope)/anatomy.w;
    float radial=length(plane);
    rim=radial;
    vec2 uv0=fiberUV(plane,pupil,s);
    float h=stroma(uv0);
    vec2 ir=plane+slope*(.32*(h-.32)*layers.x/anatomy.w);
    vec2 uv=fiberUV(ir,pupil,s);
    vec3 pigment=texture(irisMap,uv).rgb;
    float r=length(ir);
    vec2 grad=vec2(0.);
    if(detail>.5){
        vec2 e=vec2(.0021,0.);
        grad=vec2(stroma(uv+e)-stroma(uv-e),stroma(uv+e.yx)-stroma(uv-e.yx));
        vec3 deep=texture(irisMap,fiberUV(plane-.043*slope,pupil,s)).rgb;
        pigment=mix(pigment,deep,.16*layers.x);
    }
    vec3 L=transpose(M)*sun;
    float fiber=clamp(1.+layers.x*dot(grad,rotate2(L.xy,s>0.?1.967:-.218))*1.65,.53,1.8);
    float caustic=.92-.69*dot(plane,L.xy);
    float ring=1.-.52*smoothstep(.78,.97,r);
    vec3 warm=vec3(1.14,.72,.44), cold=vec3(.57,.98,1.23);
    float val=dot(pigment,vec3(.32,.54,.14));
    pigment=mix(vec3(val),pigment,.74);
    pigment=mix(pigment,val*(grade.w<0.?cold:warm),abs(grade.w)*smoothstep(.35,.76,r));
    vec3 color=pow(pigment,vec3(2.15))*fiber*max(.35,caustic)*ring*mix(.58,1.16,sat(L.z));
    float pupilMask=smoothstep(pupil-.004,pupil+.011,radial);
    return mix(vec3(.0026,.0019,.0015),color,pupilMask);
}

// Environnement HDR analytique. Les montants coupent la source étendue.
// Le petit reflet opposé représente le retour froid du studio.
vec3 studio(vec3 R,float rough,vec3 normal,float s){
    vec3 X=normalize(cross(vec3(0.,1.,0.),sun));
    vec2 q=vec2(dot(R,X),dot(R,cross(sun,X)))-vec2(s*.012,0.);
    float blur=.021+rough+.009*(1.-detail);
    vec2 d=abs(q)-vec2(.188,.126);
    float b=max(d.x,d.y);
    float front=smoothstep(.6,.9,dot(R,sun));
    float panel=front*(1.-smoothstep(-blur,blur,b));
    float grid=smoothstep(.003,.017+blur,abs(q.x+.052));
    float fringe=noise(vec2((q.x+.51*q.y)*48.,s*1.41));
    panel*=1.-smoothstep(.025,.146,q.y)*(.24+.69*fringe);
    vec3 env=vec3(1.,.945,.84)*panel*(5.+37.*grid)*(.9+.9*q.y);
    env+=vec3(1.,.82,.64)*front*(4.*bell(length(q)*4.3)+1.2*bell(length(q)*2.));
    if(environment>.5){
        float falloff=bell(length(q*vec2(1.7,2.4)));
        float cloud=noise(R.xy*8.)+.31*noise(R.xy*26.);
        env=environment<1.5 ?
            vec3(.79,.88,1.)*front*(falloff*(1.3+6.*cloud)*smoothstep(-.1,.176,R.y)+19.*bell(length(q)*8.)) :
            vec3(1.,.86,.68)*front*(86.*bell(length(q)*11.8)+2.4*falloff);
    }
    vec2 r=R.xy-vec2(.72,.15);
    env+=vec3(.64,.79,1.)*smoothstep(.3,.55,R.z)*(16.*bell(length(r)*43.)+1.6*bell(length(r)*8.));
    env+=vec3(.27,.34,.45)*smoothstep(-.29,.5,R.y)*(1.-smoothstep(.25,.55,abs(R.x)));
    if(room && R.z>0.){
        vec3 roomRGB=texture(roomMap,clamp(vec2(.5)+vec2(.5,-.5)*R.xy,0.,1.)).rgb;
        env=env*.62+roomRGB*roomRGB*6.*smoothstep(0.,.42,R.z);
    }
    float fresnel=.025+.975*pow(1.-sat(normal.z),5.);
    return env*fresnel;
}

vec3 globe(vec2 p,float t,float s,vec4 g,vec2 edge) {
    mat3 M=basis(g.xy);
    vec3 axis=M[2];
    // En dehors de la calotte sclérale visible, prolongement conjonctival
    // sous les commissures. La dérivée du méridien reste bornée.
    float q2=dot(p,p);
    float shell=sqrt(max(.05,144.-min(q2,101.)))-.033*max(q2-101.,0.);
    vec3 P=vec3(p,shell);
    vec3 n=normalize(P);
    vec3 C=axis*5.31;
    vec2 delta=p-C.xy;
    float cap=C.z+sqrt(max(.001,60.84-dot(delta,delta)));
    float zone=smoothstep(-.19,.18,cap-shell)*smoothstep(.48,.78,dot(n,axis));
    vec3 cornea=vec3(p,cap);
    vec3 Nc=normalize(cornea-C);
    vec3 N=normalize(mix(n,Nc,zone));
    vec3 local=transpose(M)*n;
    vec2 coords=vec2(atan(local.x,max(-.87,local.z)),asin(clamp(local.y,-1.,1.)));
    vec2 vesselUV=vec2(.5)+coords*vec2(.19,.28)*vec2(s,1.)+s*vec2(.014,.064);
    float veins=texture(veinsMap,vesselUV).r;
    veins=mix(veins,textureLod(veinsMap,vesselUV,1.6).r,.30*detail);
    float rim=2.;
    vec3 iris=vec3(0.);
    if(dot(n,axis)>.70 && cap>shell-1.55 && dot(delta,delta)<60.84) {
        iris=irisColor(cornea,Nc,M,g.z,s,rim);
        rim=max(rim,1.20-.38*smoothstep(-1.39,-.08,cap-shell));
        rim=max(rim,1.18-.38*smoothstep(0.,2.8,60.84-dot(delta,delta)));
    }
    float exterior=smoothstep(.85,1.29,rim);
    float blush=smoothstep(.34,1.,abs(t));
    float vascular=sat(layers.z*veins*exterior*(.52+1.13*blush));
    vec3 sclera=mix(vec3(.58,.592,.603),vec3(.58,.36,.33),blush);
    sclera*=mix(vec3(1.),vec3(.85,.25,.19),vascular);
    float diffuse=sat(dot(n,sun)*.65+.35);
    sclera*=vec3(.28,.25,.24)+vec3(.7,.74,.78)*diffuse;
    sclera*=mix(vec3(.5,.63,.74),vec3(1.),smoothstep(.95,1.24,rim));
    vec3 outColor=mix(iris,sclera,smoothstep(.937,1.074,rim+.019*(noise(p*6.)-.5)));
    float nearEdge=min(edge.x,edge.y);
    float contact=(1.- .84*exp(-nearEdge*2.35))*(1.-.55*sq(t));
    float reach=2.3+sun.y*3.45;
    float umbra=.12+.88*smoothstep(-.28,reach,edge.x+.43*sun.x*t);
    float lashShade=(noise(vec2((p.x+sun.x*edge.x)*2.8,s*4.))-.5)*.05*bell((edge.x-1.6)/1.2);
    float shadows=mix(1.,contact*(umbra+lashShade),layers.w);
    outColor*=shadows;
    float tearRoughness=.012*(1.-film)+.027*(1.-zone);
    vec3 R=reflect(vec3(0.,0.,-1.),N);
    float glintOcclusion=smoothstep(.0,1.9,edge.x)*smoothstep(.05,.46,nearEdge);
    outColor+=studio(R,tearRoughness,N,s)*glintOcclusion*mix(.087,1.,zone)*grade.z;
    // Lac lacrymal, caroncule et repli semi-lunaire dans la fente libre.
    float fold=t+.803+.009*sq(p.y+.85)+.017*sin(2.*p.y+s);
    float lac=1.-smoothstep(-.055,.084,fold);
    float relief=noise(p*2.8)+.35*noise(p*8.);
    vec3 red=vec3(.39,.128,.105)*(.55+relief*.4);
    red+=vec3(.19,.09,.08)*bell((fold+.026)/.022);
    red*=1.-.6*bell((fold+.07)/.021);
    red+=vec3(.52,.43,.38)*pow(sat(relief-.12),12.)*finish.z;
    outColor=mix(outColor,red*(.26+.74*shadows),lac);
    float trail=noise(vec2(p.x*3.,s*11.));
    float speck=noise(vec2(p.x*14.+s,2.7*edge.y));
    float shine=.35+.55*bell((t+.61*sun.x*s)/.45)+.23*bell((t+.83)/.18);
    float meniscus=bell((edge.y-.113-.062*trail-.014*speck)/(.026+pixel()*.42));
    float band=(.008+pow(trail,3.)*(.44+1.19*speck))*meniscus*shine+.014*bell(edge.x/.12);
    outColor+=vec3(.073,.037,.032)*bell((edge.y-.2)/.23)*finish.z*smoothstep(0.,.42,edge.x);
    outColor+=vec3(1.,.93,.84)*band*finish.z*smoothstep(.14,.79,edge.x);
    return outColor;
}
