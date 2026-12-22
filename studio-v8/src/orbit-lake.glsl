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
    vec3 H=normalize(sun+normalize(dermalView-localSkinPoint));
    float h=sat(dot(n,H));
    float rough=max(.035,.049+.034*softness+.06*(1.-moisture)+.27*pixel());
    float glint=pow(h,2.77/sq(rough))*(.75+.52*grain+.95*fine)*(.38+.55*bulb.x+.23*plica.x)+.139*pow(h,29.);
    glint+=.061*pow(sat(.12+.84*fine+.42*grain),11.)*pow(h,6.)*(.54+.7*bulb.x);
    float coverage=(1.-smoothstep(-.28,1.05,crease))*(1.-smoothstep(1.43,2.95,abs(y)));
    coverage*=smoothstep(0.,.16,tearParams.x)*(1.-smoothstep(2.81,3.21,x));
    return Mucosa(coverage,relief.x*scale,n,pigment,cavity,glint);
}


// Same meridian and illumination as the sclera. The return is part of
// the moving lid mesh. Do not use the stretching lid UVs for the glint.
vec3 wetLining(vec2 p,float t,float s,vec4 g,vec2 edge){
    float shoulder, roll;
    float shell=ocularShell(p,shoulder,roll);
    float x=p.x*s;
    float slope=(outerSupport(x+.05)-outerSupport(x-.05))/.10;
    vec3 surfaceN=normalize(vec3(p*roll-vec2(s*slope*shoulder,0.),shoulder));
    vec3 N=surfaceN;
    vec3 outColor=vec3(.58,.36,.33)*scleraTone;
    outColor*=vec3(.28,.25,.24)+vec3(.7,.74,.78)*sat(dot(surfaceN,sun)*.65+.35);
    float nearEdge=min(edge.x,edge.y);
    float stepT=.42/widthOf(s);
    float tilt=s*(margin(t+stepT,s,g).x-margin(t-stepT,s,g).x)/.84;
    vec2 north=normalize(vec2(-tilt,1.));
    float gap=edge.x*max(.36,north.y);
    float contact=(1.-.82*exp(-min(gap,edge.y)*2.4))*(1.-.44*sq(t));
    float lifted=smoothstep(-.44,1.,dot(north,sun.xy));
    float stand=.69+.58*foldsFor(s).x;
    float shift=stand*(.27+1.5*lifted)/max(.76,sun.z);
    float width=(.14+(.49+.64*stand)*sqrt(softness*upperShade.w));
    float sky=1.-smoothstep(-1.78,1.78,(gap-shift)/width);
    float direct=.055+.945*exp(-upperShade.z*sky*(.74+1.56*lifted));
    float shadows=max(.01,contact*direct);
    outColor=outColor*shadows+vec3(.014,.004,.002)*(1.-direct)*contact;
    float moisture=sat(film*tearParams.w);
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
        float cavity=mix(1.,tissue.cavity,layers.w);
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

    return outColor;
}
