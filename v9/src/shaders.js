// Tous les shaders de la V9. Unités : mètres, espace linéaire.
const head=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;
`
const fetchVertex=`
uniform sampler2D positions,normals;uniform mat4 view,proj,headM;
vec4 vertexAt(uint i){return texelFetch(positions,ivec2(int(i%512u),int(i/512u)),0);}
vec3 normalAt(uint i){
  float e=texelFetch(normals,ivec2(int(i%512u),int(i/512u)),0).r;vec2 f=vec2(floor(e/4096.),mod(e,4096.))/4095.*2.-1.;
  vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));float t=max(-n.z,0.);n.xy+=vec2(n.x>=0.?-t:t,n.y>=0.?-t:t);return normalize(n);
}
`
// Éclairage commun : la boîte à lumière existe à la fois comme source, comme ombre et
// comme reflet. Yeux et peau voient exactement le même studio.
const light=`
uniform vec3 eye,keyDir,keyColor,fillColor,rimDir,rimColor,ambient;uniform float keySize;
uniform mat4 shadowM;uniform sampler2DShadow shadowMap;uniform sampler2D shadowDepth;uniform float shadowTexel;
layout(location=0) out vec4 oDiffuse;layout(location=1) out vec4 oSpecular;layout(location=2) out vec4 oAlbedo;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
const vec2 disk[12]=vec2[](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.092,-.040));
float shadow(vec3 p,vec3 n){
  vec4 s=shadowM*vec4(p+n*.0007,1.);vec3 q=s.xyz*.5+.5;
  float a=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  float z=0.,c=0.;
  for(int i=0;i<6;i++){float d=texture(shadowDepth,q.xy+R*disk[i*2]*.022*keySize).r;if(d<q.z-.002){z+=d;c++;}}
  if(c<.5)return 1.;
  float w=clamp((q.z-z/c)*.42*keySize,shadowTexel*1.6,.035),r=0.;
  for(int i=0;i<12;i++)r+=texture(shadowMap,vec3(q.xy+R*disk[i]*w,q.z-.0012-w*.05));
  return r/12.;
}
// Panneau rectangulaire vu dans une direction, bord adouci par la rugosité.
float panel(vec3 r,vec3 d,vec2 size,float soft){
  vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float z=dot(r,d);if(z<=0.02)return 0.;
  vec2 p=abs(vec2(dot(r,x),dot(r,y))/z)-size;vec2 e=smoothstep(vec2(soft),vec2(-soft),p);
  return e.x*e.y*(.82+.35*clamp(dot(r,y)/z/size.y,-1.,1.)*.5+.1)*size.x*size.y/((size.x+soft*.6)*(size.y+soft*.6));
}
// key : 0 si la source est déjà comptée par le lobe GGX, 1 pour un miroir (luminance = éclairement / angle solide).
vec3 studio(vec3 r,float rough,float key){
  float s=.012+rough*rough*1.6;
  vec3 c=ambient*mix(.25,1.15,smoothstep(-.8,.9,r.y));
  c+=key*keyColor*3.14159/(.48*(.55+.45*keySize)*(.55+.45*keySize))*panel(r,keyDir,vec2(.30,.40)*(.55+.45*keySize),s);
  c+=fillColor*2.2*panel(r,normalize(vec3(.86,.12,.5)),vec2(.22,.62),s);
  c+=rimColor*.9*panel(r,rimDir,vec2(.25,.7),s);
  return c;
}
`

export const skinVS=head+fetchVertex+`
layout(location=0) in uint id;layout(location=1) in vec2 uv;
layout(location=2) in vec4 m0;layout(location=3) in vec4 m1;layout(location=4) in vec4 m2;layout(location=5) in vec4 m3;
out vec3 P,N;out vec2 st;out vec4 a0,a1,a2,a3;out float strain,depth;
void main(){
  vec4 v=vertexAt(id);vec3 n=normalAt(id);strain=v.w;
  P=mix(v.xyz,(headM*vec4(v.xyz,1.)).xyz,m3.x);N=mix(n,mat3(headM)*n,m3.x);
  st=uv;a0=m0;a1=m1;a2=m2;a3=m3;vec4 q=view*vec4(P,1.);depth=-q.z;gl_Position=proj*q;
}`
export const depthFS=head+`void main(){}`
export const skinFS=head+light+`
in vec3 P,N;in vec2 st;in vec4 a0,a1,a2,a3;in float strain,depth;
uniform sampler2D relief,pores,mottle;
uniform vec3 tone;uniform float redness,sebum,poreGain,wrinkle,freckles,beardShade,scalpShade,viewMode,flush;
vec2 dhx,dhy;
vec3 bump(vec3 n,vec3 g){return normalize(n-g+n*dot(n,g));}
float D(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(3.14159*d*d);}
float V_(float nl,float nv,float a){return .5/(nl*sqrt(nv*nv*(1.-a*a)+a*a)+nv*sqrt(nl*nl*(1.-a*a)+a*a)+1e-5);}
void main(){
  vec3 n0=normalize(N),V=normalize(eye-P);
  float ao=a0.x,thin=1.-a0.y,red=a0.z,lips=smoothstep(.38,.72,a0.w),wet=a1.x,oil=a1.y,pore=a1.z,hair=a1.w,beard=a2.x,orb=a2.y,ear=a2.z,nostril=a2.w,part=a3.y*255./80.;
  // Gradient de surface à partir des dérivées d'UV : aucune tangente à stocker.
  vec3 px=dFdx(P),py=dFdy(P);vec2 ux=dFdx(st),uy=dFdy(st);
  vec3 r1=cross(py,n0),r2=cross(n0,px);float det=dot(px,r1);float s=sign(det);det=max(abs(det),1e-14);
  float uvd=ux.x*uy.y-uy.x*ux.y;
  vec3 g=vec3(0);float cav=0.,mot=.5,pig=.5,crease=0.;
  if(part<.5&&wet<.9){
    float e=1./2048.;
    float squeeze=clamp(-strain*4.2,0.,1.);
    vec2 k=vec2(clamp(squeeze*1.25+.10,0.,1.),.62)*wrinkle;
    vec3 c=texture(relief,st).rgb,cx=texture(relief,st+vec2(e,0)).rgb,cy=texture(relief,st+vec2(0,e)).rgb;
    float h=-dot(c.rg,k),hx=-dot(cx.rg,k),hy=-dot(cy.rg,k);pig=c.b;crease=-h;
    vec2 dh=vec2(hx-h,hy-h)/e*.00050;
    // Grain : deux échelles tournées pour casser la répétition.
    vec2 t1=st*19.6,t2=mat2(.8,.6,-.6,.8)*st*31.;float e2=1./1024.;
    vec3 d1=texture(pores,t1).rgb,d2=texture(pores,t2).rgb;
    vec2 gd1=vec2(texture(pores,t1+vec2(e2,0)).r-d1.r,texture(pores,t1+vec2(0,e2)).r-d1.r)/e2*19.6;
    vec2 gp1=vec2(texture(pores,t1+vec2(e2,0)).g-d1.g,texture(pores,t1+vec2(0,e2)).g-d1.g)/e2*19.6;
    vec2 gd2=vec2(texture(pores,t2+vec2(e2,0)).r-d2.r,texture(pores,t2+vec2(0,e2)).r-d2.r)/e2*31.;
    gd2=gd2*mat2(.8,.6,-.6,.8);
    // La peau étirée se lisse, la peau comprimée se fronce.
    float relax=clamp(1.-strain*1.6,.45,1.7);
    dh+=((gd1*.000075+gd2*.000036)*mix(1.,1.35,orb)-gp1*.00017*pore)*poreGain*relax*(1.-lips*.45);
    float fade=1.-hair*.7;dh*=fade;
    vec2 dxy=vec2(dot(dh,ux),dot(dh,uy));
    g=s*(dxy.x*r1+dxy.y*r2)/det;float gl=length(g);g*=min(1.,1.1/max(gl,1e-5));
    cav=clamp(d1.g*pore*.9+(1.-d1.r)*.28+crease*.8,0.,1.);
    mot=mix(d1.b,d2.b,.5);
  }
  vec3 n=bump(n0,g*1.25),nd=bump(n0,g*.8);
  if(dot(n0,V)<0.)n0=-n0;

  // Pigments : mélanine (tone), hémoglobine (rougeurs, lèvres, afflux), taches.
  vec3 alb=tone;
  vec3 photo=texture(mottle,st*3.1).rgb/vec3(.655,.315,.160),close=texture(mottle,st.yx*8.7).rgb/vec3(.655,.315,.160);
  alb*=mix(vec3(1),mix(vec3(dot(photo,vec3(.333))),photo,.45)*pow(mix(vec3(dot(close,vec3(.333))),close,.4),vec3(.8)),.8*(1.-lips*.6));
  float blood=redness*(red*.85+(mot-.5)*.5)+flush*(red+.25*ear)+clamp(-strain,0.,.4)*.25-clamp(strain,0.,.4)*.35;
  alb*=pow(vec3(1.02,.60,.56),vec3(clamp(blood,-.25,1.4)));
  alb*=mix(vec3(1),vec3(.90,.80,.84),orb*.62);
  alb*=mix(1.,.5+pig,.55)*mix(vec3(1),vec3(.86,.68,.52),clamp((.47-pig)*3.2,0.,1.)*freckles);
  vec3 lipc=mix(tone*vec3(.66,.40,.375),vec3(.33,.135,.115),.40);
  alb=mix(alb,lipc*(.66+.62*mot)*(1.-.25*crease),lips*.80);
  alb*=mix(vec3(1),vec3(.55,.55,.56),beard*beardShade);alb*=mix(vec3(1),vec3(.40,.37,.36),smoothstep(.0,.9,hair+(mot-.5)*.5)*scalpShade*.95);
  alb*=1.-cav*.34;
  float rough=mix(.47,.36,oil*sebum)+(mot-.5)*.09;
  float f0=.028,mask=1.;
  if(part>.5){ // dents, gencives, langue
    if(part<1.5){alb=vec3(.62,.55,.43);rough=.2;f0=.045;mask=.35;}else{alb=part<2.5?vec3(.45,.13,.12):vec3(.46,.17,.15);rough=.28;}
  }else if(wet>.02){
    float w=smoothstep(.15,.95,wet);alb=mix(alb,mix(vec3(.60,.27,.23),tone*vec3(.9,.55,.5),.35),w*.85);rough=mix(rough,.17,w);f0=mix(f0,.035,w);n=normalize(mix(n,n0,w*.7));
  }
  rough=mix(rough,.36,lips);
  alb*=1.-nostril*.72;
  // La cavité buccale reste sombre malgré l'occlusion calculée bouche fermée.
  vec3 L=keyDir;float sh=shadow(P,n0);
  float nl=dot(nd,L);
  float wrap=clamp((nl+.12)/1.12,0.,1.);float base=clamp((dot(n0,L)+.16)/1.16,0.,1.);
  vec3 dif=keyColor*sh*mix(vec3(wrap),vec3(base,wrap,wrap),vec3(.5,0.,0.));
  vec3 F=normalize(vec3(.86,.12,.5));
  float fl=clamp(dot(nd,F)*.5+.5,0.,1.);dif+=fillColor*fl*fl*ao;
  dif+=rimColor*clamp((dot(nd,rimDir)+.1)/1.1,0.,1.)*mix(ao,1.,.3);
  vec3 bounce=vec3(1.,.72,.62);
  // Occlusion colorée : la lumière qui rebondit dans un creux de peau en ressort rouge.
  vec3 aoc=ao/(1.-(1.-ao)*vec3(.50,.33,.27)+1e-4*bounce);aoc=pow(aoc,vec3(1.12));
  dif+=ambient*mix(.35,1.2,n.y*.5+.5)*2.4*aoc;
  // Transmission des tissus fins : oreilles, ailes du nez, paupières.
  float back=clamp(dot(-n0,L)*.75+.25,0.,1.)*sh+.0;
  dif+=(keyColor*back*.55+rimColor*clamp(dot(-n0,rimDir)*.7+.3,0.,1.)*.5)*exp(-vec3(1.6,4.2,6.5)*(1.-thin)*1.9)*thin*vec3(1.,.42,.3)*clamp(ear+.18,0.,1.)*(1.-wet);

  // Double lobe spéculaire : film gras large, sébum serré.
  float nv=max(dot(n,V),.02),so=clamp(pow(nv+ao,2.)-1.+ao,0.,1.)*(1.-cav*.55);
  vec3 H=normalize(L+V);float vh=max(dot(V,H),0.),Fk=f0+(1.-f0)*pow(1.-vh,5.);float nls=max(dot(n,L),0.),nh=max(dot(n,H),0.);
  float w=keySize*.17,aA=min(1.,rough*rough*1.45+w),aB=min(1.,rough*rough*.5+w*.55);
  sh*=1.-.9*nostril;float spec=(D(nh,aA)*V_(nls,nv,aA)*.68+D(nh,aB)*V_(nls,nv,aB)*.32)*nls*sh;
  float glint=mix(.62,1.5,smoothstep(.25,.95,1.-cav+(mot-.5)*.6));
  vec3 sp=glint*keyColor*3.14159*spec*Fk*mix(1.15,2.1,oil*sebum);
  vec3 HR=normalize(rimDir+V);float nr=max(dot(n,rimDir),0.);
  sp+=rimColor*(1.-lips*.8)*3.14159*D(max(dot(n,HR),0.),aA)*V_(nr,nv,aA)*nr*(f0+(1.-f0)*pow(1.-max(dot(V,HR),0.),5.))*ao;
  float Fe=f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.);
  sp+=studio(reflect(-V,n),rough,0.)*Fe*so*mix(.8,1.25,oil);
  if(wet>.02&&part<.5)sp+=studio(reflect(-V,n),.12,.4)*.035*smoothstep(.3,.95,wet)*ao;
  dif*=1.-.85*nostril;
  if(part>.5){dif*=ao*ao;sp*=ao;}
  float flag=smoothstep(.115,.205,P.y);dif*=flag;sp*=flag;

  if(viewMode>.5){
    if(viewMode<1.5){alb=vec3(.46);sp*=.6;mask=.15;}
    else if(viewMode<2.5){float t=clamp(strain*3.2,-1.,1.);alb=t<0.?mix(vec3(.42),vec3(.85,.16,.05),-t):mix(vec3(.42),vec3(.04,.30,.80),t);sp*=.4;mask=0.;}
    else if(viewMode<3.5){alb=mix(vec3(.02,.05,.12),vec3(1.,.36,.12),pow(thin,1.5));dif=vec3(.5+.5*ao);sp*=0.;mask=0.;}
  }
  oDiffuse=vec4(clamp(dif,0.,12.),1.);oSpecular=vec4(min(sp,vec3(4.)),1.);oAlbedo=vec4(sqrt(clamp(alb,0.,1.)),1.-mask);
}`

const eyeShape=`
uniform float R;const float rc=.00958,oc=.0063;
float surface(float c){float s=oc*oc*(1.-c*c),q=rc*rc-s;float t=c>0.&&q>0.?oc*c+sqrt(q):0.;float k=.0007,h=max(0.,k-abs(R-t))/k;return max(R,t)+h*h*k*.25;}
`
export const eyeVS=head+`
layout(location=0) in vec2 grid;uniform mat4 view,proj,headM;uniform vec3 center;uniform mat3 gaze;`+eyeShape+`
out vec3 P,O;out float depth;
void main(){
  float th=grid.x*1.95,ph=grid.y*6.2831853;vec3 d=vec3(sin(th)*cos(ph),sin(th)*sin(ph),cos(th));
  O=d*surface(d.z);vec4 w=headM*vec4(center+gaze*O,1.);P=w.xyz;vec4 q=view*w;depth=-q.z;gl_Position=proj*q;
}`
export const eyeFS=head+light+eyeShape+`
in vec3 P,O;in float depth;uniform mat4 headM;uniform mat3 gaze;uniform vec3 center;
uniform sampler2D iris;uniform vec2 lids[24];uniform vec2 span;uniform float side,pupil,irisR,wetness,veins,viewMode;uniform vec4 irisTint;
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return .5*n2(p)+.28*n2(p*2.1+7.)+.15*n2(p*4.3+3.)+.07*n2(p*9.1);}
vec2 lidAt(float x){float t=clamp((x*side-span.x)/(span.y-span.x),0.,1.)*23.;int i=int(min(t,22.));return mix(lids[i],lids[i+1],t-float(i));}
// Vaisseaux : troncs tortueux venus des canthi, qui se ramifient et s'effilent vers la cornée.
float vessels(vec2 q,float r){
  float a=atan(q.y,q.x),v=0.;vec2 w=vec2(fbm(q*.42+3.)-.5,fbm(q*.42+11.)-.5);
  for(int i=0;i<3;i++){
    float f=float(i),n=11.+f*9.;                     // nombre de troncs par tour
    float x=a/6.2831853*n+w.x*(2.2+f*1.6)+(fbm(q*(1.3+f)+f*7.)-.5)*(1.1+.5*f);
    float id=floor(x),h=hash(vec2(id,f*17.+3.)),px=max(fwidth(q.x),fwidth(q.y))+.002;
    float d=abs(fract(x)-.5-(h-.5)*.5)/max(length(vec2(dFdx(x),dFdy(x))),1e-4)*px; // mm, corrigé de la tortuosité
    float reach=mix(5.6,8.6,hash(vec2(id,f+31.))),thick=(.080-.018*f)*(.35+h)*smoothstep(reach-.4,reach+3.4,r);
    v+=thick/(thick+px)*(1.-smoothstep(thick*.3,thick+px,d))*(1.-.25*f)*step(.18,h);
  }
  return v;
}
void main(){
  mat3 M=mat3(headM)*gaze;vec3 V=normalize(eye-P),v=transpose(M)*V;
  // Normale analytique des deux sphères, fondue au limbe.
  vec3 ns=normalize(O),nc=normalize(O-vec3(0,0,oc));float rho=length(O.xy);
  float cor=smoothstep(.0076,.0063,rho)*step(0.,O.z);vec3 n=normalize(mix(ns,nc,cor));
  vec3 H=transpose(mat3(headM))*(P-(headM*vec4(center,1.)).xyz)*1000.; // mm, repère de la tête
  vec2 lid=lidAt(H.x);float up=lid.x-H.y,lo=H.y-lid.y,edge=min((H.x*side-span.x),(span.y-H.x*side));
  float ao=(1.-.86*exp(-max(up,0.)/1.5))*(1.-.55*exp(-max(lo,0.)/.8))*mix(.45,1.,smoothstep(-.3,3.2,edge));
  float shade=1.-.42*exp(-max(up,0.)/2.6);
  vec3 Nw=M*n;float sh=shadow(P,Nw)*shade;
  vec3 ll=transpose(M)*keyDir;
  float Rl=irisR,mm=1000.;
  // --- sclère
  float ang=atan(O.y,O.x),wob=(fbm(vec2(ang*2.2,3.))-.5)*.00045;
  float limb=smoothstep(Rl-.00035+wob,Rl+.00062+wob,rho);
  float ves=vessels(O.xy*mm,rho*mm);
  float inner=H.x*side-span.x,can=max(smoothstep(4.2,.6,inner+fbm(O.xy*mm*1.3)*1.2-.4),.55*smoothstep(3.,-.2,span.y-H.x*side));
  float warm=smoothstep(.006,.0135,rho);
  vec3 scl=mix(vec3(.58,.535,.495),vec3(.52,.415,.345),warm*.85);scl*=.93+.14*fbm(O.xy*mm*.7);
  scl=mix(scl,vec3(.46,.20,.165),can*.8);
  scl=mix(scl,vec3(.50,.10,.075),clamp(ves*veins*(1.1+.8*warm+.5*can),0.,.78));
  scl=mix(scl*vec3(1.03,.93,.90),scl,smoothstep(.0,2.,lo));scl=mix(scl,vec3(.50,.25,.21),smoothstep(.42,.12,lo)*.75);
  // --- réfraction jusqu'à l'iris, bombé vers la pupille
  vec3 col=vec3(0);
  if(limb<1.&&O.z>0.){
    vec3 rd=refract(-v,n,1./1.336);float zi=R-.00185;vec3 q=O;
    float pr=Rl*mix(.20,.66,pupil);
    for(int i=0;i<3;i++){float d=length(q.xy);float zz=zi+.00042*(1.-smoothstep(pr,Rl,d));q=O+rd*max(0.,(O.z-zz)/max(-rd.z,.05));}
    float d=length(q.xy),s=(d-pr)/(Rl-pr);vec2 dir=q.xy/max(d,1e-6);
    float tr=mix(.313,1.,clamp(s,0.,1.));vec2 uv=.5+dir*tr*.483*vec2(1.,-1.);
    vec3 t=texture(iris,uv).rgb;float lum=dot(t,vec3(.3,.59,.11)),e=.0035;
    float gx=dot(texture(iris,uv+vec2(e,0)).rgb-texture(iris,uv-vec2(e,0)).rgb,vec3(.33)),gy=dot(texture(iris,uv+vec2(0,e)).rgb-texture(iris,uv-vec2(0,e)).rgb,vec3(.33));
    vec3 ni=normalize(vec3(-gx*2.4,gy*2.4,1.)+vec3(dir*.22,0.));
    vec3 pig=mix(t,lum*irisTint.rgb*2.1,irisTint.a*mix(1.,.55,smoothstep(.45,0.,s)));pig=pow(pig,vec3(1.08));pig=mix(vec3(dot(pig,vec3(.3,.59,.11))),pig,.86)*1.05;
    // La cornée focalise la clé sur le bord opposé : c'est la caustique.
    vec3 li=refract(-ll,normalize(vec3(ll.xy*.35,1.)),1./1.336);
    float ca=pow(clamp(dot(dir,normalize(-ll.xy+1e-5))*.5+.5,0.,1.),2.2)*smoothstep(.05,.95,s);
    float rim=smoothstep(1.0,.62,s);
    float lit=max(dot(ni,-li),0.)*sh*(.55+1.9*ca*length(ll.xy));
    col=pig*(keyColor*lit*1.15+(ambient*3.6+fillColor*.6)*ao*(.45+.55*rim));
    col*=mix(.13,1.,rim)*smoothstep(-.02,.09,s);
    col*=1.-.35*smoothstep(.16,.0,s)*step(0.,s);
    col=mix(vec3(.0016,.0013,.0012),col,smoothstep(-.035,.045,s));
  }
  // --- lumière de la sclère
  float nl=dot(Nw,keyDir);vec3 dif=keyColor*clamp((nl+.25)/1.25,0.,1.)*mix(vec3(sh),vec3(sqrt(sh),sh,sh),.5);
  vec3 F=normalize(vec3(.86,.12,.5));float fl=clamp(dot(Nw,F)*.5+.5,0.,1.);
  vec3 aoc=ao/(1.-(1.-ao)*vec3(.55,.36,.30));
  dif+=fillColor*fl*fl*aoc+ambient*mix(.5,1.2,Nw.y*.5+.5)*3.*aoc+rimColor*clamp(dot(Nw,rimDir),0.,1.)*ao;
  // Le limbe est une transition de tissus, plus sombre et bleutée.
  float ring=smoothstep(Rl-.0009,Rl-.0001,rho)*smoothstep(Rl+.0016,Rl+.0001,rho);
  scl*=mix(vec3(1),vec3(.50,.53,.58),ring*.9);
  // --- film lacrymal, ménisque continu, caroncule
  vec3 nt=n;float bumpy=(1.-cor);
  vec2 bq=O.xy*mm;float b0=fbm(bq*1.1),bx=fbm(bq*1.1+vec2(.12,0)),by=fbm(bq*1.1+vec2(0,.12));
  nt=normalize(nt+vec3(b0-bx,b0-by,0.)*(.16*bumpy+.006));
  float men=smoothstep(.62,.05,lo)*smoothstep(-.2,1.2,edge);
  vec3 upv=transpose(M)*(mat3(headM)*vec3(0,1,0));nt=normalize(nt+upv*men*1.5*smoothstep(-.1,.5,lo));
  vec3 Nt=M*nt;float nv=max(dot(Nt,V),0.),Fr=.026+.974*pow(1.-nv,5.);
  vec3 r=reflect(-V,Nt);float rough=mix(.20,.03,cor)-men*.1;
  // Les cils et la paupière masquent le haut du studio.
  float occ=smoothstep(-.1,.9+1.2*max(r.y,0.),up)*mix(.7,1.,smoothstep(0.,.5,lo));
  vec3 sp=studio(r,max(rough,.02),mix(.55,1.,cor))*Fr*occ*mix(.75,1.15,wetness)*mix(1.,3.2,men);
  if(viewMode>.5&&viewMode<3.5){scl=vec3(.5);col=mix(vec3(.10),vec3(.32),smoothstep(.0024,.0028,rho));if(viewMode<1.5)col*=keyColor*sh+ambient*3.;}
  oDiffuse=vec4(clamp(dif,0.,12.)*limb,1.);oSpecular=vec4(clamp(sp+col*(1.-limb),0.,8.),1.);oAlbedo=vec4(sqrt(clamp(scl,0.,1.)),.45);
}`

export const strandVS=head+fetchVertex+`
layout(location=0) in vec2 corner;layout(location=1) in uvec3 ids;layout(location=2) in vec4 a;layout(location=3) in vec3 dir;layout(location=4) in vec3 bend;layout(location=5) in vec2 b;
uniform vec3 eye;uniform vec2 screen;uniform float lengthGain,widthGain,sway;
out vec3 P,T;out float t,rnd,cover,ex,depth;
void main(){
  vec3 A=vertexAt(ids.x).xyz,B=vertexAt(ids.y).xyz,C=vertexAt(ids.z).xyz;
  vec3 X=normalize(B-A),Z=normalize(cross(X,C-A)),Y=cross(Z,X);mat3 F=mat3(X,Y,Z);
  vec3 root=A+(B-A)*a.x+(C-A)*a.y;t=corner.x;rnd=b.x;float L=a.z*lengthGain;
  vec3 d=F*dir,k=F*bend;vec3 p=root-Z*.0002+(d*t+k*t*t)*L;vec3 tan_=normalize(d+2.*k*t);
  p=mix(p,(headM*vec4(p,1.)).xyz,b.y);T=normalize(mix(tan_,mat3(headM)*tan_,b.y));
  vec4 q=view*vec4(p,1.);depth=-q.z;float px=2.*depth/(proj[1][1]*screen.y);
  float w=a.w*widthGain*(1.-.86*t*t),W=max(w,px*.95);cover=w/W;ex=corner.y;
  vec3 S=normalize(cross(T,eye-p));p+=S*corner.y*W*.5;P=p;gl_Position=proj*view*vec4(p,1.);
}`
export const strandFS=head+light+`
in vec3 P,T;in float t,rnd,cover,ex,depth;uniform vec3 hairColor;uniform float opacity,kind;
void main(){
  vec3 V=normalize(eye-P),L=keyDir,H=normalize(L+V);vec3 tt=normalize(T);
  float tl=dot(tt,L),th=dot(tt,H),s=sqrt(max(0.,1.-tl*tl));float sh=mix(.35,1.,shadow(P,normalize(L+V)*.6));
  vec3 c=hairColor*mix(.72,1.35,rnd);
  vec3 r=c*(keyColor*s*sh*.62+fillColor*.35+rimColor*.55*sqrt(max(0.,1.-pow(dot(tt,rimDir),2.)))+ambient*2.1);
  float th2=dot(tt,normalize(rimDir+V));
  r+=(keyColor*sh*pow(max(0.,1.-th*th),70.)*.035+rimColor*pow(max(0.,1.-th2*th2),30.)*.05)*(.35+c*2.);
  if(kind>1.5&&kind<2.5)r+=(rimColor*.10+keyColor*.03*sh);
  float al=cover*opacity*(1.-.4*t)*smoothstep(1.,.55,abs(ex));
  oDiffuse=vec4(0,0,0,al);oSpecular=vec4(r*al,al);oAlbedo=vec4(0,0,0,al);
}`

const quad=head+`out vec2 uv;void main(){uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(uv*2.-1.,0.,1.);}`
export const quadVS=quad
// Diffusion sous-cutanée séparable (Jimenez et al.), profil peau à 11 échantillons.
export const scatterFS=head+`
in vec2 uv;out vec4 o;uniform sampler2D src,albedo,depthT;uniform vec2 axis;uniform float near,far,width,focal;
float lin(float d){return near*far/(far-d*(far-near));}
const vec4 K[6]=vec4[](vec4(.560479,.669086,.784728,0.),vec4(.0771802,.113491,.0793803,.08),vec4(.0821904,.0358608,.0209261,.32),vec4(.03639,.0130999,.00643685,.72),vec4(.0192831,.00282018,.00084214,1.28),vec4(.00471691,.000184771,.0000507565,2.));
void main(){
  vec3 c=texture(src,uv).rgb;float m=1.-texture(albedo,uv).a;
  if(m<.02){o=vec4(c,1.);return;}
  float z=lin(texture(depthT,uv).r);vec2 stp=axis*width*focal/z*sqrt(m);
  vec3 s=c*K[0].rgb;
  for(int i=1;i<6;i++)for(float g=-1.;g<2.;g+=2.){
    vec2 q=uv+stp*K[i].a*g*.5;vec3 e=texture(src,q).rgb;float ze=lin(texture(depthT,q).r),me=1.-texture(albedo,q).a;
    float w=clamp(abs(ze-z)/(width*.9),0.,1.);w=max(w,1.-smoothstep(.0,.2,me));s+=K[i].rgb*mix(e,c,w);
  }
  o=vec4(s,1.);
}`
export const composeFS=head+`
in vec2 uv;out vec4 o;uniform sampler2D diffuse,specular,albedo,depthT;uniform vec3 back;uniform float near,far,focus,aperture;
void main(){
  vec4 a=texture(albedo,uv);float d=texture(depthT,uv).r;vec3 al=a.rgb*a.rgb;
  vec3 c=texture(diffuse,uv).rgb*al+texture(specular,uv).rgb;
  vec2 q=uv-vec2(.5,.55);if(d>=1.)c+=back*exp(-dot(q,q)*5.);
  float z=near*far/(far-d*(far-near));if(d>=1.)z=focus*1.8;
  o=vec4(c,clamp((z-focus)/z*aperture,-1.,1.));
}`
export const blurFS=head+`
in vec2 uv;out vec4 o;uniform sampler2D src;uniform vec2 texel;uniform float gain;
void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;vec3 s=textureLod(src,uv+k*texel,0.).rgb;c+=min(s,vec3(6.));}o=vec4(c*.25*gain,1.);}`
export const finalFS=head+`
in vec2 uv;out vec4 o;uniform sampler2D src,glow;uniform vec2 texel;uniform float time,maxBlur,exposure,grain;
vec3 agx(vec3 v){
  const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=clamp((log2(max(A*v,1e-10))+12.47393)/16.5,0.,1.);
  vec3 x=v*v,y=x*x;v=15.5*y*x-40.14*y*v+31.96*y-6.868*x*v+.4298*x+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.22));l=pow(max(l,0.),1.22);v=l+(v-l)*1.30;
  const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  return max(I*v,0.);
}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec4 c=texture(src,uv);vec3 s=c.rgb;float w=1.;
  // Profondeur de champ : collecte en spirale, l'avant net ne bave pas sur le fond.
  if(maxBlur>.3){
    float a=6.283*h(gl_FragCoord.xy);
    for(int i=1;i<20;i++){
      float r=sqrt(float(i)/19.);a+=2.39996;vec2 q=uv+vec2(cos(a),sin(a))*r*maxBlur*texel;vec4 e=texture(src,q);
      float coc=abs(e.a)*maxBlur;if(e.a>c.a)coc=min(coc,abs(c.a)*maxBlur);
      float k=smoothstep(r*maxBlur-1.,r*maxBlur+1.,coc);s+=e.rgb*k;w+=k;
    }
    s/=w;
  }
  s+=texture(glow,uv).rgb*.055;
  vec2 q=uv-.5;s*=1.-dot(q,q)*.55;
  s=agx(s*exposure);
  float g=h(gl_FragCoord.xy+fract(time)*61.)+h(gl_FragCoord.xy*1.37+fract(time)*17.)-1.;
  o=vec4(s+g*(.004+grain*(.5+.5*(1.-s.g))),1.);
}`
