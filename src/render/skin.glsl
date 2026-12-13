// Relief orienté vers la caméra, en millimètres dans le repère du globe.
// Les quatre composantes de foldsFor sont propres à chaque œil.
uniform float upperSoftness, skinTension;
uniform highp sampler2D membraneMap;
uniform vec2 foldDrag;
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
uniform vec4 upperShade;  // creux, portée sur la peau, portée sur l’œil, pénombre
uniform vec3 orbit;       // enveloppement, racine du nez, ridules
uniform vec4 browArcL,browArcR,browEndsL,browEndsR;
uniform sampler2D browMap;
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
vec4 ridge(vec2 p,float s){
    vec4 arc=s<0.?browArcL:browArcR,ends=s<0.?browEndsL:browEndsR;
    float x=p.x*s,over=x-clamp(x,-13.5,15.5);
    float d=x-over+over*inversesqrt(1.+sq(over*.25))-arc.x;
    float y=arc.y-arc.z*d*d+(d<0.?ends.x*smoothstep(0.,arc.x+13.5,-d)
                                      :ends.y*smoothstep(0.,15.5-arc.x,d));
    y=mix(y,11.7-worldY(0.,s),medialWeight(anatomy.x+x));
    return vec4(y,arc.w,ends.zw);
}
float faceBase(float skull,float y,vec4 arc,float s){
    float d=(y-arc.x)/arc.y;
    float brow=exp(-d*d/(1.+2.55*sq(max(0.,d))))*bell((skull+.08)/1.32);
    float cheek=bell((y+14.2-1.6*skull)/6.9)*bell((skull-.19)/1.26);
    float eye=sphere.x-4.34-1.16*skull-.41*skull*skull+9.05*arc.z*brow+3.16*cheek;
    float x=abs(anatomy.x+14.15*skull),root=medialWeight(x);
    if(x>=18.)return eye;
    float h=worldY(y,s),shaft=smoothstep(0.,17.,5.75-h),forehead=smoothstep(1.,15.,h);
    float z=sphere.x-3.63+5.68*forehead;
    float rise=6.2+5.2*shaft-3.65*forehead-1.02*bell((h-4.4)/3.7);
    float width=nose.x*(.94+.09*shaft+.45*forehead);
    return mix(eye,z,root)+orbit.y*rise*bell(x/width)*(1.-smoothstep(8.,18.,x));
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

struct SkinField {
    float z;
    float upper;
    float distanceToLid;
    float span;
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
SkinField tissueAt(vec2 p,float t,float s,vec4 g,vec2 lid,vec3 capCenter,float membrane) {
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
        float region=(1.-blendTissue(14.,17.8,abs(p.x)))*blendTissue(-10.8,-7.,p.y)*(1.-blendTissue(11.,14.7,p.y));
        if(volumetric)region*=1.-blendTissue(1.,6.,p.y);
        mantle=mix(mantle,membrane,region);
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
    float z=mix(receptacle,cover(mantle,receptacle,2.4+1.4*taut+.39*seatDepth),orbit.x);
    // The upper XPBD surface now runs to the forehead. Use its depth
    // directly in the orbit, without superimposing the brow a second time.
    // Taper only towards the lateral boundary and the top of the atlas.
    if(volumetric){
        float solidRegion=blendTissue(.5,5.5,p.y)*(1.-blendTissue(17.,24.,abs(p.x)))*
            (1.-blendTissue(19.,26.,p.y));
        z=mix(z,mix(receptacle,membrane,orbit.x),solidRegion);
    }
    float anchor=bell((p.y-axis)/(volumetric?4.25:3.45))*blendTissue(.65-.08*taut,1.055+.105*taut,u)*(1.-(volumetric?.37:.2)*taut);
    z=mix(z,sphere.x-6.46+.33*(1.-t),anchor);
    z-=.46*corner+.32*lateral;

    // Le pli se déroule pendant la descente du tarse. Une partie reste
    // ancrée à l'arcade. La courbe se détache du bord avant la commissure.
    float soften=upperSoftness;
    vec4 section=sectionAt(t,s);
    float travel=lid.x-section.x-.88*section.y;
    float foldY=section.w+(1.-blendTissue(.27,.98,u))*
        ((.54-.25*g.w)*travel-.22*g.y+.18*g.w+lag);
    float fold=p.y-foldY;
    float weight=bell((t-.04)/1.4)*(1.-blendTissue(.79,skinContact?1.:1.13,u));
    // The crease fades out beyond the tarsus before reaching the corners.
    weight*=1.-.27*blendTissue(.54,.91,t);
    // Le tarse se déplie à la fermeture. Le bourrelet et le fond du
    // pli ne perdent pas leur relief à la même vitesse.
    // Le pli s’amenuise avant le canthus. La paupière reste portée par
    // le globe après que le sillon a disparu.
    float endFade=blendTissue(.36,1.03,u);
    float taper=1.-soften*.49*endFade;
    float tension=1.-smoothstep(.0,1.,g.w);
    float flex=f.z*weight*(.15+.85*tension)*(.92+.08*cos(6.7*t+.94*v))*(1.-soften*.14*endFade);
    float core=fold+(1.-.72*soften)*(.057*sin(7.*t+v)+.03*sin(14.8*t-.5*v));
    float furrow=taper*bell(core/(.26+.21*g.w+.22*sq(t)+soften*(.126+.15*u)));
    // The tarsal plate rolls over the dome between the lash line and
    // the anchored crease. It flattens under the fold as the eye closes.
    float spacing=max(.78,foldY-lid.x);
    float phase=(p.y-lid.x)/spacing;
    float cushion=bell((phase-.49-.045*soften)/(.49+.112*soften+.06*taut))*smoothstep(.62,3.35,spacing);
    float roll=bell((fold-2.23-.39*soften)/(2.72+.85*soften));
    z+=flex*(volumetric?.64:1.-.21*taut)*(1.14*roll-(.24-.092*soften)*furrow+(1.27-.09*soften)*cushion);
    z-=(.44-.115*soften)*flex*bell((fold+.11)/(.93+.41*soften));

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
    float under=gap-below;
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
    float lowCore=under+.064*sin(7.*t+.9*v)+.03*cos(14.*t+v);
    float breaks=.86+.102*cos(t*12.-v)+.068*sin(t*21.+2.*v);
    float grooveMask=rollMask*params.y*(.59+.47*bell((t-.23)/.51))*breaks*(1.-.19*g.w);
    grooveMask*=1.-soft*(.57+.25*templeMix);
    float groove=bell(lowCore/(.38+.10*t*t+.08*g.w+.21*soft));
    // The thin mobile strip swells above the groove. A second broad
    // transition picks up the cheek without a second parallel crease.
    float cushionLow=.67*lowerRoll+.23*bell((along-.61)/.82);
    z+=(volumetric?.68:1.)*volume*cushionLow-grooveMask*(.078*groove+.194*bell((under+.05)/1.15));
    z+=.37*volume*bell((under+2.86)/3.48);

    // A wide, oblique hollow starts below the inner canthus. Its medial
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

    // Ridules interrompues : les branches extérieures restent attachées
    // à la tempe. Les petites rides tarsales sont advectées par le pli.
    float temple=p.y-axis-.16+.13*sin(t*9.+v);
    // Folds of skin continue past the outer canthus. The corner of the
    // opening sits slightly underneath the raised upper lip.
    float crease=temple+.50*dx-.074*dx*dx+.065*sin(dx*2.+v);
    float tail=creaseGain*blendTissue(.86,1.035,t)*bell((t-1.06)/.265);
    z+=tail*(.26*bell((crease-.62)/.79)-.21*bell(crease/.26));
    float fan=bell((t-1.08)/.21)*(bell((temple-3.9*(t-1.))/.17)
        +.70*bell((temple+1.17+5.25*(t-1.))/.21));
    float fine=bell((fold+.84+.21*sin(4.4*t+v))/.18)*flex*.53
        +.49*bell((under-.92+.51*t+.19*cos(8.*t+v))/.23)*rollMask*bell((t-.34)/.52)
        +.38*bell((under+.98+.31*sin(t*6.+.77*v))/.29)*rollMask*bell((t+.2)/.48);
    fine+=fineFold;
    float wrinkles=orbit.z*(fan+.76*fine);
    z-=.046*wrinkles;
    // The tarsal roll can stretch below the ridge, but must not lift
    // the bony crest during a blink. Keep globe contact authoritative.
    float seat=blendTissue(8.4,13.8,p.y)*blendTissue(-5.4,-.23,p.y-arc.x);
    // The projected eyelids meet an analytic, stationary midline.
    float noseSeat=1.-smoothstep(3.,12.,abs(anatomy.x+p.x*s));
    z=mix(z,base,seat+noseSeat*(1.-seat));
    // Réimposer la butée après l'interpolation, le pli et les ridules.
    // Les marges peuvent s'amincir, sans rentrer dans le globe.
    if(skinContact){
        float minimum=support+thickness*mix(.36,.64,smoothstep(.04,1.56,outerDistance));
        z=cover(z,minimum,.34+.32*taut);
    }

    SkinField k;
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
    k.orbitalShade=.83*lateral+2.4*tail*bell(crease/.35);
    k.load=load;
    k.vault=vault;
    k.socketHollow=socketHollow;
    k.tarsus=flex*cushion;
    k.inner=corner;
    k.wrinkle=wrinkles;
    return k;
}

vec3 dermis(vec2 p,float t,float s,vec4 g,vec2 edge) {
    vec2 lid=p.y+edge*vec2(1.,-1.);
    vec3 C=eyeAxis(g.xy)*(sphere.x+sphere.z-sphere.y);
    float h=max(.055,pixel()*.80);
    vec4 taps=vec4(0.);
    float membrane=0.;
    vec3 material=vec3(0.);
    if(skinContact)membrane=membraneZ(p,s,h,taps,material);
    SkinField k=tissueAt(p,t,s,g,lid,C,membrane);
    // Wide shots can reuse the quad gradients. Take them while every lane
    // is still active. The close-up and curvature views retain the four
    // finite differences, in model space, even with a supersampled buffer.
    vec2 slope=vec2(dFdx(k.z),dFdy(k.z))/pixel();
    // La normale 2D pointe vers l’arcade. La portée se déplace avec
    // l’éclairage, y compris d’une commissure à l’autre.
    vec2 foldNormal=normalize(vec2(dFdx(k.fold),pixel()));
    vec2 lowerNormal=normalize(vec2(dFdx(k.lowerFold),pixel()));
    float lap=0.;
    float fade=socket(p,t,s);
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
    if(volumetric){
        // Transport des pores par les coordonnées matérielles de la couche
        // externe. Le raccord s'estompe vers la joue et l'arcade fixes.
        float mobile=bell((p.y-lid.x-1.6)/8.45);
        uv+=vec2(material.x*mobile,.39*material.y*mobile-drive)*travel/vec2(39.,-32.);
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
    vec2 centerUv=vec2(.457,.53)+face/vec2(38.,-33.);
#ifdef BROW_MOTION
    vec3 bridgeSlope;
    vec4 crease=compressionAt(face,bridgeSlope);
    centerUv+=crease.gb/vec2(38.,-33.);
#endif
    vec2 ux=dFdx(uv), uy=dFdy(uv),cx=dFdx(centerUv),cy=dFdy(centerUv);
    if(fade<.0001 || (diagnostic<.5 && finish.x<=0.)) return vec3(0.);
    if(min(edge.x,edge.y)>max(.15,pixel())) return vec3(0.);

    // Différences centrées en coordonnées du modèle. En macro le rayon
    // ne descend jamais sous 55 μm. Les échantillons verticaux partagent
    // la même section, sans dérivée seconde de dFdx non définie en GLSL.
#ifndef WIDE
    {
        vec2 ex=vec2(h,0.);
        float dt=h*s/widthOf(s);
        float xl=tissueAt(p-ex,t-dt,s,g,margin(t-dt,s,g),C,taps.x).z;
        float xr=tissueAt(p+ex,t+dt,s,g,margin(t+dt,s,g),C,taps.y).z;
        float yd=tissueAt(p-ex.yx,t,s,g,lid,C,taps.z).z;
        float yu=tissueAt(p+ex.yx,t,s,g,lid,C,taps.w).z;
        slope=.5*vec2(xr-xl,yu-yd)/h;
        lap=(xl+xr+yd+yu-4.*k.z)/(h*h);
    }
#endif
#ifdef BROW_MOTION
    k.z+=crease.r;
    slope+=bridgeSlope.xy;
    lap+=bridgeSlope.z;
#endif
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
    vec3 tint=mix(vec3(.82,.588,.449),map,clamp(high,0.,1.4));
    vec3 base=pow(max(tint,vec3(.012)),vec3(2.2))*vec3(.80,.79,.91);
    base*=mix(vec3(1.),vec3(.93,.61,.64),blush);
    // Warmth of the thin skin and directional shelter from the nose
    // are separate. The side facing the source gets the stronger fill.
    base*=exp(-vec3(.21,.32,.27)*k.tearTrough*complexion.z);
    base*=max(.5,1.+high*(1.1*pore+.75*pigment+.03*roughSignal));
    base=mix(base,base*vec3(.84,.72,.91),.86*waterline);
    float coverLid=smoothstep(-2.,.84,p.y-lid.x);
    float pressure=k.load*k.vault*coverLid;
    if(volumetric){
        float thin=1.-smoothstep(.72,2.38,material.z);
        base*=vec3(1.+.035*thin,1.-.044*thin,1.-.028*thin);
    }
    float closing=min(1.,k.load)*(.14+.86*coverLid)*(1.-smoothstep(.72,1.23,abs(t)));
    float rough=clamp(complexion.x-.105*pressure-.088*k.tarsus-.052*k.lowerRoll-(.18*waterline+.055*rim)*finish.z
        +high*(.13*roughSignal-.68*pore),.20,.95);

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
    // A soft short shadow on the cheek, directed away from the source.
    float offset=k.lowerFold*lowerNormal.y;
    float lift=dot(lowerNormal,sun.xy);
    float loCast=bell((offset+.69*lift)/(.82+.53*blur+.75*k.cheekBlend));
    float loCavity=mix(.245*bell(offset/.43)+.16*bell(offset/1.56),
        .39*bell(offset/1.72),k.cheekBlend);
    float loDim=k.lowerWeight*layers.w;
    foldLight*=exp(-loDim*(.116+.54*abs(lift))*loCast);
    // Area light visibility from the brow ridge. Use a broad penumbra
    // over the upper orbit. None of the attenuation travels with the lid.
    float skull=p.x*s/14.15;
    vec4 arc=ridge(p,s);
    float browY=arc.x;
    float widthRatio=arc.y/6.35;
    float slopeY=max(0.,sun.y)/max(.47,sun.z);
    float recess=max(0.,faceBase(skull,browY,arc,s)-k.z);
    float toRidge=browY-p.y;
    float coverSky=bell((skull+.11-.3*sun.x*s)/1.04)*bell((toRidge-5.5*widthRatio)/(2.3+2.*widthRatio));
    float shadeBrow=(1.-smoothstep(-2.2*blur,3.8*blur,toRidge-(1.4+recess)*slopeY-2.65*widthRatio));
    float orbitLight=exp(-socketShade*layers.w*coverSky*min(arc.z,2.)*
        (.36+.9*shadeBrow)*smoothstep(.0,4.2,toRidge));
    float cavity=(.96-.29*upperSoftness)*k.crease+.28*k.flex*bell((section+.15)/(1.23+.68*upperSoftness));
    float folds=exp(-upperShade.x*cavity-loDim*loCavity-.34*k.orbitalShade-.21*k.wrinkle-.63*k.inner);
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
    ao*=exp(-1.04*layers.w*crease.a);
#endif
    foldLight=mix(foldLight,1.,medial);
    float nl=dot(N,sun);
    float wrap=complexion.w*(.24+.14*softness);
    float diffuse=sat((nl+wrap)/(1.+wrap));
    vec3 scatter=vec3(.126,.038,.019)*complexion.w*bell((nl+.14)/(.32+.17*softness));
    float broad=clamp(1.+.49*sun.x*p.x/14.+.19*sun.y*p.y/8.,.47,1.32);
    broad=mix(broad,.90+.1*sun.y,medial);
    vec3 skin=base*(vec3(.144,.151,.166)+(.77*diffuse*foldLight+scatter*mix(.56,1.,foldLight))*broad)*ao;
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
    vec3 H=normalize(sun+vec3(0.,0.,1.));
    float spread=sq(rough)+.13*softness;
    float gloss=pow(sat(dot(N,H)),max(4.,5.6/sq(spread)));
    vec3 spec=vec3(.041,.037,.032)*gloss*ao*foldLight*complexion.y*(1.+3.*k.tarsus)
             *sat(nl+.24)*(.25+.36/spread);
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
    float moist=wet*bell((d-.41)/.36)*(1.-k.upper)*k.span;
    spec+=vec3(.1,.078,.062)*moist*finish.z*sat(.28+1.36*roughSignal)*sat(.4+nl);
    spec+=vec3(.106,.092,.081)*bridge*pow(sat(dot(cleanN,H)),11.)*
        complexion.y*sat(orbit.y)*(.96+.35*roughSignal);
    if(diagnostic>0.){
        float show=smoothstep(.0,.32,fade);
        if(diagnostic<1.5) return vec3(.38)*(.22+.78*foldLight*sat((dot(cleanN,sun)+.26)/1.26))*ao*show;
        if(diagnostic<2.5) return pow(.5+.5*N,vec3(2.))*show;
        if(diagnostic<3.5) return vec3(sq(sat((k.z-sphere.x+9.)/17.)))*show;
        if(diagnostic<4.5) return vec3(sq(.5-.5*lap/(abs(lap)+.65)))*show;
        if(diagnostic<5.5) return spec*show;
        if(diagnostic<6.5) return vec3(sq(rough))*show;
        return base*show;
    }
    // Sample in the fixed anatomical frame. Hair pigment and a softer
    // shadow below the shaft stay clear of both the eye and the lash line.
    float hairY=toRidge;
#ifdef BROW_MOTION
    if(motion>0.)hairY=ridge(hairRoot,s).x-hairRoot.y;
#endif
    if(arc.w>0. && abs(hairY)<5.9 && abs(hairRoot.x)<20.){
        vec2 st=vec2(.5+hairRoot.x*s/40.,(s<0.?.25:.75)+hairY/24.);
        float lod=max(0.,log2(pixel()*40.));
        float strands=textureLod(browMap,st,lod).r;
        float contact=textureLod(browMap,st+vec2(.002*sun.x*s,-.006*sun.y),max(lod,3.55)).r;
        float strength=arc.w*(1.-medial)*(1.-smoothstep(4.6,5.9,abs(hairY)))*smoothstep(.2,2.,p.y-lid.x);
        vec3 trans=exp(-strength*(strands*vec3(3.2,3.9,4.1)+.96*contact));
        skin=skin*trans+vec3(.011,.006,.003)*(1.-trans)*(.4+.6*diffuse)*ao;
        spec*=trans;
    }
    float lining=wet*bell((d-.29)/.42)*(1.-k.upper)*k.span*finish.z;
    skin+=vec3(.079,.039,.028)*lining*sat(1.-.47*abs(t))*(.9+.3*roughSignal);
    surround=mix(surround,.80,medial);
    return (skin+spec)*sq(fade)*surround*finish.x;
}
