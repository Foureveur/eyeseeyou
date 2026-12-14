// Rayons orthographiques. Le globe et la calotte tournent ensemble.
// L'orientation des deux méridiens limite la torsion en diagonale.
uniform vec4 optics, whiteEye, windowLight, roomView, roomTone, roomLens;
uniform float returnLight, melanin;
uniform bool bareSkull;
mat3 basis(vec2 g) {
    vec3 f=eyeAxis(g);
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
    vec3 V=transpose(M)*refract(vec3(0.,0.,-1.),N,1./mix(1.,sphere.w,layers.y));
    vec3 origin=transpose(M)*P;
    vec2 slope=V.xy/min(-.18,V.z);
    vec2 plane=(origin.xy+(sphere.x+sphere.z-optics.x-origin.z)*slope)/anatomy.w;
    float radial=length(plane);
    rim=radial;
    vec3 aperture=apertureField(plane,radial,pupil,s);
    vec2 tissue=plane-aperture.yz;
    // L'ouverture locale déplace la collerette. Les fibres reviennent à leur
    // position de référence loin du bord et au voisinage du limbe.
    float localRadius=pupil, tissueR=radial, warp=0., lip=0.;
    if(pupilMorph.z>0.) {
        float reach=(1.-smoothstep(.0,.54,abs(aperture.x)))*(1.-smoothstep(.88,1.,radial));
        tissueR=length(tissue);
        localRadius=mix(pupil,clamp(tissueR-aperture.x,-.4,.96),reach);
        float label=s<0.?pupilMorph.x:pupilMorph.y;
        warp=pupilMorph.z*sat(label+length(pupilAxes.xy-1.)+length(pupilOffset));
        // Mélanger une déformation radiale régulière à celle donnée par la distance
        // évite les étirements quand la normale de la fente longe un rayon.
        localRadius=mix(localRadius,min(.14,pupil),.47*warp*(1.-smoothstep(.64,.99,radial)));
        lip=warp*exp(-abs(aperture.x)*16.);
    }
    vec2 uv0=fiberUV(tissue,localRadius,s);
    float h=stroma(uv0);
    vec2 relief=slope*(.32*(h-.32)*layers.x/anatomy.w);
    vec2 ir=plane+relief;
    vec2 uv=fiberUV(tissue+relief,localRadius,s);
    vec3 pigment=texture(irisMap,uv).rgb;
    float r=length(ir);
    vec2 grad=vec2(0.);
    if(detail>.5){
        vec2 e=vec2(.0021,0.);
        grad=vec2(stroma(uv+e)-stroma(uv-e),stroma(uv+e.yx)-stroma(uv-e.yx));
        vec3 deep=texture(irisMap,fiberUV(tissue-.043*slope,localRadius,s)).rgb;
        pigment=mix(pigment,deep,.16*layers.x);
    }
    if(warp>0. && tissueR<.49) {
        // Dans une forme ajourée, le centre du disque peut redevenir visible.
        // Une petite zone cartésienne du même iris remplace le pôle singulier.
        vec2 q=rotate2(tissue+relief,s>0.?1.64:-.53);
        vec2 patchUV=vec2(.495+s*(.285+.119*tanh(3.9*q.x)),.496+.47*q.y);
        float weight=smoothstep(.03,.81,warp)*(1.-smoothstep(.11,.49,tissueR));
        pigment=mix(pigment,texture(irisMap,patchUV).rgb,weight);
        grad*=1.-.72*weight;
    }
    vec3 L=transpose(M)*sun;
    float fiber=clamp(1.+layers.x*dot(grad,rotate2(L.xy,s>0.?1.967:-.218))*1.65,.53,1.8);
    float caustic=.92-.69*dot(plane,L.xy);
    float ring=1.-optics.y*smoothstep(.78,.97,r);
    vec3 warm=vec3(1.14,.72,.44), cold=vec3(.57,.98,1.23);
    float val=dot(pigment,vec3(.32,.54,.14));
    pigment=max(vec3(.0),mix(vec3(val),pigment,optics.z));
    pigment=mix(pigment,val*(grade.w<0.?cold:warm),abs(grade.w)*smoothstep(.35,.76,r));
    vec3 color=pow(pigment,vec3(2.15))*fiber*max(.35,caustic)*ring*mix(.58,1.16,sat(L.z));
    // Artistic pigment density in linear light. Keep the stromal contrast
    // and the optical reflections independent of the base eye colour.
    if(melanin>0.){
        float thickness=melanin*(.82+.24*smoothstep(.42,.94,r)+.30*(.48-val));
        color*=exp(-vec3(1.02,1.90,2.32)*thickness);
    }
    // Ombre mince du bord pupillaire et chaleur de la collerette voisine.
    color*=vec3(1.+.17*lip,1.-.11*lip,1.-.26*lip)*(1.-.59*lip*lip);
    float pupilMask=apertureMask(aperture.x);
    return mix(vec3(.0026,.0019,.0015),color,pupilMask);
}

// Environnement HDR analytique. Les montants coupent la source étendue.
// Le petit reflet opposé représente le retour froid du studio.
vec3 studio(vec3 R,float rough,vec3 normal,float s){
    vec3 X=normalize(cross(vec3(0.,1.,0.),sun));
    vec2 q=vec2(dot(R,X),dot(R,cross(sun,X)))-vec2(s*.012,0.);
    float blur=.021*softness+rough+.009*(1.-detail);
    q=rotate2(q,windowLight.w);
    vec2 d=abs(q)-vec2(.188,.126)*windowLight.yz;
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
            vec3(1.,.90,.73)*front*(92.*bell(length(q)*14.4)+.48*falloff);
    }
    env*=windowLight.x;
    vec2 r=R.xy-vec2(.72,.15);
    env+=returnLight*vec3(.64,.79,1.)*smoothstep(.3,.55,R.z)*(16.*bell(length(r)*43.)+1.6*bell(length(r)*8.));
    env+=vec3(.27,.34,.45)*smoothstep(-.29,.5,R.y)*(1.-smoothstep(.25,.55,abs(R.x)));
    if(room && R.z>0.){
        // The camera is a finite window on the real room. Only its field of
        // view is sampled. A soft field stop suppresses stretched border texels.
        float z=mix(max(.04,R.z),1.,roomLens.y);
        vec2 location=vec2(.5)+vec2(.375,-.5)*R.xy*roomView.x/z
            +roomView.yz+vec2(s*roomLens.z,0.);
        float stop=1.-smoothstep(.39,.5,max(abs(location.x-.5),abs(location.y-.5)));
        float mip=log2(max(1.,pixel()*float(textureSize(roomMap,0).y)*roomView.x/sphere.y));
        vec3 light=textureLod(roomMap,location,max(0.,mip)+roomTone.w+rough*3.).rgb;
        float value=dot(light,vec3(.2126,.7152,.0722));
        light=max(vec3(0.),(mix(vec3(value),light,roomTone.y)-.42)*roomTone.x+.42);
        vec3 realLight=pow(light,vec3(2.2))*roomTone.z;
        float weight=roomView.w*stop*smoothstep(.03,.44,R.z);
        // At low gain, release the studio light gradually. A black video
        // layer must never keep dimming the window when the gain hits zero.
        float attenuation=.52*smoothstep(0.,1.,roomLens.x);
        env=env*(1.-attenuation*weight)+realLight*weight*roomLens.x;
    }
    float fresnel=.025+.975*pow(1.-sat(normal.z),5.);
    return env*fresnel;
}

// A Gaussian profile and both first derivatives. The medial plica bends in x,
// so its centre moves with y. No screen derivative across a closing eyelid.
vec3 foldRelief(vec2 q, vec2 radii, float dxdy) {
    vec2 k=q/radii;
    vec2 slope=-2.*k/radii;
    return exp(-dot(k,k))*vec3(1.,slope.x,slope.y+dxdy*slope.x);
}

struct Mucosa {
    float coverage;
    float height;
    vec3 n;
    vec3 pigment;
    float cavity;
    float glint;
};

Mucosa innerFold(float t,float s,vec4 g,float moisture,vec3 baseN,float localY) {
    float v=variation(s), scale=max(.08,min(tearParams.x,.26*widthOf(s)));
    float x=(1.+t)*widthOf(s)/scale;
    float y=(localY-.22+.20*g.w-.05*g.y)/sqrt(scale);
    vec2 uv=vec2(x,y)+v*vec2(.71,2.38);
    float swale=noise(uv*3.2)-.5;
    float grain=noise(uv*10.4)-.5;
    float micro=detail*(1.-smoothstep(.021,.069,pixel()/scale));
    float fine=mix(.5,noise(mat2(.86,.51,-.51,.86)*uv*24.8),micro);
    float flow=.076*v+.091*s*g.x;
    float arch=2.06+flow+.255*sq(y+.17)+.055*sin(3.2*y+v);
    // Round the arch and fade its derivative together. A hard clamp
    // caused a horizontal break in the narrow highlight from a side light.
    float turn=sat((2.72-arch)/.56);
    float crown=min(arch,2.16)+.28*(1.-sq(turn));
    float crease=x-crown+.082*swale+.041*grain;
    float bend=turn*(-.51*(y+.17)-.176*cos(3.2*y+v));
    float along=x-1.03-.19*y-.048*v;
    vec3 bulb=foldRelief(vec2(along,y),vec2(.75,.72),-.19);
    vec3 lobe=foldRelief(vec2(x-1.03+.26*y,y+.43),vec2(.36,.19),.26);
    vec3 groove=foldRelief(vec2(crease+.255,y+.02),vec2(.116,1.14),bend);
    vec3 plica=foldRelief(vec2(crease,y-.08),vec2(.225,1.36),bend);
    vec3 lip=foldRelief(vec2(crease-.39,y+.16),vec2(.246,1.27),bend);
    float branch=y+.24+.31*(x-1.)+.053*swale;
    vec3 tuck=foldRelief(vec2(x-.99,branch),vec2(.55,.074),0.);
    tuck.y+=.31*tuck.z;
    vec3 relief=.355*bulb+.132*lobe-.054*groove+.138*plica+.041*lip-.034*tuck;
    float flicker=micro*(noise(uv*16.8)-.5);
    vec2 ripple=vec2(.095*swale+.13*grain+.12*(fine-.5),.19*grain+.127*flicker);
    vec2 slope=relief.yz*vec2(1.,sqrt(scale))+ripple;
    vec3 n=normalize(baseN+baseN.z*vec3(-s*slope.x,-slope.y,0.));
    float vessel=textureLod(veinsMap,vec2(.26,.429)+uv*vec2(.029,.044),max(.0,log2(48.*pixel()/scale))).r;
    float blush=sat(.71*bulb.x+.4*groove.x+.18*lobe.x+.27*swale);
    vec3 pigment=mix(vec3(.63,.222,.185),vec3(.68,.192,.157),blush);
    pigment*=mix(vec3(1.),vec3(.89,.38,.31),sat(layers.z*vessel*.57));
    pigment*=.92+.24*swale+.21*grain+.12*fine;
    pigment+=vec3(.087,.079,.065)*(lobe.x+.61*plica.x);
    float cavity=1.-.26*groove.x-.23*tuck.x-.12*bell((crease-.238)/.124);
    vec3 H=normalize(sun+vec3(0.,0.,1.));
    float h=sat(dot(n,H));
    float rough=max(.035,.049+.034*softness+.06*(1.-moisture)+.27*pixel());
    float glint=pow(h,2.77/sq(rough))*(.75+.52*grain+.95*fine)*(.38+.55*bulb.x+.23*plica.x)+.139*pow(h,29.);
    glint+=.061*pow(sat(.12+.84*fine+.42*grain),11.)*pow(h,6.)*(.54+.7*bulb.x);
    float coverage=(1.-smoothstep(-.28,1.05,crease))*(1.-smoothstep(1.43,2.95,abs(y)));
    coverage*=smoothstep(0.,.16,tearParams.x)*(1.-smoothstep(2.81,3.21,x));
    return Mucosa(coverage,relief.x*scale,n,pigment,cavity,glint);
}

vec3 globe(vec2 p,float t,float s,vec4 g,vec2 edge,out float hitZ) {
    mat3 M=basis(g.xy);
    vec3 axis=M[2];
    // En dehors de la calotte sclérale visible, prolongement conjonctival
    // sous les commissures. La dérivée du méridien reste bornée.
    float shoulder=1.,roll=1.;
    float shell=bareSkull?sqrt(max(.0,sq(sphere.x)-dot(p,p))):ocularShell(p,shoulder,roll);
    float insertion=bareSkull?-(s<0.?globeDepth.x:globeDepth.y):socketOffset(p,s);
    vec3 P=vec3(p,shell);
    vec3 n=normalize(P);
    vec3 surfaceN=bareSkull?n:normalize(vec3(p*roll,shoulder));
    if(!bareSkull&&abs(p.x)>sphere.x){
        float x=p.x*s;
        float slope=(outerSupport(x+.05)-outerSupport(x-.05))/.10;
        surfaceN=normalize(vec3(p*roll-vec2(s*slope*shoulder,0.),shoulder));
    }
    vec3 C=axis*(sphere.x+sphere.z-sphere.y);
    vec2 delta=p-C.xy;
    float radial=sq(sphere.y)-dot(delta,delta);
    float cap=C.z+sqrt(max(.001,radial));
    float zone=corneaWeight(cap,shell,dot(n,axis),radial);
    if(bareSkull)zone*=smoothstep(0.,.14*sphere.y,radial);
    hitZ=mix(shell,cap,zone)+insertion;
    vec3 cornea=vec3(p,cap);
    vec3 Nc=normalize(cornea-C);
    vec3 N=normalize(mix(surfaceN,Nc,zone));
    vec3 local=transpose(M)*n;
    vec2 coords=vec2(atan(local.x,max(-.87,local.z)),asin(clamp(local.y,-1.,1.)));
    vec2 vesselUV=vec2(.5)+coords*vec2(.19,.28)*vec2(s,1.)+s*vec2(.014,.064);
    float veins=texture(veinsMap,vesselUV).r;
    veins=mix(veins,textureLod(veinsMap,vesselUV,1.6).r,.30*detail);
    float rim=2.;
    vec3 iris=vec3(0.);
    if(dot(n,axis)>.70 && cap>shell-1.55 && dot(delta,delta)<sq(sphere.y)) {
        iris=irisColor(cornea,Nc,M,g.z,s,rim);
        rim=max(rim,1.20-.38*smoothstep(-1.39,-.08,cap-shell));
        rim=max(rim,1.18-.38*smoothstep(0.,2.8,sq(sphere.y)-dot(delta,delta)));
    }
    float exterior=smoothstep(.85,1.29,rim);
    float blush=bareSkull?.36*(1.-n.z):smoothstep(.34,1.,abs(t));
    float vascular=sat(layers.z*veins*exterior*(.52+1.13*blush));
    vec3 sclera=mix(vec3(.58,.592,.603),vec3(.58,.36,.33),blush);
    sclera*=mix(vec3(1.),vec3(.85,.25,.19),vascular);
    sclera*=whiteEye.x*vec3(1.+.25*whiteEye.y,1.-.1*whiteEye.y,1.-.23*whiteEye.y);
    float diffuse=sat(dot(surfaceN,sun)*.65+.35);
    sclera*=vec3(.28,.25,.24)+vec3(.7,.74,.78)*diffuse;
    sclera*=mix(vec3(.5,.63,.74),vec3(1.),smoothstep(.95,1.24,rim));
    vec3 outColor=mix(iris,sclera,smoothstep(.937,1.074,rim+.019*(noise(p*6.)-.5)));
    if(bareSkull){
        // The spherical equator sits in the socket. Keep optical depth,
        // moving iris, vasculature and reflections without any lid terms.
        float shelter=.25+.75*smoothstep(.0,.79,n.z);
        vec3 reflection=studio(reflect(vec3(0.,0.,-1.),N),optics.w+.037*(1.-zone),N,s);
        return (outColor+reflection*mix(.068,1.,zone)*grade.z)*shelter;
    }
    float nearEdge=min(edge.x,edge.y);
    // Direction locale du bord supérieur, en coordonnées écran. Une
    // sécante de 0,84 mm reste régulière même en plan large. Le signe
    // s ramène les deux yeux dans le même repère pour la source.
    float stepT=.42/widthOf(s);
    float tilt=s*(margin(t+stepT,s,g).x-margin(t-stepT,s,g).x)/.84;
    vec2 north=normalize(vec2(-tilt,1.));
    float across=dot(north,sun.xy);
    float gap=edge.x*max(.36,north.y);
    float contact=(1.-.82*exp(-min(gap,edge.y)*2.4))*(1.-.44*sq(t));
    // Ombre de la marge sur le récepteur courbe. Plus la cornée
    // s’avance et plus la pénombre se resserre. Le reflet reste à la
    // surface du film lacrymal, au-dessus du tissu éclairé.
    float lifted=smoothstep(-.44,1.,across);
    float stand=clamp(.69+.58*foldsFor(s).x-.24*zone*max(0.,cap-shell),.38,2.4);
    float shift=stand*(.27+1.5*lifted)/max(.76,sun.z);
    float width=(.14+(.49+.64*stand)*sqrt(softness*upperShade.w));
    float sky=1.-smoothstep(-1.78,1.78,(gap-shift)/width);
    float density=upperShade.z*sky*(.74+1.56*lifted);
    float direct=.055+.945*exp(-density);
    float shadows=mix(1.,max(.01,contact*direct),layers.w*whiteEye.z);
    // Relative shelter of the stationary ridge, integrated over a broad
    // source. Keep the original lid shadow at the neutral insertion.
    if(insertion!=0.){
        vec4 arc=ridge(p,s);
        float ahead=faceBase(p.x*s/14.15,arc.x,arc,s)-mix(shell,cap,zone);
        float above=max(1.,arc.x-p.y-.46*arc.y);
        float occlusion=atan(ahead-insertion,above)-atan(ahead,above);
        float exposure=.26+.85*smoothstep(-.25,.95,sun.y);
        float coverSky=socketShade*min(1.6,arc.z)*layers.w*whiteEye.z;
        shadows=min(1.,shadows*exp(-occlusion*exposure*coverSky));
    }
    outColor*=shadows;
    outColor+=vec3(.014,.004,.002)*layers.w*whiteEye.z*(1.-direct)*contact*exterior;
    float moisture=sat(film*tearParams.w);
    float tearRoughness=.012*(1.-moisture)+.027*(1.-zone)+optics.w;
    vec3 R=reflect(vec3(0.,0.,-1.),N);
    float glintOcclusion=smoothstep(.0,1.9,edge.x)*smoothstep(.05,.46,nearEdge);
    outColor+=studio(R,tearRoughness,N,s)*glintOcclusion*mix(.087,1.,zone)*grade.z;
    // The medial crescent belongs to the socket, not to the rotating eyeball.
    float inside=(1.+t)*widthOf(s);
    float outside=(1.-t)*widthOf(s);
    float distanceToTip=min(inside,outside);
    float corner=1.-smoothstep(.0,2.38,distanceToTip);
    float contactRim=exp(-6.9*nearEdge)*corner;
    float wetPower=finish.z*tearParams.z*moisture;
    Mucosa tissue=Mucosa(0.,0.,N,vec3(0.),1.,0.);
    if(inside<3.22*max(.08,tearParams.x) && tearParams.x>0.) {
        tissue=innerFold(t,s,g,moisture,N,p.y-lidAxis(s).z);
        float wrapped=sat(.72*dot(tissue.n,sun)+.28);
        float cavity=mix(1.,tissue.cavity,layers.w*whiteEye.z);
        vec3 mucosa=tissue.pigment*(.17+.83*wrapped)*cavity;
        mucosa*=.143+.857*shadows;
        mucosa+=vec3(.019,.003,.003)*(1.-wrapped)*contact;
        outColor=mix(outColor,mucosa,tissue.coverage);
    }
    float lac=tissue.coverage;
    float trail=noise(vec2(p.x*3.,s*11.));
    float speck=noise(vec2(p.x*14.+s,2.7*edge.y));
    float shine=.35+.55*bell((t+.61*sun.x*s)/.45)+.23*bell((t-.83)/.18);
    float amount=tearParams.y*(.62+.49*moisture)*(1.+.38*lac);
    float meniscus=bell((edge.y-amount*(.108+.045*trail))/(.026*amount+pixel()*.42));
    float band=(.008+.16*lac*speck+pow(trail,3.)*(.44+1.19*speck))*meniscus*shine+.014*bell(edge.x/.12);
    float fleck=.68*lac*tissue.glint*smoothstep(.04,.44,nearEdge);
    float pool=.147*corner*bell((edge.y-.16*amount)/(.046*amount+.62*pixel()))*sq(.22+.89*speck);
    vec3 wet=vec3(1.,.93,.84)*wetPower*(fleck+(band+pool)*smoothstep(.11,.72,edge.x));
    outColor+=vec3(.073,.037,.032)*bell((edge.y-.2)/(.23+.085*lac))*finish.z*smoothstep(.0,.42,edge.x);
    // Warm occlusion and a narrow transition into the palpebral conjunctiva.
    outColor*=1.-.39*exp(-nearEdge*1.32)*smoothstep(.76,.97,t);
    outColor=mix(outColor,mix(vec3(.084,.023,.02),vec3(.19,.061,.042),smoothstep(.0,.68,t))*(.78+.46*speck),.83*contactRim);
    outColor+=wet;
    if(diagnostic>0.){
        vec3 NN=normalize(mix(N,tissue.n,lac));
        if(diagnostic>7.5)return max(vec3(0.),outColor)*.48;
        if(diagnostic<1.5)return vec3(.38)*(.22+.78*sat((dot(NN,sun)+.26)/1.26))*shadows;
        if(diagnostic<2.5)return pow(.5+.5*NN,vec3(2.));
        if(diagnostic<3.5)return vec3(sq(faceDepth(mix(shell,cap,zone)+insertion+lac*tissue.height)));
        if(diagnostic<4.5)return vec3(.33+.34*zone);
        if(diagnostic<5.5)return studio(R,tearRoughness,N,s)*glintOcclusion*mix(.087,1.,zone)*grade.z*(1.-lac)+wet;
        if(diagnostic<6.5)return vec3(sq(.06+tearRoughness));
        return mix(mix(iris,vec3(.65,.61,.59),exterior),tissue.pigment,lac);
    }
    return outColor;
}
