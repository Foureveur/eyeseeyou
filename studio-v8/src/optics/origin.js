// Port of c87237e, render/{shape,globe}.glsl. Mesh and refraction share
// the same optical dimensions. All lengths are in orbital millimetres.
import {optics} from './cornea.js'
export const originGLSL = /* glsl */ `
vec3 originGlobe(vec3 p, mat3 M, vec3 ray, vec4 lid, float t, bool exposed, float pixelSize) {
    vec3 point = p*meshRadius;
    float irisMM = meshRadius*irisRadius;
    // Keep the 5.15 cap for the default iris. Oversized custom irises need
    // a larger optical surface so their pigment isn't clipped by the cap.
    float scale = max(1.,irisMM/${optics.iris});
    float globeR = ${optics.globe.toFixed(1)}*scale, capR = ${optics.cap}*scale, apex = ${optics.apex}*scale;
    vec3 axis = M[2];
    vec3 Q = point - vec3(0.,${optics.offset}*side,meshRadius-globeR);
    float b = dot(Q,ray);
    float disc = b*b + sq(globeR) - dot(Q,Q);
    float shell = b + sqrt(max(.0,disc));
    vec3 P = Q - ray*shell;
    // Smooth conjunctival continuation from 5.15, including the bounded
    // derivative beyond the equator. Blend to the mesh on grazing views.
    float q = dot(point.xy,point.xy), limit = sq(globeR)*.70139;
    float shoulder = sqrt(sq(globeR)-min(q,limit));
    float drop = shoulder-.395*globeR;
    float roll = exp(-max(q-limit,0.)/(2.*shoulder*drop));
    float continuation = shoulder-drop*(1.-roll);
    float core = smoothstep(0.,sq(globeR)-limit,disc);
    float flank = smoothstep(.18,.50,p.z);
    vec3 ext = normalize(vec3(point.xy,continuation));
    vec3 extN = normalize(vec3(point.xy*roll,shoulder));
    vec3 radialN = normalize(mix(p,P/globeR,core));
    vec3 n = normalize(mix(ext,radialN,core+(1.-core)*(1.-flank)));
    vec3 surfaceN = normalize(mix(extN,radialN,core+(1.-core)*(1.-flank)));
    vec3 C = axis*(apex-capR);
    vec3 delta = Q-C;
    float along = dot(delta,ray);
    float radial = sq(capR)-dot(delta,delta)+along*along;
    float cap = along+sqrt(max(.001,radial));
    float ahead = cap-shell;
    vec3 hit = Q-ray*cap;
    vec3 Nc = normalize(hit-C);
    float facing = dot(n,axis);
    // At grazing incidence a ray can meet the cornea alone. Test the
    // analytic junction of both spheres rather than the projected disc of
    // the sclera, which can bisect the pupil as the globe rotates away.
#ifdef CORNEAL_DOME
    float joint = (sq(globeR)-sq(capR)+sq(apex-capR))/(2.*(apex-capR));
    float corneal = smoothstep(joint-.68*scale,joint+.04*scale,dot(hit,axis));
    float coverage = mix(core,max(core,corneal),domeGain);
#else
    float coverage = core;
#endif
    float zone = smoothstep(-.19,.18,ahead)*smoothstep(.48,.78,facing)
                 *smoothstep(0.,.14*capR,radial)*coverage;
    vec3 N = normalize(mix(surfaceN,Nc,zone));
    vec3 V = transpose(M)*refract(ray,Nc,1./1.376);
    vec3 origin = transpose(M)*hit;
    vec2 slope = V.xy/min(-.18,V.z);
    vec2 plane = (origin.xy+(apex-opticsLab.y-origin.z)*slope)/irisMM;
    float rim = length(plane);
    vec3 iris = irisColor(plane,slope,transpose(M)*sun,clamp(fwidth(rim),.0001,.14));
    rim = max(rim,1.20-.38*smoothstep(-1.39,-.08,ahead));
#ifdef CORNEAL_DOME
    float onCap = domeGain*corneal;
    // The projected separation of the two sphere centres varies smoothly
    // with incidence. Using the per-pixel sclera intersection here pinched
    // the corneal contour exactly where that intersection went away.
    float reach = length(cross(C,ray)) + capR - globeR;
    float silhouette = smoothstep(-.86*scale,1.04*scale,reach);
    float limbalSpread = mix(2.8,mix(.12*sq(capR),.08,silhouette),onCap);
    rim = max(rim,1.18-.38*smoothstep(0.,limbalSpread,radial));
    rim = max(rim,2.-2.*max(smoothstep(.65,.71,facing)*core,onCap));
#else
    rim = max(rim,1.18-.38*smoothstep(0.,2.8,radial));
    rim = max(rim,2.-2.*smoothstep(.65,.71,facing)*core);
#endif
    vec3 local = transpose(M)*n;
    vec2 coords = vec2(atan(local.x,max(-.87,local.z)),asin(clamp(local.y,-1.,1.)));
    vec2 vesselUV = vec2(.5)+coords*vec2(.19*side,.28)+side*vec2(.014,.064);
    float veins = mix(texture2D(veinsMap,vesselUV).r,textureLod(veinsMap,vesselUV,1.6).r,.30);
    float exterior = smoothstep(.85,1.29,rim);
    float blush = exposed?.36*(1.-n.z):smoothstep(.34,1.,abs(t));
    float vascular = saturate1(whiteEye.x*veins*exterior*(.52+1.13*blush));
    vec3 sclera = mix(vec3(.58,.592,.603),vec3(.58,.36,.33),blush);
    sclera *= mix(vec3(1.),vec3(.85,.25,.19),vascular);
    sclera *= whiteEye.y*vec3(1.+.25*whiteEye.z,1.-.1*whiteEye.z,1.-.23*whiteEye.z);
    sclera *= vec3(.28,.25,.24)+vec3(.7,.74,.78)*saturate1(dot(surfaceN,sun)*.65+.35);
    float limbalEnd=1.24;
#ifdef CORNEAL_DOME
    limbalEnd-=.06*silhouette*domeGain;
#endif
    sclera *= mix(vec3(.5,.63,.74),vec3(1.),smoothstep(.95,limbalEnd,rim));
#ifdef CONJUNCTIVAL_RETURN
    float foldWeight=0.;
    vec3 foldN=surfaceN;
    if(foldCoord.x>0.&&!exposed){
        // The orbital side of the crescent thins to the same vascular
        // sclera as the globe. Use the actual normals of the moving fold.
        foldN=normalize(foldNormal);
        float u=foldCoord.y;
        foldWeight=foldCoord.x*(1.-smoothstep(-.37,1.61,u));
        float soft=saturate1(.72*dot(foldN,sun)+.28);
        vec3 mucosa=mix(vec3(.58,.24,.21),vec3(.58,.43,.4),smoothstep(-.35,1.44,u));
        mucosa*=.17+.83*soft;
        mucosa*=mix(vec3(1.),vec3(.92,.44,.37),vascular*.64);
        mucosa*=1.-.16*bell((u+.42)/.26)*foldCoord.z;
        sclera=mix(sclera,mucosa,foldWeight);
    }
#else
    const float foldWeight=0.;
#endif
    vec3 color = mix(iris,sclera,smoothstep(.937,1.074,rim+.019*(grain(point.xy*6.)-.5)));
    vec3 R = reflect(ray,N);
    // The studio term already includes Fresnel reflection. Account for
    // the corresponding loss in transmitted light near the silhouette.
#ifdef CORNEAL_DOME
    float grazing = 1.-saturate1(-dot(ray,Nc));
    // At the limbus the corneal surface can also cover the sclera. Start
    // attenuating transmission at first contact, before the highlight peaks.
    float incidence=1.-sq(1.-saturate1(radial/(.14*capR)));
    float pigment=smoothstep(.0,.2,radial)*(1.-smoothstep(.937,1.074,rim));
    float overlap=smoothstep(-2.2*scale,-.86*scale,reach);
    color *= 1.-onCap*mix(pigment,incidence,overlap)*pow(grazing,5.);
#endif
    if(exposed) {
        vec3 reflection = studio(R,N,.021+.037*(1.-zone));
        return (color+reflection*mix(.068,1.,zone)*highlights.x)*(.25+.75*smoothstep(.0,.79,n.z));
    }
    vec2 edge = max(vec2(0.),(lid.xy-p.y)*vec2(1.,-1.)*meshRadius);
    // The true contact is under the lip of the marginal roll. Offset
    // the local meridian measured at the outside row to the visible edge.
    edge.y=max(0.,edge.y-.159*(1.-smoothstep(.59,.96,abs(t))));
#ifdef CONJUNCTIVAL_RETURN
    edge=mix(edge,max(liningGap.xy,vec2(0.)),foldWeight);
#endif
    float nearEdge = min(edge.x,edge.y);
    vec2 north = normalize(vec2(-lid.z,1.));
    float gap = edge.x*max(.36,north.y);
    float contact = (1.-.82*exp(-min(gap,edge.y)*2.4))*(1.-.44*sq(t));
    float lifted = smoothstep(-.44,1.,dot(north,sun.xy));
    float stand = clamp(.69+.58*.85-.24*zone*max(0.,ahead),.38,2.4);
    float shift = stand*(.27+1.5*lifted)/max(.76,sun.z);
    float sky = 1.-smoothstep(-1.78,1.78,(gap-shift)/(.63+.64*stand));
    float direct = .055+.945*exp(-sky*(.74+1.56*lifted));
    float transmission=max(.01,contact*direct);
    color *= mix(transmission,.143+.857*transmission,foldWeight);
    color += vec3(.014,.004,.002)*(1.-direct)*contact*exterior;
    float rough = .021+.012*(1.-filmMoisture)+.027*(1.-zone);
    float visible = smoothstep(.0,1.9,edge.x)*smoothstep(.05,.46,nearEdge);
    color += studio(R,N,rough)*visible*mix(.087,1.,zone)*highlights.x;
    // The medial fold is separate geometry. Keep only the lid-bound film.
    float dist = (1.-abs(t))*.5*(span.y-span.x)*meshRadius;
    float corner = 1.-smoothstep(.0,2.38,dist);
    float trail = grain(vec2(point.x*3.,side*11.));
    float speck = grain(vec2(point.x*14.+side,2.7*edge.y));
    float shine = .35+.55*bell((t+.61*sun.x*side)/.45)+.23*bell((t-.83)/.18);
    float amount = (.62+.49*filmMoisture)*(1.+.23*foldWeight);
    float mm = pixelSize*meshRadius;
    float meniscus = bell((edge.y-amount*(.108+.045*trail))/(.026*amount+mm*.42));
    float band = (.008+pow(trail,3.)*(.44+1.19*speck))*meniscus*shine+.014*bell(edge.x/.12);
    float pool = .147*corner*bell((edge.y-.16*amount)/(.046*amount+.62*mm))*sq(.22+.89*speck);
    color += vec3(.073,.037,.032)*bell((edge.y-.2)/.23)*smoothstep(.0,.42,edge.x);
    color *= 1.-.39*exp(-nearEdge*1.32)*smoothstep(.76,.97,t);
    vec3 conjunctiva = mix(vec3(.084,.023,.02),vec3(.19,.061,.042),smoothstep(.0,.68,t));
    color = mix(color,conjunctiva*(.78+.46*speck),.83*exp(-6.9*nearEdge)*corner);
    float wetFold=0.;
#ifdef CONJUNCTIVAL_RETURN
    if(foldWeight>0.){
        float facingLight=saturate1(dot(foldN,normalize(sun-ray)));
        float bead=bell(foldCoord.y/.24)*foldCoord.z;
        wetFold=foldWeight*smoothstep(.03,.38,nearEdge)*
          ((.10+.42*bead)*pow(facingLight,110.)+.046*pow(facingLight,18.));
        band+=.12*foldWeight*speck*meniscus*shine;
    }
#endif
    color += vec3(1.,.93,.84)*highlights.z*filmMoisture*((band+pool)*smoothstep(.11,.72,edge.x)+wetFold);
    return color;
}
`
