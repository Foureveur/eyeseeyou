// Coupe palpébrale. Distances depuis la marge et ride supratarsale
// évoluent à des vitesses différentes pendant l'enroulement.
vec3 dermis(vec2 p,float t,float s,vec4 g,vec2 edge) {
    float upper=mix(.5,smoothstep(-.142,.142,edge.y-edge.x),1.-smoothstep(.98,1.045,abs(t)));

    float d=-min(edge.x,edge.y);
    // La pente de la fente tend vers la verticale aux canthi.
    // Les tissus s'y raccordent à la commissure sur un petit rayon.
    float turn=smoothstep(.924,1.,abs(t));
    float cornerY=sign(t)*(anatomy.z+.11*s)-.58;
    d=mix(d,length(vec2(max(0.,abs(p.x)-widthOf(s)),p.y-cornerY)),turn);
    float foldWeight=1.-smoothstep(.59,1.15,abs(t+.06));
    float inner=bell((t+.91)/.19);
    float span=1.-smoothstep(.88,1.12,abs(t));
    float seamFade=1.-smoothstep(.93,1.17,abs(t));
    float sigma=smoothstep(.35,1.03,abs(t));
    float movement=mix(-1.6,4.7,upper)*g.w-1.42*g.y;
    vec2 uv=vec2(p.x*s,p.y+.5*t*t+movement*foldWeight*exp(-max(0.,d)*.085))/vec2(40.,-32.);
    uv+=vec2(.5,.5)+s*vec2(.074,.11);
    vec3 albedo=texture(skinMap,uv).rgb;
    float micro=dot(albedo-vec3(.86,.61,.475),vec3(.31,.53,.16));
    float wrinkle=noise(uv*vec2(39.,53.))-.5;
    float crease=3.27+.54*t+.29*s+4.45*g.w-1.51*sq(t)-.38*g.y+.13*sin(8.*t+s);
    float furrows=bell((t-.97)/.227);
    float temple=p.y+.21+1.7*(1.-t)+.19*wrinkle;
    float lines=furrows*(bell((temple+.24)/.16)+.54*bell((temple+1.41+4.2*(t-1.))/.19));
    float fold=d-mix(2.15+.4*s-.84*t,crease,upper)-.24*wrinkle;
    float lip=mix(.77,.37,upper)*(1.-.52*sigma);
    float lash=d-lip;
    float thin=bell(lash/.16);
    float furrow=bell(fold/mix(.24,.36,upper))*foldWeight*(1.-.7*g.w);
    float rim=bell((lash-.24)/.78)*span;
    float roll=bell((fold-1.42)/1.94)*foldWeight;
    float eyeSocket=bell((d-4.)/4.2)*span;
    float bag=bell((fold-1.79)/1.74)*span;
    float press=bell((p.x-5.31*g.x)/5.)*bell((p.y-3.*g.y)/5.7);
    float canthus=bell((abs(t)-.99)/.19)*bell((p.y+.36)/2.3);
    float fine=bell((fold-.69+.3*t)/.12)+.76*bell((fold+1.01-.49*t)/.15);
    fine*=foldWeight*(1.-.59*upper);
    // Relief en mm. Les normales écran sont prises avant la découpe.
    float z=1.5*bell(p.x/10.5)*bell(p.y/8.)+1.31*press;
    z+=.36*rim-.45*furrow*mix(.49,1.,upper)+.54*roll*upper;
    z+=.43*bag*(1.-upper)-.63*canthus-.068*fine-.073*lines;
    z+=(micro*.20+wrinkle*.023)*finish.y;
    vec2 slope=vec2(dFdx(z),dFdy(z))/pixel();
    vec3 N=normalize(vec3(-slope,1.));
    float diffuse=dot(N,sun);
    float wrap=sat((diffuse+.44)/1.44);
    vec3 scatter=vec3(.14,.042,.022)*bell((diffuse+.1)/.48);
    float ao=(1.-mix(.28,.65,upper)*furrow)*(1.-.35*canthus)*(1.-.18*fine);
    ao*=mix(.45,1.,smoothstep(.06,.78,d))*mix(1.,.72,upper*eyeSocket);
    ao*=1.-.78*span*upper*bell((lash-.032)/.53);
    ao*=1.-.33*span*bell((lash-.06)/.22);
    ao=mix(.88,ao,seamFade)*(1.-.23*lines);
    float blush=sat(.56*rim+.72*inner+.35*canthus+.52*bell(d/.83)*span);
    vec3 base=pow(max(albedo,vec3(.01)),vec3(2.2))*vec3(.77,.75,.86);
    base*=mix(vec3(1.),vec3(.92,.56,.58),blush);
    base*=1.+micro*.9*finish.y;
    base=mix(base,vec3(.41,.165,.135)*(.91+1.4*micro),
             (1.-smoothstep(-.2,.09,lash))*span*(1.-upper)*.9);
    float broad=clamp(.97+.67*sun.x*p.x/14.+.35*sun.y*p.y/8.,.21,1.29);
    vec3 skin=base*(vec3(.16,.165,.185)+(.78*wrap+scatter)*broad)*ao;
    float gloss=pow(sat(dot(normalize(sun+vec3(0,0,1)),N)),38.);
    skin+=vec3(.054,.047,.041)*gloss*ao;
    skin+=vec3(.065,.057,.043)*thin*(1.-upper)*sat(wrinkle*2.+.35)*finish.z*span;
    float fade=socket(p,t);
    float contour=exp(-max(0.,d)*.18)*span;
    return skin*sq(fade)*(.14+.86*contour)*finish.x;
}
