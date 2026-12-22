// Relief orienté vers la caméra, en millimètres dans le repère du globe.
// Les quatre composantes de foldsFor sont propres à chaque œil.
uniform int studyStage;
uniform float upperSoftness, skinTension;
uniform highp sampler2D membraneMap;
uniform vec2 foldDrag;
uniform vec4 canthalParams; // relief & mobility for each eye
uniform vec3 orbit;
uniform highp sampler2D foldMap;
uniform vec3 wrinklesL,wrinklesR,facialL,facialR;
vec3 localGains(vec3 zones){
    vec3 gain=zones*orbit.z;
    // Keep the manual range usable even with a very high master setting.
    vec3 excess=max(gain-1.,vec3(0.));
    return min(gain,vec3(1.))+excess/(1.+.62*excess);
}
uniform bool volumetric;

// Spline cubique tensorielle au pas de 1 mm. Calculer les dérivées à
// partir des mêmes 16 points que le centre évite les stries de quantification
// du filtrage matériel et les 4 réévaluations en très gros plan.
vec4 weights(float t){
    float u=1.-t;
    return vec4(u*u*u,4.-6.*t*t+3.*t*t*t,4.-6.*u*u+3.*u*u*u,t*t*t)/6.;
}
vec4 gradientWeights(float t){
    return .5*vec4(-sq(1.-t),3.*t*t-4.*t,1.+2.*t-3.*t*t,t*t);
}
vec4 curvatureWeights(float t){
    return vec4(1.-t,3.*t-2.,1.-3.*t,t);
}
float membraneZ(vec2 p,float s,float h,out vec4 taps,out vec3 material){
    ivec2 hi=textureSize(membraneMap,0)-1;
    vec2 q=p+vec2(.5*float(hi.x),11.),a=fract(q);
    ivec2 origin=ivec2(floor(q))-1;
    int start=0;
    if(volumetric){
        hi.y=(hi.y+1)/2-1;
        start=s<0.?0:hi.y+1;
    }
    mat4 patchZ;
    vec4 wx=weights(a.x),wy=weights(a.y);
    material=vec3(0.);
    for(int y=0;y<4;y++)for(int x=0;x<4;x++){
        ivec2 ij=clamp(origin+ivec2(x,y),ivec2(0),hi);
        vec4 field=texelFetch(membraneMap,ij+ivec2(0,start),0);
        patchZ[y][x]=volumetric||s<0.?field.r:field.g;
        if(volumetric)material+=field.gba*(wx[x]*wy[y]);
    }
    vec4 row=patchZ*wy;
    float z=dot(wx,row);
#ifndef WIDE
    vec4 col=wx*patchZ;
    vec2 d=h*vec2(dot(gradientWeights(a.x),row),dot(gradientWeights(a.y),col));
    vec2 mid=z+.5*h*h*vec2(dot(curvatureWeights(a.x),row),dot(curvatureWeights(a.y),col));
    taps=mid.xxyy+vec4(-d.x,d.x,-d.y,d.y);
#else
    taps=vec4(z);
#endif
    return z;
}
// Skin motion sampled on the material columns of each eye. Reconstruct
// height, load, lower slip and cheek compression with continuous slope.
vec4 attachment(float t,float s) {
    if(!volumetric)return vec4(0.,1.,0.,0.);
    float x=clamp(8.+9.*t,0.,16.);
    vec4 w=weights(fract(x)),a=vec4(0.);
    for(int i=0;i<4;i++){
        ivec2 ij=ivec2(clamp(int(x)+i-1,0,16),s<0.?300:301);
        a+=texelFetch(foldMap,ij,0)*w[i];
    }
    return a;
}
uniform vec4 upperShade;  // creux, portée sur la peau, portée sur l’œil, pénombre

uniform vec4 browArcL,browArcR,browEndsL,browEndsR;

#ifdef BROW_MOTION
uniform vec2 browMotion;
uniform highp sampler2D glabellaMap;
uniform float glabellaGain;

// Same cubic basis for elevation, both tangent directions and curvature.
// A single world-space chart spans the midline, including in macro mode.
vec4 compressionAt(vec2 face,out vec3 surface){
    surface=vec3(0.);
    vec2 grid=(face-vec2(-16.,2.))*4.;
    ivec2 hi=textureSize(glabellaMap,0)-1;
    if(glabellaGain<=0.||any(lessThan(grid,vec2(0.)))||any(greaterThan(grid,vec2(hi))))return vec4(0.);
    ivec2 start=ivec2(floor(grid))-1;
    vec2 a=fract(grid);
    vec4 wx=weights(a.x),wy=weights(a.y);
    vec4 field=vec4(0.);
    mat4 z;
    for(int y=0;y<4;y++)for(int x=0;x<4;x++){
        vec4 cell=texelFetch(glabellaMap,clamp(start+ivec2(x,y),ivec2(0),hi),0);
        field+=cell*wx[x]*wy[y];
        z[y][x]=cell.r;
    }
    vec4 row=z*wy,col=wx*z;
    surface=glabellaGain*vec3(4.*dot(gradientWeights(a.x),row),4.*dot(gradientWeights(a.y),col),
        16.*(dot(curvatureWeights(a.x),row)+dot(curvatureWeights(a.y),col)));
    field.ra*=glabellaGain;
    return field;
}
#endif

// browProfile in brow.js supplies the same coefficients to the editor.
// Each branch joins the vertex with a horizontal tangent.
uniform vec4 browSlopeL,browSlopeR;
vec4 ridge(vec2 p,float s){
    vec4 arc=s<0.?browArcL:browArcR,ends=s<0.?browEndsL:browEndsR;
    float x=p.x*s,over=x-clamp(x,-13.5,15.5);
    float d=x-over+over*inversesqrt(1.+sq(over*.25))-arc.x;
    float y=arc.y-arc.z*d*d+(d<0.?ends.x*smoothstep(0.,arc.x+13.5,-d)
                                      :ends.y*smoothstep(0.,15.5-arc.x,d));
    vec4 slopes=s<0.?browSlopeL:browSlopeR;
    if(any(notEqual(slopes,vec4(0.)))){
        float len=d<0.?arc.x+13.5:15.5-arc.x;
        float u=clamp((d<0.?1.:0.)+d/len,0.,1.);
        vec2 w=d<0.?slopes.xy:slopes.zw;
        y+=len*u*(1.-u)*((1.-u)*w.x-u*w.y);
    }
    y=mix(y,11.7-worldY(0.,s),medialWeight(anatomy.x+x));
    return vec4(y,arc.w,ends.zw);
}
uniform highp sampler2D supportMap;
float faceBase(float skull,float y,vec4 arc,float s){
    // CPU, solver and cut viewer use the same CT-supported profile.
    // Group adjacent B-spline weights in pairs for hardware filtering.
    vec2 uv=clamp(vec2(14.15*skull,y),vec2(-33.,-27.),vec2(33.,26.))+vec2(34.,28.);
    vec2 base=floor(uv)+.5;
    base.y+=s>0.?57.:0.;
    vec4 a=weights(fract(uv.x)),b=weights(fract(uv.y));
    vec2 left=vec2(a.x+a.y,b.x+b.y);
    vec2 lo=(base-1.+vec2(a.y,b.y)/left)/vec2(69.,114.);
    vec2 hi=(base+1.+vec2(a.w,b.w)/(1.-left))/vec2(69.,114.);
    vec2 result=mix(vec2(textureLod(supportMap,hi,0.).r,textureLod(supportMap,vec2(hi.x,lo.y),0.).r),
        vec2(textureLod(supportMap,vec2(lo.x,hi.y),0.).r,textureLod(supportMap,lo,0.).r),left.x);
    return mix(result.x,result.y,left.y);
}
uniform vec4 lowerL,lowerR;  // creux nasal, profondeur du pli, occlusion, fondu
uniform vec4 complexion;  // rugosité, spéculaire, rougeur, diffusion

// La surface sphérique a une tangente verticale à son équateur. On la
// prolonge dans l'orbite avec la même valeur, pente et dérivée seconde.
float tissueDome(vec2 p,float r) {
    float h=.49*r;
    float q=r*r-dot(p,p);
    float a=min(0.,q/(h*h)-1.);
    return sqrt(max(h*h,q))*exp(a*(.5-.25*a));
}
// Les dérivées première et seconde s'annulent aux deux bornes.
float blendTissue(float a,float b,float x) {
    float t=sat((x-a)/(b-a));
    return t*t*t*(10.+t*(6.*t-15.));
}
float cover(float a,float b,float w) {
    return .5*(a+b+sqrt(sq(a-b)+w*w));
}

// Distance to the two moving half-lines at an attachment. Use the
// projection onto the nearer one, smoothly rounded across their bisector.
// Outside the opening the two projections die away into the same cap.
float canthalRoll(float x,float y,float t,float s,vec4 g,float d,float thickness){
    vec2 control=s<0.?canthalParams.xy:canthalParams.zw;
    float weight=blendTissue(.40,.92,abs(t))*(1.-blendTissue(2.4,5.5,x));
    if(weight<=0.||control.x<=0.||abs(y)>14.)return 0.;
    float reach=min(1.65,.52*widthOf(s));
    float end=t<0.?lidAxis(s).z:lidAxis(s).w;
    vec2 edge=margin(sign(t)*(1.-reach/widthOf(s)),s,g)-end;
    vec2 proj=(y*edge-x*reach)*inversesqrt(edge*edge+reach*reach);
    float along=max(0.,mix(proj.x,proj.y,smoothstep(-.17,.17,proj.y-proj.x)));
    float dist=sqrt(max(.0,x*x+y*y-along*along)+.055)-.20;
    // Keep using the exact sculpted curve along the length of the lid.
    float radius=mix(d,dist,blendTissue(-4.6,-1.55,x));
    float effort=volumetric?control.y*g.w:0.;
    float pad=(.83+.2*thickness)*(t<0.?1.:.88);
    float q=radius/(pad*(.8+.036*effort));
    float peak=.86+.19*sat(-y);
    float ridge=.42*bell((q-peak)/.86)+.138*bell((q-1.38)/1.95);
    float gain=1.39*control.x/(1.+.46*max(0.,control.x-1.));
    float flatten=1.-.33*blendTissue(.40,.98,g.w);
    return weight*gain*pad*ridge*(.24+.76*blendTissue(-.42,.71,q))*flatten;
}

struct SkinField {
    float z;
    float upper;
    float distanceToLid;
    float span;
    float rimPad;
    float crease;
    float fold;
    float flex;
    float lip;
    float orbitalShade;
    float lowerRoll;
    float lowerFold;
    float lowerWeight;
    float tearTrough;
    float cheekBlend;
    float load;
    float vault;
    float socketHollow;
    float tarsus;
    float inner;
    float wrinkle;
};

// Une coupe distingue la lèvre, le tarse, le pli et l'arcade.
// Le relief commun aux deux versants existe même en fermeture complète.
SkinField tissueAt(vec2 p,float t,float s,vec4 g,vec2 lid,vec3 capCenter,float membrane,vec4 drive) {
    vec4 shape=shapeFor(s), f=foldsFor(s);
    float v=variation(s), u=abs(t);
    vec4 boundary=lidAxis(s);
    // À la commissure, le profil Bézier s'arrête. Prolonger seulement
    // l'axe des attaches et éteindre les plis avant cette limite.
    float axis=mix(boundary.z,boundary.w,.5+.5*(skinContact?t:clamp(t,-1.,1.)));
    float span=(1.-.32*blendTissue(.72,1.,u))*(1.-blendTissue(1.,1.16,u));
    float corner=bell((t+.98)/.164)*bell((p.y-axis)/2.46);
    float lateral=bell((t-1.01)/.181)*bell((p.y-axis)/1.87);
    float y=p.y-.5*(lid.x+lid.y);
    float halfGap=.5*(lid.x-lid.y);
    // Différence régulière de valeurs absolues. Zéro sur les deux marges.
    // Ne jamais prendre de normale sur un min(haut,bas) anguleux.
    float d=sqrt(y*y+.005)-sqrt(halfGap*halfGap+.005);
    // Au canthus, l'ordonnée des marges n'est plus une bonne mesure de
    // distance. Raccorder le relief à un petit arc à tangente verticale
    // évite de perdre le bourrelet ou de le prolonger au-delà de l'œil.
    float dx=(u-1.)*widthOf(s);
    float dy=p.y-axis;
    // Keep the outside point tapered. Fade the wet rim into the end of
    // the slit instead of sweeping a round tube around both canthi.
    float tip=blendTissue(-1.6,skinContact?0.:.24,dx);
    float cap=sqrt(sq(max(dx,0.))+sq(dy)+.045)-.19;
    float outerDistance=mix(d,cap,tip);
    float side=mix(y/.19,dy/.68,tip);
    span*=1.-blendTissue(-1.82,skinContact?0.:.38,dx);
    float upper=.5+.5*side*inversesqrt(sq(side)+.39);

    // Les deux rayons dilatés entraînent la peau. La calotte reste mobile
    // sous l'œil fermé, sans projection d'un iris à travers la paupière.
    float globeZ=tissueDome(p,sphere.x+f.x);
    float corneaZ=capCenter.z+tissueDome(p-capCenter.xy,sphere.y+f.x);
    float insertion=socketOffset(p,s);
    float mantle=cover(globeZ,corneaZ,.65)+insertion;
    float support=0.,facing=0.,lag=0.;
    float taut=skinContact?skinTension:0.;
    if(skinContact){
        float shoulder,roll;
        float shell=ocularShell(p,shoulder,roll);
        facing=dot(normalize(vec3(p,shell)),eyeAxis(g.xy));
        vec2 delta=p-capCenter.xy;
        float radial=sq(sphere.y)-dot(delta,delta);
        float dome=capCenter.z+sqrt(max(.001,radial));
        support=mix(shell,dome,corneaWeight(dome,shell,facing,radial))+insertion;
        if(!volumetric){
            float region=(1.-blendTissue(14.,17.8,abs(p.x)))*blendTissue(-10.8,-7.,p.y)*(1.-blendTissue(11.,14.7,p.y));
            mantle=mix(mantle,membrane+outerSupport(p.x*s),region);
        }
        lag=s<0.?foldDrag.x:foldDrag.y;
    }

    // Les insertions du muscle orbiculaire rejoignent les volumes fixes
    // de la face avant d'atteindre les projections des canthi.
    // The brow lies in front of the orbit. Its location depends on the
    // skull, not on how the eyelid handles are moved or on the blink.
    float skull=p.x*s/14.15;
    vec4 arc=ridge(p,s);
    float base=faceBase(skull,p.y,arc,s);
    // Reserve room for the tarsus inside a deeper orbit. The recessed
    // opening blends into the fixed facial base below the brow and above
    // the cheek. The moving membrane already includes its own displacement.
    float hollowing=bell(p.y/8.5)*bell(p.x/9.3);
    float seatDepth=max(0.,s<0.?globeDepth.x:globeDepth.y);
    float receptacle=base-.72*seatDepth*hollowing;
    float softnessZ=2.4+1.4*taut+.39*seatDepth;
    float surface=cover(mantle,receptacle,softnessZ);
    if(volumetric){
        // The tetrahedral sheet already contains the cheek and brow. Join
        // complete surfaces, never pass a fading atlas through a second
        // soft maximum. Follow the basin instead of the atlas rectangle.
        float lower=blendTissue(-10.95,-4.3,p.y-.014*sq(p.x));
        float wing=1.-blendTissue(10.,21.,abs(p.x));
        float brow=blendTissue(-3.2,6.2,p.y);
        float top=(1.-blendTissue(16.,25.,abs(p.x)))*(1.-blendTissue(19.,26.,p.y));
        float mobile=cover(membrane,receptacle,softnessZ);
        surface=mix(surface,mobile,lower*wing*(1.-blendTissue(8.,16.,p.y)));
        surface=mix(surface,membrane,brow*top);
    }
    float z=mix(receptacle,surface,orbit.x);
    float anchor=bell((p.y-axis)/(volumetric?4.25:3.45))*blendTissue(.65-.08*taut,1.055+.105*taut,u)*(1.-(volumetric?.37:.2)*taut);
    if(volumetric)anchor*=mix(.71,.32,blendTissue(.83,1.42,u));
    // Follow the physical support past the canthus instead of
    // interpolating towards a fixed frontal plane on each side.
    float surroundZ=outerSupport(p.x*s);
    float bend=sat(faceForm.x+faceForm.y);
    float flankRelease=smoothstep(.86,1.45,u)*bend;
    z=mix(z,sphere.x-6.46+.33*(1.-t)+surroundZ,anchor*(1.-.85*flankRelease));
    z-=volumetric?.29*corner+.17*lateral:.46*corner+.32*lateral;

    // Le pli se déroule pendant la descente du tarse. Une partie reste
    // ancrée à l'arcade. La courbe se détache du bord avant la commissure.
    float soften=upperSoftness;
    vec4 section=sectionAt(t,s);
    float travel=lid.x-section.x-.88*section.y;
    float foldY=section.w+(1.-blendTissue(.27,.98,u))*
        ((.54-.25*g.w)*travel-.22*g.y+.18*g.w+(volumetric?drive.x:lag));
    float fold=p.y-foldY;
    float weight=bell((t-.04)/1.4)*(1.-blendTissue(.79,skinContact?1.:1.13,u));
    // The crease fades out beyond the tarsus before reaching the corners.
    weight*=1.-.27*blendTissue(.54,.91,t);
    // Le tarse se déplie à la fermeture. Le bourrelet et le fond du
    // pli ne perdent pas leur relief à la même vitesse.
    // Le pli s’amenuise avant le canthalParams. La paupière reste portée par
    // le globe après que le sillon a disparu.
    float endFade=blendTissue(.36,1.03,u);
    float taper=1.-soften*.49*endFade;
    float tension=1.-smoothstep(.0,1.,g.w);
    float flex=f.z*weight*(.15+.85*tension)*(.92+.08*cos(6.7*t+.94*v))*(1.-soften*.14*endFade);
    if(volumetric)flex*=mix(.45+.55*drive.y,.72,g.w);
    float core=fold+(volumetric?0.:1.-.72*soften)*(.057*sin(7.*t+v)+.03*sin(14.8*t-.5*v));
    float softnessMm=volumetric?.13*(1.46-drive.y)+.08:0.;
    float furrow=taper*bell(core/(.26+.21*g.w+.22*sq(t)+soften*(.126+.15*u)+softnessMm));
    // The tarsal plate rolls over the dome between the lash line and
    // the anchored crease. It flattens under the fold as the eye closes.
    float spacing=max(.78,foldY-lid.x);
    float phase=(p.y-lid.x)/spacing;
    float cushion=bell((phase-.49-.045*soften)/(.49+.112*soften+.06*taut))*smoothstep(.62,3.35,spacing);
    float roll=bell((fold-2.23-.39*soften)/(2.72+.85*soften));
    z+=flex*(volumetric?.64:1.-.21*taut)*(1.14*roll-(.24-.092*soften)*furrow+(1.27-.09*soften)*cushion);
    z-=(volumetric?.31-.105*soften:.44-.115*soften)*flex*bell((fold+.11)/(.93+.41*soften));

    // Le tarse se déroule sur le globe. Sa courbure suit une partie du
    // déplacement de la cornée. Le creux reste attaché à l'arcade.
    float closeAmount=1.-(1.-g.w)*smoothstep(0.,.48,shape.y);
    float load=closedDome*blendTissue(.015,.99,closeAmount);
    // Les sillons plus profonds gagnent moins de relief que les ridules
    // au-delà de 1. Leurs ombres suivent exactement la même intensité.
    float creaseGain=min(orbit.z,1.)+.48*max(0.,orbit.z-1.);
    float vault=0.,socketHollow=0.,fineFold=0.;
    if(load>0.){
        float radius=clamp(sphere.x/12.,.65,1.46);
        vec2 crown=vec2(.79*capCenter.x,.74+.63*capCenter.y);
        vec2 at=(p-crown)/((vec2(7.02,5.16)+soften*vec2(.83,.94))*radius);
        float padMask=(1.-blendTissue(.64,1.16,u))*min(1.45,orbit.x);
        vault=(skinContact?sq(sat((facing-.49)/.51)):exp(-dot(at,at)))*padMask;
        float curve=p.y-(7.18+.53*skull-7.5*sq(skull+.04))+.08*sin(9.*t+v);
        float upperSeat=mix(fold+.75-.52*sq(t),curve,.76);
        float orbitalWeight=weight*(1.-blendTissue(.52,.98,u));
        float hollow=bell(upperSeat/(2.34+.55*soften))*orbitalWeight;
        float wings=bell((u-.77)/.24)*bell((p.y-axis-2.40)/3.65);
        float fall=bell((p.y-lid.x-.92)/1.62)*span;
        float plate=bell((phase-.39)/.44)*orbitalWeight;
        float recess=.98*hollow+.42*wings;
        // Lorsque le pli mobile s’efface, un sillon résiduel devient
        // lisible sous l’arcade. Éviter deux traits à mi-fermeture.
        float relief=smoothstep(.48,.93,closeAmount)*(.80-.14*cos(8.7*t+.82*v));
        float spanFold=bell((upperSeat+.12)/(.28+.23*u+.123*soften))*orbitalWeight*f.z*relief*creaseGain*taper;
        if(volumetric)spanFold*=.28;
        float hoodRoll=bell((upperSeat-1.11)/1.44)*orbitalWeight*f.z;
        // Le solveur porte déjà la calotte. Le profil de pression
        // ne sert plus qu'à la réponse de la matière à la lumière.
        z+=load*((skinContact?0.:(1.91-.086*soften)*vault)+.13*plate-.18*fall-(.78-.13*soften)*recess-(.19-.08*soften)*spanFold+.27*hoodRoll);
        socketHollow=recess+(.71-.17*soften)*spanFold;
        fineFold=load*orbitalWeight*(1.16*bell((upperSeat+1.24+.16*sin(8.*t+v))/.145)*bell((t-.27)/.46)
            +.83*bell((upperSeat+1.63+.11*sin(12.*t+v))/.133)*bell((t+.33)/.31)
            +.72*bell((p.y-lid.x-1.39-.56*sq(t)+.115*sin(10.*t-v))/.136)*bell((t-.25)/.52));
    }

    // Le bourrelet est paramétré entre le bord inférieur animé (0) et
    // le sillon sculpté (1). Le bas de l'orbite et la joue restent fixes.
    vec4 params=s<0.?lowerL:lowerR;
    float below=lid.y-p.y;
    float gap=lowerGap(t,s);
    float along=below/gap;
    float under=gap-below+drive.z-.22*drive.w;
    float rise=min(1.82,.38*gap);
    float blend=skinContact?blendTissue(-.04,rise,below):smoothstep(-.04,rise,below);
    float rollMask=blend*blendTissue(-1.01,-.51,t)*(1.-blendTissue(.66,skinContact?1.:1.10,t))
        *bell((t-.05)/1.44)*smoothstep(.38,2.1,gap);
    // A broad, low crest about halfway to the fold. Project less than
    // the upper tarsus and taper the underside gradually toward the cheek.
    // The soft profile folds into the cheek earlier towards the temple.
    // The editable gap still describes the lower limit of the roll.
    float soft=params.w;
    float templeMix=smoothstep(-.65,.85,t);
    float lowerRoll=bell((along-.475+soft*(.061+.12*templeMix))/(.53+.15*soft));
    float volume=f.w*rollMask*(1.+.11*g.w+.045*sin(8.*t+v));
    float lowCore=volumetric?under:under+.064*sin(7.*t+.9*v)+.03*cos(14.*t+v);
    float breaks=.86+.102*cos(t*12.-v)+.068*sin(t*21.+2.*v);
    float grooveMask=rollMask*params.y*(.59+.47*bell((t-.23)/.51))*breaks*(1.-.19*g.w);
    if(volumetric)grooveMask*=.62+.72*min(1.,drive.w);
    grooveMask*=1.-soft*(.57+.25*templeMix);
    float groove=bell(lowCore/(.38+.10*t*t+.08*g.w+.21*soft));
    // The thin mobile strip swells above the groove. A second broad
    // transition picks up the cheek without a second parallel crease.
    float cushionLow=.67*lowerRoll+.23*bell((along-.61)/.82);
    z+=(volumetric?.68:1.)*volume*cushionLow-grooveMask*(.078*groove+.194*bell((under+.05)/1.15));
    z+=.37*volume*bell((under+2.86)/3.48);

    // A wide, oblique hollow starts below the inner canthalParams. Its medial
    // anchor hardly travels with the lid. Further out the moving part
    // follows the margin and fades gently into the upper cheek.
    float towards=max(t+.9,0.);
    float bone=boundary.z-2.24-6.95*towards+1.93*towards*towards;
    float follow=blendTissue(-1.,-.66,t);
    float lineY=mix(bone,lid.y-.69*gap,follow*(.21+.27*templeMix));
    float widthT=2.89+1.31*towards;
    float trough=params.x*bell((t+.54)/.48)*bell((p.y-lineY)/widthT)
        *smoothstep(-.05,1.44,mix(boundary.z-p.y,below,follow))*blendTissue(-1.14,-.69,t);
    float pad=bell((along-.21)/.185)*rollMask;
    z+=soft*(.26*f.w*pad-.23*volume*lowerRoll+.29*volume*bell((along-1.08)/.61));
    z-=1.12*trough;
    // A soft ramp from the tear trough into the malar pad.
    z+=.36*trough*smoothstep(-.75,2.1,lineY-p.y);
    // Lèvre arrondie sur le globe et bombé prétarsal. Le bord vertical
    // cède progressivement la place au creux du coin interne ou externe.
    float thickness=f.x*(1.-.29*blendTissue(.48,1.,u));
    float lip=outerDistance/thickness;
    float rim=.25*bell((lip-1.31)/1.34)-.36*bell(lip/.66);
    z+=(volumetric?.72:1.)*span*thickness*(rim+.31*bell((lip-2.11)/2.0)*upper);

    float tipY=p.y-(t<0.?boundary.z:boundary.w);

    // The short junction of the two lid margins stays anatomical. The
    // longer lines on the temple come from the compressed sheet.
    float seatEnd=blendTissue(-1.3,-.08,dx)*bell(dx/1.26)*step(0.,t);
    // Shallow insertion. Keep the notch in the geometry and its local
    // occlusion proportional, even when the adjacent lids move apart.
    if(studyStage>=4)seatEnd*=.46;
    z+=seatEnd*(.085*bell((dy-.48)/.68)-.064*bell(dy/.33));
    float fine=bell((fold+.84+.21*sin(4.4*t+v))/.18)*flex*.53+fineFold;
    float wrinkles=volumetric?0.:.76*orbit.z*fine;
    z-=.046*wrinkles;
    // The tarsal roll can stretch below the ridge, but must not lift
    // the bony crest during a blink. Keep globe contact authoritative.
    float seat=blendTissue(8.4,13.8,p.y)*blendTissue(-5.4,-.23,p.y-arc.x);
    // The projected eyelids meet an analytic, stationary midline.
    float noseSeat=1.-smoothstep(3.,12.,abs(anatomy.x+p.x*s));
    // The projected surface includes the moving brow pad. Blend back
    // to the stationary forehead only ABOVE the insertion.
    if(volumetric)seat*=smoothstep(-2.,4.,p.y-arc.x);
    z=mix(z,base,seat+noseSeat*(1.-seat));
    // Réimposer la butée après l'interpolation, le pli et les ridules.
    // Les marges peuvent s'amincir, sans rentrer dans le globe.
    if(skinContact){
        float minimum=support+thickness*mix(.36,.64,smoothstep(.04,1.56,outerDistance));
        z=cover(z,minimum,.34+.32*taut);
    }

    // The thin subcutaneous cushion is external to the globe constraint.
    // Apply its positive thickness after projection, even on a tight lid.
    SkinField k;
    k.rimPad=canthalRoll(dx,tipY,t,s,g,d,f.x);
    z+=k.rimPad;
    k.z=z;
    k.upper=upper;
    k.distanceToLid=outerDistance;
    k.span=span;
    k.fold=core;
    k.flex=flex;
    k.crease=flex*furrow*(.22+.78*tension);
    k.lip=lip;
    k.lowerRoll=volume*lowerRoll;
    k.lowerFold=lowCore;
    k.lowerWeight=grooveMask*params.z;
    k.tearTrough=trough;
    k.cheekBlend=soft;
    k.orbitalShade=(volumetric?.44:.83)*lateral+.31*seatEnd*bell(dy/.46);
    k.load=load;
    k.vault=vault;
    k.socketHollow=socketHollow;
    k.tarsus=flex*cushion;
    k.inner=corner;
    k.wrinkle=wrinkles;
    return k;
}

// All tiles use the same material law, with Y along the compressed
// fibres. Explicit derivatives keep the feature width in model space.
vec3 patchAt(vec2 grid,int tile,float amount,vec2 pitch,inout float lap){
    if(amount<=0.||any(lessThan(grid,vec2(0.)))||any(greaterThan(grid,vec2(16.,24.))))return vec3(0.);
    vec2 a=fract(grid);
    ivec2 start=ivec2(floor(grid))-1;
    vec4 wx=weights(a.x),wy=weights(a.y);
    tile*=25;
    vec3 field=vec3(0.);
    mat4 z;
    for(int y=0;y<4;y++)for(int x=0;x<4;x++){
        ivec2 ij=clamp(start+ivec2(x,y),ivec2(0),ivec2(16,24));
        vec3 cell=texelFetch(foldMap,ij+ivec2(0,tile),0).rgb;
        field+=cell*wx[x]*wy[y];
        z[y][x]=cell.r;
    }
    lap+=amount*(sq(pitch.x)*dot(curvatureWeights(a.x),z*wy)+sq(pitch.y)*dot(curvatureWeights(a.y),wx*z));
    return amount*field;
}

vec3 localSkin(vec2 p,float t,float s,float below,float fold,float above,vec4 drive,out vec3 surface){
    surface=vec3(0.);
    if(!volumetric||orbit.z<=0.)return vec3(0.);
    vec3 gain=localGains(s<0.?wrinklesL:wrinklesR);
    vec3 facial=localGains(s<0.?facialL:facialR);
    vec4 axis=lidAxis(s);
    int base=s>0.?3:0;
    vec3 field=vec3(0.);
    float x=(abs(t)-1.)*axis.y;
    if(abs(t)>.86){
        float amount=smoothstep(-.8,.72,x)*smoothstep(.86,.99,abs(t));
        if(t>0.){
            float spread=1.+.085*max(x,0.);
            float angle=clamp((axis.w-axis.z)/max(1.,2.*axis.y),-.18,.18);
            vec2 pitch=vec2(1./.55,24./(7.7*spread));
            vec2 grid=vec2(0.,12.)+pitch*vec2(x+1.4,p.y-axis.w+(.21-angle)*x);
            field+=patchAt(grid,base,gain.x*amount,pitch,surface.z);
        }else{
            vec2 pitch=vec2(1./.39,24./6.6);
            vec2 grid=vec2(0.,12.)+pitch*vec2(x+1.1,p.y-axis.z-.36*x);
            field+=patchAt(grid,base+1,gain.y*amount,pitch,surface.z);
        }
    }
    if(abs(t)<.94){
        float u=abs(t);
        if(below>.35){
            float center=clamp(.72*lowerGap(t,s),2.6,5.4);
            vec2 pitch=vec2(8./(.86*axis.y),24./7.2);
            vec2 grid=vec2(8.+t*(8./.86),12.+(center-below)*pitch.y);
            float amount=gain.z*smoothstep(.35,1.48,below)*(1.-smoothstep(.68,.86,u));
            field+=patchAt(grid,base+2,amount,pitch,surface.z);

            // The broad malar attachment overlaps the lower lid. Neither
            // chart is cut off abruptly at the roll or the inner corner.
            pitch=vec2(9./axis.y,24./7.8);
            float low=clamp(lowerGap(t,s)+.75,3.8,7.8)-drive.z-.31*drive.w;
            grid=vec2(8.+9.*t,12.+(low-below)*pitch.y);
            amount=facial.z*smoothstep(1.7,3.6,below)*(1.-smoothstep(.70,.885,u));
            field+=patchAt(grid,base+8,amount,pitch,surface.z);
        }
        if(above>.3){
            float gate=1.-smoothstep(.69,.885,u);
            vec2 pitch=vec2(9./axis.y,24./6.2);
            vec2 grid=vec2(8.+9.*t,12.+(fold-.09)*pitch.y);
            float amount=facial.x*smoothstep(.3,1.45,above)*gate;
            field+=patchAt(grid,base+6,amount,pitch,surface.z);
            pitch.y=24./9.;
            grid.y=12.+(p.y-ridge(p,s).x-3.05)*pitch.y;
            field+=patchAt(grid,base+7,facial.y*gate,pitch,surface.z);
        }
    }
    return field;
}

// Sample the deformed orbital surface towards the key. Approximate
// an area light by smoothing the largest slope along a short ray.
float solidHeight(vec2 p,float s){
    ivec2 size=textureSize(membraneMap,0);
    int h=size.y/2;
    vec2 ij=clamp(p+vec2(.5*float(size.x-1),11.),vec2(0.),vec2(size.x-2,h-2));
    ivec2 a=ivec2(ij)+ivec2(0,s<0.?0:h);
    vec2 f=fract(ij);
    vec2 z=vec2(texelFetch(membraneMap,a,0).r,texelFetch(membraneMap,a+ivec2(0,1),0).r);
    vec2 w=vec2(texelFetch(membraneMap,a+ivec2(1,0),0).r,texelFetch(membraneMap,a+ivec2(1),0).r);
    return dot(mix(z,w,f.x),vec2(1.-f.y,f.y));
}
float blockedSky(vec2 p,float s,float height,float penumbra){
    float r=max(length(sun.xy),.04);
    vec2 direction=sun.xy/r;
    float horizon=-2.;
    for(int j=0;j<4;j++){
        float d=1.6+float(j)*(1.05+.47*float(j));
        horizon=max(horizon,(solidHeight(p+d*direction,s)-height)/d);
    }
    return smoothstep(-.46*penumbra,.53*penumbra,r*horizon-sun.z);
}

// DERMAL_RESPONSE
vec3 dermis(vec2 p,float t,float s,vec4 g,vec2 edge,float w,vec3 tone) {
    vec2 lid=p.y+edge*vec2(1.,-1.);
    vec3 C=eyeAxis(g.xy)*(sphere.x+sphere.z-sphere.y);
    float h=max(.055,pixel()*.80);
    vec4 taps=vec4(0.);
    float membrane=0.;
    vec3 material=vec3(0.);
    if(skinContact)membrane=membraneZ(p,s,h,taps,material);
    vec4 attachmentState=attachment(t,s);
    SkinField k=tissueAt(p,t,s,g,lid,C,membrane,attachmentState);
    vec3 foldSlope;
    vec3 local=localSkin(p,t,s,-edge.y,k.fold,-edge.x,attachmentState,foldSlope);
    // Include the changing tangent of the lower lid in both axes.
    foldSlope.xy=vec2(dFdx(local.r),dFdy(local.r))/pixel();
    // Wide shots can reuse the quad gradients. Take them while every lane
    // is still active. The close-up and curvature views retain the four
    // finite differences, in model space, even with a supersampled buffer.
    vec2 slope=vec2(dFdx(k.z),dFdy(k.z))/pixel();
    // La normale 2D pointe vers l’arcade. La portée se déplace avec
    // l’éclairage, y compris d’une commissure à l’autre.
    vec2 foldNormal=normalize(vec2(dFdx(k.fold),pixel()));
    vec2 lowerNormal=normalize(vec2(dFdx(k.lowerFold),pixel()));
    float lap=0.;

    vec2 face=vec2(p.x+s*anatomy.x,worldY(p.y,s));
    float medial=1.-smoothstep(3.,14.5,abs(face.x));
    float d=k.distanceToLid, v=variation(s);
    // Un seul champ de coordonnées sur les paupières jointes. Le pli
    // emporte plus de peau que la commissure. Aucun changement de carte
    // au milieu d'un clignement.
    float lag=skinContact?(s<0.?foldDrag.x:foldDrag.y):0.;
    float drive=(3.45*g.w-1.04*g.y-.65*lag)*bell((p.y-lid.x-2.6)/5.95)
        -.71*g.w*bell((p.y-lid.y+2.32)/4.8);
    float travel=1.-smoothstep(.16,1.,abs(t));
    vec2 uv=vec2(p.x*s+.047*t*p.y,p.y+.53*t*t+drive*travel)/vec2(39.,-32.);
    vec2 tipFlow=vec2(0.);
    if(volumetric){
        // Transport des pores par les coordonnées matérielles de la couche
        // externe. Le raccord s'estompe vers la joue et l'arcade fixes.
        float mobile=bell((p.y-lid.x-1.6)/8.45);
        uv+=vec2(material.x*mobile,.39*material.y*mobile-drive)*travel/vec2(39.,-32.);
        // Follow the material on BOTH sides of the endpoint. Fade onto
        // the pinned nose and temple, with no change of chart at |t|=1.
        float endY=t<0.?lidAxis(s).z:lidAxis(s).w;
        float fan=bell(((abs(t)-1.)*widthOf(s))/4.85)*bell((p.y-endY)/6.);
        float pull=s<0.?canthalParams.y:canthalParams.w;
        tipFlow=vec2(material.x,.52*material.y)*fan*(1.-travel)*min(1.,pull);
        uv+=tipFlow/vec2(39.,-32.);
    }
    vec2 hairRoot=p;
#ifdef BROW_MOTION
    // Inverse material map on the outer face of the solid. X in the atlas
    // points towards the temple. Transport pigment and skin together.
    float motion=s<0.?browMotion.x:browMotion.y;
    if(volumetric&&motion>0.){
        float transfer=motion*smoothstep(3.,10.,p.y)*(1.-smoothstep(20.,25.,abs(p.x)));
        hairRoot+=vec2(s*material.x,material.y)*transfer;
        vec2 poreRoot=vec2(hairRoot.x*s+.047*t*hairRoot.y,hairRoot.y+.53*t*t)/vec2(39.,-32.);
        uv=mix(uv,poreRoot,transfer);
    }
#endif
    uv+=vec2(.5)+vec2(.074,.11)*v;
    // Sample the central skin in a single, non-mirrored chart. Blend
    // samples, not their UVs, to avoid a stretch at the edge of the nose.
    vec2 centerUv=vec2(.457,.53)+(face+vec2(s*tipFlow.x,tipFlow.y))/vec2(38.,-33.);
#ifdef BROW_MOTION
    vec3 bridgeSlope;
    vec4 crease=compressionAt(face,bridgeSlope);
    centerUv+=crease.gb/vec2(38.,-33.);
#endif
    uv.y-=local.g/32.;
    centerUv.y-=local.g/33.;
    if(studyStage>=2 && grainScale!=1.){
        uv=(uv-.5)/grainScale+.5;
        centerUv=(centerUv-.5)/grainScale+.5;
    }
    vec2 ux=dFdx(uv), uy=dFdy(uv),cx=dFdx(centerUv),cy=dFdy(centerUv);



    // Différences centrées en coordonnées du modèle. En macro le rayon
    // ne descend jamais sous 55 μm. Les échantillons verticaux partagent
    // la même section, sans dérivée seconde de dFdx non définie en GLSL.
#ifndef WIDE
    {
        vec2 ex=vec2(h,0.);
        float dt=h*s/widthOf(s);
        float xl=tissueAt(p-ex,t-dt,s,g,margin(t-dt,s,g),C,taps.x,attachment(t-dt,s)).z;
        float xr=tissueAt(p+ex,t+dt,s,g,margin(t+dt,s,g),C,taps.y,attachment(t+dt,s)).z;
        float yd=tissueAt(p-ex.yx,t,s,g,lid,C,taps.z,attachmentState).z;
        float yu=tissueAt(p+ex.yx,t,s,g,lid,C,taps.w,attachmentState).z;
        slope=.5*vec2(xr-xl,yu-yd)/h;
        lap=(xl+xr+yd+yu-4.*k.z)/(h*h);
    }
#endif
#ifdef BROW_MOTION
    k.z+=crease.r;
    slope+=bridgeSlope.xy;
    lap+=bridgeSlope.z;
#endif
    k.z+=local.r;
    slope+=foldSlope.xy;
    lap+=foldSlope.z;
    vec3 cleanN=normalize(vec3(-slope,1.));

    vec3 map=textureGrad(skinMap,uv,ux,uy).rgb;
    if(medial>0.)map=mix(map,textureGrad(skinMap,centerUv,cx,cy).rgb,medial);
    float pigment=dot(map,vec3(.29,.55,.16))-.61;
    float pore=0.;
    vec2 detailSlope=vec2(0.);
    if(detail>.5){
        float pitch=max(.036,pixel());
        vec2 du=ux*pitch/pixel(), dv=uy*pitch/pixel();
        vec4 taps=vec4(textureGrad(skinMap,uv-du,ux,uy).g,textureGrad(skinMap,uv+du,ux,uy).g,
                       textureGrad(skinMap,uv-dv,ux,uy).g,textureGrad(skinMap,uv+dv,ux,uy).g);
        if(medial>0.){
            vec2 dx=cx*pitch/pixel(),dy=cy*pitch/pixel();
            taps=mix(taps,vec4(textureGrad(skinMap,centerUv-dx,cx,cy).g,textureGrad(skinMap,centerUv+dx,cx,cy).g,
                textureGrad(skinMap,centerUv-dy,cx,cy).g,textureGrad(skinMap,centerUv+dy,cx,cy).g),medial);
        }
        detailSlope=.047*(taps.yw-taps.xz)/pitch;
        pore=map.g-dot(taps,vec4(.25));
    }
    float roughSignal=mix(noise(uv*vec2(48.,57.)),noise(centerUv*vec2(48.,57.)),medial)-.5;
    float high=finish.y;
    vec3 N=normalize(vec3(-slope-detailSlope*high,1.));

    float rim=bell((k.lip-.66)/1.24)*k.span;
    float lash=d-foldsFor(s).x*mix(.77,.39,k.upper)*(1.-.52*smoothstep(.35,1.03,abs(t)));
    float wet=1.-.94*smoothstep(.44,1.,k.load);
    float waterline=wet*(1.-smoothstep(-.19,.105,lash))*k.span*(1.-k.upper);
    float inner=bell((t+.94)/.212)*bell((p.y-lidAxis(s).z)/4.34);
    float blush=sat((.61*rim+.53*inner+.29*k.inner+.28*waterline+.196*k.lowerRoll)*complexion.z);
    vec3 base=skinPigment(map,high);
    base*=mix(vec3(1.),vec3(.93,.61,.64),blush);
    // Warmth of the thin skin and directional shelter from the nose
    // are separate. The side facing the source gets the stronger fill.
    base*=exp(-vec3(.21,.32,.27)*k.tearTrough*complexion.z);
    base*=skinVariation(high,pore,pigment,roughSignal);
    base=mix(base,base*vec3(.84,.72,.91),.86*waterline);
    float coverLid=smoothstep(-2.,.84,p.y-lid.x);
    float pressure=k.load*k.vault*coverLid;
    if(volumetric){
        float thin=1.-smoothstep(.72,2.38,material.z);
        base*=vec3(1.+.035*thin,1.-.044*thin,1.-.028*thin);
    }
    float closing=min(1.,k.load)*(.14+.86*coverLid)*(1.-smoothstep(.72,1.23,abs(t)));
    float rough=clamp(complexion.x-.105*pressure-.088*k.tarsus-.052*k.lowerRoll-(.18*waterline+.055*rim)*finish.z
        +skinRoughness(high,pore,roughSignal),.20,.95);

    // Occultation du pli plus large sous une source étendue, contact
    // étroit à la jonction des paupières. La teinte dépend du tissu.
    float width=.38+.21*softness;
    float roots=.75+.25*noise(vec2(t*55.,.5*s+2.7*lash));
    float rootShade=k.span*mix(.36,.86,k.upper)*bell((lash-.095)/width)*roots;
    float lowRoots=k.cheekBlend*sat(1.-2.*k.upper)*k.span*bell((lash-.08)/.31);
    rootShade+=.23*lowRoots*(1.-rootShade)*smoothstep(-.64,-.10,t)*roots;
    float fringe=k.upper*k.span*bell((d-.41)/.70)*smoothstep(-.76,-.22,t);
    base*=1.-.42*fringe;
    rootShade+=.21*k.span*bell((d-.11)/.34)*(1.-rootShade);
    float edgeShade=k.span*mix(.46,.61,k.upper)*bell(d/.32);
    // Une ligne de contact étroite occulte le ciel. Le bourrelet projette
    // une ombre plus large sur le versant mobile, en lumière directe.
    float facing=dot(foldNormal,sun.xy);
    float elevation=smoothstep(-.28,.97,facing);
    float rollDepth=min(2.,k.flex)*(1.-upperSoftness*.41*smoothstep(.43,1.,abs(t)));
    float shift=.11+.64*elevation*(.52+.48*rollDepth);
    float blur=sqrt(max(.01,softness*upperShade.w));
    float radius=.28+(.54+.56*elevation)*blur+.45*upperSoftness;
    float section=k.fold*foldNormal.y;
    float shade=bell((section+shift)/radius)*(1.-smoothstep(-.21,.47,section));
    float foldLight=exp(-layers.w*upperShade.y*rollDepth*(.14+1.23*elevation)*shade*(1.-.25*upperSoftness));
    if(volumetric){
        float overlap=smoothstep(.15,2.4,p.y-lid.x)*(1.-smoothstep(.72,1.08,abs(t)));
        float shelter=0.;
        if(overlap>0.&&p.y<24.&&layers.w>0.)shelter=blockedSky(p,s,k.z,blur);
        float micro=.62*rollDepth*(.12+.78*elevation)*shade;
        foldLight=exp(-layers.w*upperShade.y*(micro+.69*overlap*shelter));
    }
    // A soft short shadow on the cheek, directed away from the source.
    float offset=k.lowerFold*lowerNormal.y;
    float lift=dot(lowerNormal,sun.xy);
    float loCast=bell((offset+.69*lift)/(.82+.53*blur+.75*k.cheekBlend));
    float loCavity=mix(.245*bell(offset/.43)+.16*bell(offset/1.56),
        .39*bell(offset/1.72),k.cheekBlend);
    float loDim=k.lowerWeight*layers.w;
    foldLight*=exp(-loDim*(.116+.54*abs(lift))*loCast);
    // The broad ambient shelter under the orbital ridge remains when
    // the lid unfolds. Direct shadowing follows the mobile surface.
    float skull=p.x*s/14.15;
    vec4 arc=ridge(p,s);
    float browY=arc.x+(volumetric?.35*attachmentState.x:0.);
    float widthRatio=arc.y/6.35;
    float slopeY=max(0.,sun.y)/max(.47,sun.z);
    float recess=max(0.,faceBase(skull,browY,arc,s)-k.z);
    float toRidge=browY-p.y;
    float coverSky=bell((skull+.11-.3*sun.x*s)/1.04)*bell((toRidge-5.5*widthRatio)/(2.3+2.*widthRatio));
    float shadeBrow=(1.-smoothstep(-2.2*blur,3.8*blur,toRidge-(1.4+recess)*slopeY-2.65*widthRatio));
    float orbitLight=exp(-socketShade*layers.w*coverSky*min(arc.z,2.)*
        (.36+.9*shadeBrow)*smoothstep(.0,4.2,toRidge));
    float cavity=(.96-.29*upperSoftness)*k.crease+.28*k.flex*bell((section+.15)/(1.23+.68*upperSoftness));
    if(volumetric){
        orbitLight=mix(orbitLight,1.,.34*(1.-smoothstep(8.,14.,toRidge)));
        cavity*=.72+.16*sat(attachmentState.y-1.);
    }
    float folds=exp(-upperShade.x*cavity-loDim*loCavity-.34*k.orbitalShade-.21*k.wrinkle-(volumetric?.35:.63)*k.inner);
    float ao=mix(1.,folds*(1.-rootShade)*(1.-edgeShade),layers.w)*orbitLight;
    float noseShade=.15+.57*smoothstep(-.42,.84,s*sun.x+.42*sun.y);
    ao*=exp(-layers.w*k.tearTrough*noseShade);
    // Le creux sous l’arcade reste ombré même lorsque le pli se relâche.
    float hood=k.socketHollow*(.55+.50*smoothstep(-.28,.91,sun.y));
    ao*=exp(-layers.w*k.load*(.83*hood+.42*sq(1.-cleanN.z)
        +.47*bell((p.y-lid.y+1.)/1.53)*k.span*(.84+.54*sun.y)));
    // The medial walls shelter the inner corners from the key and
    // some of the sky. The narrow, convex dorsum catches a softer glint.
    float sidewall=bell((abs(face.x)-(8.1+.08*face.y))/4.5)*bell((face.y-2.8)/10.5);
    float bridge=medial*bell(face.x/(nose.x*.62))*bell((face.y+3.)/10.);
    ao=mix(ao,1.,medial)*exp(-layers.w*min(orbit.y,1.6)*sidewall*
        (.44+.42*sat(-s*smoothstep(0.,3.,abs(face.x))*sun.x+.12*sun.y)));
#ifdef BROW_MOTION
    ao*=exp(-.78*layers.w*crease.a);
#endif
    // The local concavity shadows the recessed side only. Retain the
    // independent contact control at the upper insertion.
    float upperSeat=k.upper*bell(k.fold/1.76);
    ao*=exp(-layers.w*local.b*mix(1.3,1.94*upperShade.x,upperSeat));
    foldLight=mix(foldLight,1.,medial);
    // The thin, slightly glossy pad shelters the pink wet margin.
    float foldPad=min(1.,k.rimPad*2.);
    float contactSide=bell((d-.22)/.86);
    ao*=exp(-layers.w*foldPad*(.24*contactSide+.31*sat(-cleanN.y)));
    // Express the fine relief and the deformed head in one coordinate system.
    // Blend directions before incidence and highlights are evaluated.
    if(studyStage>=4){
        N=normalize(mix(headSkin.N,N,w));
        base=mix(headSkin.base,base*tone,w);
        rough=mix(headSkin.rough,rough,w);
        ao=mix(headSkin.access,ao,w);
        foldLight=mix(directVisibility,foldLight,w);
    }
    float nl=dot(N,sun);
    // Broader than a pore or a fold, the cheek, bridge and outer wall
    // receive the key according to their orientation in skull space.
    float broadForm=sat(faceForm.x+faceForm.y+faceForm.z)*smoothstep(.4,4.6,d);
    // The foreshortened side sees less of the frontal fill. Drive this
    // with the actual normal and depth, also under a moving key light.
    float recede=smoothstep(.35,1.05,s*cleanN.x)*smoothstep(6.,16.,p.x*s);
    float wrap=complexion.w*(.24+.14*softness)*(1.-.62*broadForm);
    vec3 scatter=vec3(.126,.038,.019)*complexion.w*bell((nl+.14)/(.32+.17*softness));
    float broad=clamp(1.+.49*sun.x*p.x/14.+.19*sun.y*p.y/8.,.47,1.32);
    broad=mix(broad,.90+.1*sun.y,medial);
    // One illumination gradient in face space. Both orbits see the same
    // source. The large change in incidence comes from the actual normal.
    float keyFalloff=clamp(1.02+.46*sun.x*face.x/46.+.12*sun.y*face.y/13.,.48,1.48);
    broad=mix(broad,keyFalloff,sat(.78*faceForm.x));
    // Approximate a nearby softbox. The inverse-square falloff is driven
    // by the rendered surface, including moving brow and cheek volumes.
    // The local light approximation used to measure only depth along Z.
    // On the return beyond the canthus, account for the component of
    // travel towards (or away from) the light along the lateral axis.
    float travelX=studyStage>=4?max(0.,(t-.94)*widthOf(s)):0.;
    float range=clamp((k.z-sphere.x+s*sun.x*travelX)/34.,-.51,.20);
    broad*=mix(1.,1./sq(1.-range),broadForm);
    // The nasal root and upper orbit obscure part of the overhead light.
    float skyFill=1.+broadForm*(.39*cleanN.y+.30*cleanN.z-.41);
    skyFill*=1.-.56*recede;
    // A lateral key can reach the temple even as it turns away from
    // the forward fill. The source direction is in local head space.
    float sideKey=studyStage>=4?smoothstep(0.,.63,s*sun.x):0.;
    broad*=1.-.43*recede*(1.-sideKey);
    float oblique=pow(max(0.,dot(cleanN,sun)),2.);
    float shelter=smoothstep(.4,4.,recess)*bell((p.y+1.)/8.4);
    broad*=1.+broadForm*(.36*(oblique-.46)-.24*shelter*layers.w);
    if(studyStage>=4){
        wrap=mix(headSkin.wrap,wrap,w);
        broad=mix(headSkin.broad,broad,w);
        skyFill=mix(headSkin.sky,skyFill,w);
        closing*=w;
    }
    vec3 skin=lightSkin(base,nl,wrap,skyFill,foldLight,broad,ao);
    // La peau tendue reçoit moins de lumière indirecte sous le bombé.
    if(closing>0.){
        float lambert=sat((nl+.14*wrap)/(1.+.14*wrap));
        float form=pow(lambert,1.35);
        float sky=.65+.35*cleanN.y;
        vec3 indirect=vec3(.108,.105,.119)*sky;
        vec3 wrapped=base*(indirect+(.96*form*foldLight+scatter*.57)*mix(1.,broad,.22))*ao;
        skin=mix(skin,wrapped,closing);
    }

    // Spéculaire à énergie modérée. Les zones de bord deviennent plus
    // lisses grâce à la continuité avec le film humide.
    vec3 H=normalize(sun+normalize(dermalView-localSkinPoint));
    vec3 reflection=sheenSkin(dot(N,H),nl,rough,ao,foldLight,1.+3.*k.tarsus*w);
    vec3 spec=vec3(0.);
    spec+=vec3(.046,.037,.031)*bell(lash/.17)*(1.-k.upper)*k.span
        *wet*finish.z*sat(.28+1.65*roughSignal)*complexion.y;
    float shine=pow(sat(dot(cleanN,H)),8.-2.4*upperSoftness);
    spec+=vec3(.164,.133,.105)*pressure*shine*ao*complexion.y*
        (.94+.55*roughSignal+min(.58,abs(pore)*4.))*foldLight*sat(nl+.24);
    // La décroissance autour des cils s’atténue au sommet du globe.
    float still=smoothstep(8.4,13.8,p.y)*smoothstep(-5.4,-.23,-toRidge);
    float rest=p.y-(5.1-4.1*min(1.,sq(t)));
    float surround=.29+.71*exp(-.092*max(0.,mix(d,rest,still))*(1.-.77*closing*min(1.,k.vault)));
    // The thin skin below the fold catches a wide, broken highlight.
    float tarsalLight=pow(sat(dot(cleanN,H)),6.);
    spec+=vec3(.11,.086,.055)*k.tarsus*ao*complexion.y*tarsalLight*
        (.94+.52*roughSignal+min(.6,abs(pore)*4.))*foldLight;
    float facingCheek=smoothstep(-.83,.77,t)*k.cheekBlend;
    spec+=vec3(.047,.039,.033)*k.lowerRoll*ao*complexion.y*(1.+1.47*facingCheek)*
        pow(sat(dot(cleanN,H)),4.)*(.82+1.05*roughSignal+min(.54,abs(pore)*6.))*foldLight;
    float scatterPad=pow(sat(dot(cleanN,H)),9.);
    spec+=vec3(.057,.041,.032)*foldPad*scatterPad*ao*complexion.y*
        (.91+.53*roughSignal+min(.42,abs(pore)*4.))*foldLight;
    float moist=wet*bell((d-.41)/.36)*(1.-k.upper)*k.span;
    spec+=vec3(.1,.078,.062)*moist*finish.z*sat(.28+1.36*roughSignal)*sat(.4+nl);
    spec+=vec3(.106,.092,.081)*bridge*pow(sat(dot(cleanN,H)),11.)*
        complexion.y*sat(orbit.y)*(.96+.35*roughSignal);
    // Broad broken sheen over the malar eminence and frontal bone.
    float cheekLight=bell((p.y+12.8-skullForm.z-.20*p.x*s)/5.8)*bell((p.x*s-9.6)/13.);
    float convex=faceForm.z*cheekLight+.42*faceForm.x*bell((toRidge+1.)/4.6);
    spec+=vec3(.126,.097,.079)*min(1.5,convex)*broadForm*pow(sat(dot(cleanN,H)),14.)*
        ao*complexion.y*(.83+.58*roughSignal+min(.6,abs(pore)*4.));
    float lining=wet*bell((d-.29)/.42)*(1.-k.upper)*k.span*finish.z;
    skin+=vec3(.079,.039,.028)*lining*sat(1.-.47*abs(t))*(.9+.3*roughSignal);
    surround=mix(surround,.80,medial);
    float envelope=.96-.08*smoothstep(5.,21.,abs(face.y))-.17*smoothstep(32.,53.,abs(face.x));
    surround=mix(surround,envelope,.64*faceForm.w);
    if(studyStage>=4){
        reflection*=mix(headSkin.specular,1.,w);
        spec*=tone;
    }
    return (skin+reflection+w*spec)*mix(1.,surround,w)*finish.x;
}

uniform vec3 scleraTone;
// MEDIAL_RETURN

// A surface shader in head coordinates. Lighting follows the rotated
// head, pigment follows tissue and all occlusion is intrinsic to the orbit.
bool shadeOrbit(inout vec3 lit, vec3 tint, float wetReturn, float tearRim){
    float s=sign(localSkinPoint.x);
    vec4 origin=s<0.?originL:originR;
    vec2 p=localSkinPoint.xy-origin.xy;
    p=mat2(origin.z,-origin.w,origin.w,origin.z)*p-vec2(0.,.1*s);
    pixelSizeMM=clamp(sqrt(abs(determinant(mat2(dFdx(p),dFdy(p))))),.009,.8);
    float t=lidT(p.x,s);
    vec4 g=eye(s);
    vec2 lid=margin(t,s,g);
    vec2 edge=(lid-p.y)*vec2(1.,-1.);
    // Use distances to the two moving margins in mm. The cheek, brow,
    // nasal bridge and temple all keep the continuous face material.
    float spill=max(0.,(abs(t)-.90)*widthOf(s));
    float below=max(0.,-edge.y);
    // The upper fold remains attached near the orbital rim when the
    // mobile edge descends. Its support cannot shrink with the opening.
    float foldTop=5.1-4.1*min(1.,sq(t));
    float reach=max(0.,p.y-max(lid.x,foldTop));
    float pad=(1.-smoothstep(1.,7.8,below))*(1.-smoothstep(3.,11.,reach));
    float weight=pad*(1.-smoothstep(.75,5.5,spill))*smoothstep(-8.,3.,localSkinPoint.z);
    if(studyStage>=4){
        // The socket follows the brow above, and ends where the mobile
        // lower lid meets the cheek. The membrane atlas ends 11 mm below
        // its axis. Extending its final row down the face creates a shelf.
        float above=p.y-ridge(p,s).x;
        float outer=1.-smoothstep(3.,15.,(t-1.)*widthOf(s));
        float inner=smoothstep(2.,8.,abs(localSkinPoint.x));
        float crown=1.-smoothstep(3.,12.,above);
        // Follow the lower lid arch. The centre carries more of the
        // mobile pad than the two ends of the opening.
        float arch=1.-smoothstep(.15,.83,abs(t));
        float cheek=smoothstep(-11.,-3.5-3.7*arch,p.y);
        float front=smoothstep(-29.,-6.,localSkinPoint.z);
        float support=outer*inner*crown*cheek*front;
        weight=(weight+support*(1.-weight))*smoothstep(-11.,-9.,p.y);
    }
    if(weight<=.0001)return false;
    vec3 tone=tint/vec3(.43415,.20508,.14126);
    vec3 surface=dermis(p,t,s,g,edge,studyStage>=4?weight:1.,tone);
    float inside=(1.+t)*widthOf(s);
    if(inside<6.){
        float dist=min(edge.x,edge.y);
        float aa=max(.053,1.1*pixel());
        float opening=smoothstep(.03,.24,lid.x-lid.y);
        float lining=smoothstep(-aa,aa,dist)*smoothstep(-aa,.17+aa,inside)
                    *opening*smoothstep(.0,.8,tearRim);
        float coverage=max(wetReturn,1.-smoothstep(3.7,5.7,inside));
        if(lining*coverage>.001){
            vec3 lake=wetLining(p,t,s,g,max(vec2(0.),edge));
            surface=mix(surface,studyStage>=4?lake*tone:lake,lining*coverage);
        }
    }
    if(studyStage>=4){
        lit=surface;
        return true;
    }
    // A–D are retained as immutable material comparisons.
    surface*=tone;
    if(studyStage==3){
        lit=mix(lit,surface,weight);
        return true;
    }
    vec3 mapped=filmResponse(surface);
    // Keep the chromaticity of the rest of the face on the lower pad.
    // Carry only the relief in luminance, with the wet line and the thin
    // red edge evaluated on the mobile margin itself.
    vec3 Y=vec3(.2126,.7152,.0722);
    float cheek=smoothstep(.55,3.8,below+spill);
    vec3 hue=lit/max(.0001,dot(lit,Y));
    mapped=mix(mapped,hue*dot(mapped,Y),cheek);
    lit=mix(lit,mapped,weight);
    return true;
}
