uniform bool shadow;
in vec2 xy;
flat in float orb;
in vec3 ink;
in vec3 tint;
out vec4 frag;
void main(){
    float opacity=ink.z*smoothstep(0.,1.,(1.-abs(ink.x))*ink.y);
    if(shadow){
#ifdef SCULPTED_LIDS
        vec2 line=margin(lidT(xy.x,orb),orb,eye(orb));
#else
        vec2 line=margin(xy.x*orb/widthOf(orb),orb,eye(orb));
#endif
        float receiver=smoothstep(.0,.44,min(line.x-xy.y,xy.y-line.y));
#ifdef SCULPTED_LIDS
        // À la fermeture l'ombre des cils se pose sur la peau inférieure.
        float below=line.y-xy.y;
        float contact=smoothstep(.52,.98,eye(orb).w)*smoothstep(.02,.85,below)*(1.-smoothstep(2.,5.,below));
        receiver+=.73*min(1.,closedDome)*contact*step(.0001,finish.x);
#endif
        opacity*=receiver;
    }
    frag=vec4(tint,opacity);
}
