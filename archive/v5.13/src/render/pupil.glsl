// Optical aperture, evaluated once per refracted ray in the plane of the iris.
// Distances below are signed, negative inside. Some profiles approximate a
// distance near the contour only. Nothing here rotates the corneal reflection.
uniform vec4 pupilMorph;    // left ID, right ID, amount, rounding
uniform vec4 pupilAxes;     // scale XY, cos and sin of the aperture rotation
uniform vec4 pupilEdge;     // irregularity, softness, left fit, right fit
uniform vec2 pupilOffset;   // centre in iris radii
uniform sampler2D customMap; // R = .5 + signed distance / 3, 256 x 256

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
    return length(p-a-v*sat(dot(p-a,v)/dot(v,v)));
}

float apertureCorner(float a, float b, float smoothing) {
    float k=max(.00001,smoothing);
    return max(a,b)+.25*k*sq(sat(1.-abs(a-b)/k));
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
    // User drawing. Stop at the boundary, even when the ink touches a corner.
    vec2 guard=vec2(.5/256.);
    vec2 uv=clamp(.5+vec2(1.,-1.)*p/3.,guard,1.-guard);
    float custom=textureLod(customMap,uv,0.).r;
    if(detail>.5 && abs(custom-.5)<.029) {
        // Atténuer les marches de la grille binaire sur le champ de distance
        // avant de calculer la couverture. Le masque final reste net.
        vec2 tap=vec2(.67,-.67)/256.;
        float filtered=textureLod(customMap,uv+tap,0.).r+textureLod(customMap,uv-tap,0.).r
                      +textureLod(customMap,uv+tap.xx,0.).r+textureLod(customMap,uv-tap.xx,0.).r;
        custom=mix(custom,.25*filtered,.86);
    }
    custom=(custom-.5)*3.;
    float outside=length(max(q-1.5,vec2(0.)));
    return outside>0. ? max(custom,0.)+outside : custom;
}

// x = distance to the hole, yz = smoothly displaced origin for the fibres.
vec3 apertureField(vec2 plane, float radial, float pupil, float s) {
    float m=pupilMorph.z;
    if(m<=0.) return vec3(radial-pupil,0.,0.);
    int id=int(s<0.?pupilMorph.x:pupilMorph.y);
    float fit=s<0.?pupilEdge.z:pupilEdge.w;
    vec2 centre=m*pupilOffset;
    vec2 scale=pupil*mix(vec2(1.),pupilAxes.xy*fit,m);
    mat2 inverseAngle=mat2(pupilAxes.z,-pupilAxes.w,pupilAxes.w,pupilAxes.z);
    vec2 p=(inverseAngle*(plane-centre))/scale;
    float circle=length(p)-1.;
    float d=apertureProfile(id,p,sat((pupil-.16)/.52),pupilMorph.w);
    // Keep islands and holes intact when rounding intricate shapes.
    float roundGain=(id==12 || id>=16 || id==5 || id==6)?.095:.34;
    d=mix(circle,d,m*(1.-pupilMorph.w*roundGain))*sqrt(scale.x*scale.y);
    if(pupilEdge.x>0.) {
        vec2 seed=plane*16.1+vec2(6.83,2.1)*s;
        d+=pupilEdge.x*m*(.039*(noise(seed)-.5)+.014*(noise(seed*3.1)-.5));
    }
    vec2 origin=centre*(1.-smoothstep(min(.80,length(centre)),1.,radial));
    return vec3(d,origin);
}

float apertureMask(float d) {
    // Screen-space coverage with the original 0.015-wide penumbra as a floor.
    float aa=max(.0075,.55*min(.14,fwidth(d)));
    float edge=aa+.087*pupilEdge.y*pupilMorph.z;
    return smoothstep(.0035-edge,.0035+edge,d);
}
