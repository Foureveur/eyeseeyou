out vec4 frag;
vec3 encode(vec3 linear){
    linear*=grade.x*vec3(1.+.14*grade.y,1.,1.-.2*grade.y);
    // Épaule douce pour l'éclairage HDR et encodage écran.
    vec3 mapped=linear*(1.+linear*.21)/(1.+linear*.89);
    return mix(12.92*mapped,1.055*pow(max(mapped,vec3(0.)),vec3(1./2.4))-.055,
               step(vec3(.0031308),mapped));
}
void main() {
    vec2 xy=(gl_FragCoord.xy/size-.5)*view.xy+view.zw;
    float s=xy.x<0.?-1.:1.;
    vec2 p=xy-center(s);
    float t=p.x*s/widthOf(s);
    if(abs(p.y)>17. || abs(t)>1.68){frag=vec4(0.,0.,0.,1.);return;}
    vec4 g=eye(s);
    vec2 lid=margin(t,s,g);
    vec2 edge=(lid-p.y)*vec2(1.,-1.);
    float d=min(edge.x,edge.y);
    float soft=max(.024,pixel()*.78);
    float mask=smoothstep(-soft,soft,d)*smoothstep(0.,soft,lid.x-lid.y);
    vec3 color=dermis(p,t,s,g,edge);
    if(mask>0.) color=mix(color,globe(p,t,s,g,max(edge,vec2(0.))),mask);
    float grain=(hash(gl_FragCoord.xy+floor(time*18.))-.5)/192.;
    frag=vec4(encode(max(color,vec3(0.)))+grain*sat(color.r*120.),1.);
}
