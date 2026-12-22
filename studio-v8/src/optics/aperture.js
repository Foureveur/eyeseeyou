// EyeSeeYou V5.23 analytic apertures, adapted to one material per eye.
// Only analytic shapes are offered here. No drawing or mask upload.
// The order is the GPU dispatch table in the fragment shader. The last column bounds
// each silhouette in nominal pupil radii. Keep enough iris at the limbus.
const shapes = [
  ['human', 'Humaine', 1],
  ['cat', 'Chat', 1.45],
  ['snake', 'Serpent', 1.52],
  ['goat', 'Chèvre', 1.55],
  ['frog', 'Grenouille', 1.3],
  ['cuttlefish', 'Seiche', 1.59],
  ['gecko', 'Gecko', 1.41],
  ['square', 'Carré arrondi', 1.21],
  ['diamond', 'Losange', 1.26],
  ['triangle', 'Triangle', 1.33],
  ['cross', 'Croix', 1.29],
  ['hexagon', 'Hexagone', 1.1],
  ['ring', 'Anneau', 1.1],
  ['heart', 'Cœur', 1.26],
  ['star', 'Étoile', 1.35],
  ['flower', 'Fleur', 1.2],
  ['spiral', 'Spirale', 1.57],
  ['infinity', 'Infini', 1.48],
  ['crescent', 'Croissant', 1.3],
  ['double', 'Double', 1.25],
]

export const pupilChoices=Object.freeze(Object.fromEntries(shapes))
const ids=new Map(shapes.map(([name],i)=>[name,i]))
export const lensDefaults={
  bokeh:0,fStop:2.8,focusTarget:'eyes',focusDistance:580,focusOffset:0,
  focusBand:0,bokehLimit:14,apertureBlades:'round'
}
export const opticalDefaults=Object.freeze({
  ...lensDefaults,
  corneaModel:'study',corneaRelief:1,tearFold:1,chamber:4.7,volume:1,environment:1,
  pupilShape:'human', pupilOther:'linked', morph:1,
  pupilAngle:0, pupilX:1, pupilY:1, pupilRound:0, pupilSoft:0,
  pupilNoise:0, pupilOffsetX:0, pupilOffsetY:0,
  irisTint:0, melanin:.84, saturation:.6, relief:1,
  limbusWidth:.125, limbusSoftness:.76,
  veins:.77, sclera:1, scleraTone:0, glints:1, windowScale:1, tearSpec:1
})

const bound=(c,key,min=0,max=1)=>Number.isFinite(c[key])?
  Math.max(min,Math.min(max,c[key])):opticalDefaults[key]

export function applyOptics(u,c=opticalDefaults){
  const first=ids.get(c.pupilShape)??0
  const id=u.side.value<0?first:ids.get(c.pupilOther)??first
  const x=bound(c,'pupilX',.03,8),y=bound(c,'pupilY',.03,8)
  const dx=bound(c,'pupilOffsetX',-.5,.5),dy=bound(c,'pupilOffsetY',-.5,.5)
  const a=bound(c,'pupilAngle',-1080,1080)*Math.PI/180
  const noise=bound(c,'pupilNoise'),softness=bound(c,'pupilSoft')
  const round=!id&&x===1&&y===1&&!dx&&!dy&&!noise&&!softness
  // Leave stroma around a dilating silhouette. The user can override
  // this nominal fit by changing either axis or moving the centre.
  const fit=id?Math.min(1,.94/(u.pupil.value*shapes[id][2])):1
  u.aperture.value.set(id,round?0:bound(c,'morph'),bound(c,'pupilRound'))
  u.pupilAxes.value.set(x*fit,y*fit,Math.cos(a),Math.sin(a))
  u.pupilEdge.value.set(noise,softness)
  u.pupilOffset.value.set(dx,dy)
  u.irisTone.value.set(bound(c,'irisTint',-1,1),bound(c,'melanin',0,1.5),
    bound(c,'saturation',0,1.5),bound(c,'relief',0,2))
  u.irisBand.value.set(bound(c,'limbusWidth',.001,.8),bound(c,'limbusSoftness'))
  u.whiteEye.value.set(bound(c,'veins',0,6),bound(c,'sclera',0,8),bound(c,'scleraTone',-2,2))
  u.opticsLab.value.set(c.corneaModel==='classic'?0:1,bound(c,'chamber',2.4,7),
    bound(c,'volume',0,2),u.studioMap.value?bound(c,'environment',0,3):0)
  u.highlights.value.set(bound(c,'glints',0,25),bound(c,'windowScale',.01,4),bound(c,'tearSpec',0,10))
}

export const apertureGLSL=/* glsl */ `
uniform vec3 aperture;            // shape ID, weight, rounding
uniform vec4 pupilAxes;           // scales, cos and sin
uniform vec2 pupilEdge, pupilOffset;

float apertureBox(vec2 p, vec2 extent, float r) {
    vec2 d=abs(p)-extent+r;
    return length(max(d,vec2(0.)))+min(max(d.x,d.y),0.)-r;
}

float apertureLens(vec2 p, float w, float h) {
    float radius=(h*h+w*w)/max(.001,2.*w);
    return length(vec2(abs(p.x)+radius-w,p.y))-radius;
}

float apertureSegment(vec2 p, vec2 a, vec2 b) {
    vec2 v=b-a;
    return length(p-a-v*saturate1(dot(p-a,v)/dot(v,v)));
}

float apertureCorner(float a, float b, float smoothing) {
    float k=max(.00001,smoothing);
    return max(a,b)+.25*k*sq(saturate1(1.-abs(a-b)/k));
}

float apertureProfile(int id, vec2 p, float dilation, float rounding) {
    vec2 q=abs(p);
    float r=length(p);
    if(id==0) return r-1.;
    if(id==1) return apertureLens(p,.20+.48*dilation,1.43-.21*dilation); // chat
    if(id==2) { // serpent
        vec2 axes=vec2(.115+.22*dilation,1.51-.18*dilation);
        return (length(p/axes)-1.)*axes.x;
    }
    if(id==3) { // chèvre
        vec2 v=vec2(p.x,p.y-.068*p.x*p.x+.049);
        return apertureBox(v,vec2(1.46,.31+.19*dilation),.17+.13*rounding);
    }
    if(id==4) return apertureLens(p.yx,.47+.26*dilation,1.29); // grenouille
    if(id==5) { // seiche, deux lobes réunis sur l'axe du W
        float u=min(q.x,1.31);
        float curve=.356*cos(4.8*u)+.082*sq(u)-.088;
        float slope=-1.7088*sin(4.8*u)+.164*u;
        float width=.109+.089*dilation+.04*smoothstep(.7,1.31,u);
        return length(vec2(q.x-u,(p.y-curve)*inversesqrt(1.+sq(slope))))-width;
    }
    if(id==6) { // gecko, quatre ouvertures reliées par une fente
        vec2 bead=vec2(q.x,abs(q.y-.68)-.34);
        float node=(length(bead/vec2(.20+.155*dilation,.301))-1.)*.27;
        float slit=max(q.x-.183*dilation+.026,q.y-1.08);
        return min(node,slit);
    }
    if(id==7) return apertureBox(q,vec2(.88),.119+.58*rounding);
    if(id==8) return apertureBox(vec2(p.x+p.y,p.x-p.y)*.7071068,vec2(.88),.012+.52*rounding);
    if(id==9) return apertureCorner(.8660254*length(vec2(p.x,.27*rounding))+.5*p.y,-p.y,.84*rounding)-.655;
    if(id==10) return apertureBox(vec2(max(q.x,q.y),min(q.x,q.y)),vec2(1.22,.344),.046+.27*rounding);
    if(id==11) return apertureCorner(q.y,.8660254*q.x+.5*length(vec2(p.y,.19*rounding)),.46*rounding)-.94;
    if(id==12) return abs(r-.833)-.248;
    if(id==13) { // cœur, deux arcs prolongés par leurs tangentes
        vec2 v=vec2(q.x-.514,p.y-.462);
        return mix(dot(v,vec2(.8,-.6)),length(v),smoothstep(-.4,-.28,v.y))-.5584;
    }
    if(id==14) { // étoile, replier le rayon dans un dixième de tour
        float a=abs(mod(atan(p.x,p.y+1e-8)+.62831853,1.25663706)-.62831853);
        vec2 v=r*vec2(sin(a),cos(a));
        vec2 top=vec2(0.,1.344), valley=vec2(.35,.482);
        float side=dot(v-top,vec2(.862,.35));
        return apertureSegment(v,top,valley)*(side<0.?-1.:1.);
    }
    if(id==15) { // fleur
        float a=atan(p.x,p.y+1e-8);
        return r-.956-.226*cos(7.*a);
    }
    if(id==16) { // spirale d'Archimède, deux tours et deux extrémités rondes
        float phase=atan(p.y,p.x+1e-8)*.15915494+.5;
        float first=r-.707*phase;
        float ribbon=min(abs(first),abs(first-.707));
        return min(ribbon,min(r,length(p+vec2(1.414,0.))))-.145;
    }
    if(id==17) { // infini, deux boucles tangentes aux diagonales centrales
        vec2 v=q-vec2(.78,0.);
        vec2 n=vec2(-.68,.733212);
        float arc=dot(v,vec2(n.y,-n.x))<0.?dot(v,n):length(v);
        return abs(arc-.5304)-.154;
    }
    if(id==18) return max(length(p-vec2(.18,0.))-1.1,.974-length(p-vec2(.73,.15)));
    if(id==19) return (length((q-vec2(.638,0.))/vec2(.406,.867))-1.)*.406;
    return r-1.;
}

// Signed distance to the hole and displacement of the fibre origin.
// Apply this only to the refracted iris plane, never the specular lobe.
vec3 apertureField(vec2 plane,float radial) {
    float m=aperture.y;
    if(m<=0.)return vec3(radial-pupil,0.,0.);
    int id=int(aperture.x);
    vec2 centre=m*pupilOffset;
    vec2 scale=pupil*mix(vec2(1.),pupilAxes.xy,m);
    mat2 inverseAngle=mat2(pupilAxes.z,-pupilAxes.w,pupilAxes.w,pupilAxes.z);
    vec2 p=(inverseAngle*(plane-centre))/scale;
    float d=apertureProfile(id,p,saturate1((pupil-.16)/.52),aperture.z);
    float roundGain=(id==12||id>=16||id==5||id==6)?.095:.34;
    d=mix(length(p)-1.,d,m*(1.-aperture.z*roundGain))*sqrt(scale.x*scale.y);
    if(pupilEdge.x>0.) {
        vec2 seed=plane*16.1+vec2(6.83,2.1)*side;
        d+=pupilEdge.x*m*(.039*(grain(seed)-.5)+.014*(grain(seed*3.1)-.5));
    }
    vec2 origin=centre*(1.-smoothstep(min(.80,length(centre)),1.,radial));
    return vec3(d,origin);
}
`
