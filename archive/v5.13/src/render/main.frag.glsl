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
    float t=lidT(p.x,s);
    if(abs(p.y)>max(26.,shapeFor(s).y*16.) || (t>1.73 && (faceForm.w<=0.||p.x*s>27.)) || (t< -1.73 && (nose.y<=0.||abs(xy.x)>24.))){frag=vec4(0.,0.,0.,1.);return;}
    vec4 g=eye(s);
    vec2 lid=margin(t,s,g);
    vec2 edge=(lid-p.y)*vec2(1.,-1.);
    float d=min(edge.x,edge.y);
    float tip=1.-smoothstep(0.,1.62,(1.-abs(t))*widthOf(s));
    float soft=max(.034+.106*tip,pixel()*.85);
    float mask=smoothstep(-soft,soft,d)*smoothstep(0.,soft,lid.x-lid.y);
    // Retain a neighbourhood for derivatives at the antialiased edge.
    vec3 color=vec3(0.);
    if(d<max(.18,5.*pixel()) && socket(p,t,s)>0.)color=dermis(p,t,s,g,edge);
    if(mask>0.) color=mix(color,globe(p,t,s,g,max(edge,vec2(0.))),mask);
    float grain=(hash(gl_FragCoord.xy+floor(time*18.))-.5)/192.;
    frag=vec4(diagnostic>=2.?sqrt(max(vec3(0.),color)):encode(max(color,vec3(0.)))+grain*sat(color.r*120.),1.);
}
