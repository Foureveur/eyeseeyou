import {apertureGLSL} from './optics.js'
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
uniform vec4 spot;uniform mat4 shadowM;uniform sampler2DShadow shadowMap;uniform sampler2D shadowDepth;uniform float shadowTexel;
layout(location=0) out vec4 oDiffuse;layout(location=1) out vec4 oSpecular;layout(location=2) out vec4 oAlbedo;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
// Découpe du projecteur : fente douce aux extrémités rondes, centrée sur le regard (V8 « Spot »).
float beam(vec2 q){if(spot.z<=0.)return 1.;vec2 e=(q-spot.xy)/vec2(spot.z,spot.w);float r=length(vec2(e.x*e.x,e.y)),b=1.-smoothstep(.62,1.12,r);return b*b;}
// Spirale régulière : k points bien répartis, tournée d'un pixel à l'autre.
vec2 spiral(int i,float k,float a){float r=sqrt((float(i)+.5)/k),t=float(i)*2.39996+a;return r*vec2(cos(t),sin(t));}
float shadow(vec3 p,vec3 n){
  vec4 s=shadowM*vec4(p+n*.0007,1.);vec3 q=s.xyz*.5+.5;float lamp=beam(q.xy);if(lamp<=0.)return 0.;
  float a=6.283*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  // Bloqueurs pesés en douceur : la largeur de pénombre ne saute pas d'un pixel ou d'une image à l'autre.
  float z=0.,c=0.,R=.022*keySize;
  for(int i=0;i<12;i++){float d=texture(shadowDepth,q.xy+spiral(i,12.,a)*R).r,k=smoothstep(.0008,.0045,q.z-d);z+=d*k;c+=k;}
  float w=c<.001?0.:clamp((q.z-z/c)*.42*keySize,shadowTexel*1.6,.035)*smoothstep(0.,1.2,c);w=max(w,shadowTexel*1.6);
  float r=0.,b=q.z-.0012-w*.05;
  for(int i=0;i<8;i++)r+=texture(shadowMap,vec3(q.xy+spiral(i,8.,a+1.)*w,b));
  if(r<.01)return 0.;if(r>7.99&&c<.001)return lamp;
  // En pénombre seulement : une seconde passe plus dense.
  float m=0.;for(int i=0;i<24;i++)m+=texture(shadowMap,vec3(q.xy+spiral(i,24.,a)*w,b));
  return lamp*(r*.25+m)/26.;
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
out vec3 P,N,Q;out vec2 st;out vec4 a0,a1,a2,a3;out float strain,depth;
void main(){
  vec4 v=vertexAt(id);vec3 n=normalAt(id);strain=v.w;Q=v.xyz;
  P=mix(v.xyz,(headM*vec4(v.xyz,1.)).xyz,m3.x);N=mix(n,mat3(headM)*n,m3.x);
  st=uv;a0=m0;a1=m1;a2=m2;a3=m3;vec4 q=view*vec4(P,1.);depth=-q.z;gl_Position=proj*q;
}`
export const depthFS=head+`void main(){}`
export const skinFS=head+light+`
in vec3 P,N;in vec2 st;in vec4 a0,a1,a2,a3;in float strain,depth;
uniform sampler2D relief,pores,mottle,plis;uniform vec4 plisArea,plisMove;uniform vec3 plisGain;
uniform vec3 tone,canthusL,canthusR;uniform vec3 socketL,socketR;uniform vec4 beardMore;uniform float grainGain,socketGain,redness,sebum,poreGain,wrinkle,freckles,beardShade,scalpShade,viewMode,flush,age;uniform vec3 hairEdge;uniform vec4 scalpTint;in vec3 Q;
// Même formule que hairline() dans hair.js.
float hairline(){float f=Q.y-.355+(.112-Q.z)*.6,e=(hairEdge.x*.055+hairEdge.y*.05*smoothstep(.014,.042,abs(Q.x)))*smoothstep(.325,.35,Q.y),r=length(vec3(Q.x,(Q.y-.400)*.8,Q.z+.012));return (e>.0005?smoothstep(-.004,.006,f-e):1.)*(1.-hairEdge.z*(1.-smoothstep(.012+.03*hairEdge.z,.030+.045*hairEdge.z,r)));}
// Bouche : ouverture (centre, axes, demi-tailles), lèvres (couleur, teinte, brillance, ridules), fard, intérieur (blancheur, gencive, salive, mélanine).
uniform vec3 mouthC,mouthX,mouthY;uniform vec2 mouthS;uniform float earGlow;uniform vec4 lipMat,lipPaint,oral;uniform float lipWear,lipBlend;
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
// Fissures verticales des lèvres, q en millimètres.
// Cellules : écart au joint le plus proche, et tirage propre à la cellule.
vec2 cells(vec2 p){
  vec2 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(x,y),k=i+o,d=o+.5+.42*sin(6.283*vec2(hash(k),hash(k+37.7)))-f;float r=dot(d,d);if(r<a){b=a;a=r;id=hash(k+11.3);}else b=min(b,r);}
  return vec2(sqrt(b)-sqrt(a),id);
}
/** Peaux sèches : lamelles pâles, par zones, au bord relevé. x : présence, y : relief. */
vec2 flake(vec2 q){
  float zone=smoothstep(.80-.34*lipWear,1.02-.34*lipWear,vn(q*vec2(.26,.40)+21.)*.7+vn(q*vec2(.9,.8)+3.)*.42);if(zone<.01)return vec2(0);
  vec2 w=q+vec2(vn(q*1.3)-.5,vn(q*1.3+40.)-.5)*1.5+vec2(vn(q*4.1+9.)-.5,vn(q*4.1+70.)-.5)*.55,c=cells(w*vec2(.95,.62));
  float on=zone*smoothstep(.52,.70,c.y),r=c.x+.22*(vn(q*6.)-.5);return vec2(on*smoothstep(.06,.34,r),on*smoothstep(.05,.18,r)*(1.-.8*smoothstep(.16,.50,r)));
}
float fissure(vec2 q){q.x+=1.5*vn(q*vec2(.3,.42));float a=1.-abs(2.*vn(vec2(q.x*.85,q.y*.16))-1.),b=1.-abs(2.*vn(vec2(q.x*2.1+9.,q.y*.30))-1.);float w=.35+.9*vn(q*vec2(.22,.11)+3.);return (pow(a,6.)*.55+pow(b,4.)*.35)*w;}
/** Relief des lèvres : ridules, coussinets irréguliers séparés par des sillons qui bifurquent, puis peaux sèches. */
float lipRelief(vec2 q){
  vec2 w=q+vec2(1.1*(vn(q*vec2(.55,.7))-.5)+.5*(vn(q*1.9)-.5),1.6*(vn(q*vec2(.4,.5)+5.)-.5));
  float big=1.-smoothstep(.0,.26,cells(w*vec2(.62,.27)).x),small=1.-smoothstep(.0,.30,cells(w*vec2(1.35,.72)+8.).x);
  float k=.35+1.1*vn(q*vec2(.30,.24)+13.);return fissure(q)*.62+(big*.62+small*.30)*k*(.45+.75*lipWear)-flake(q).y*.55*smoothstep(.45,1.2,lipWear);
}
float papilla(vec2 q){return vn(q*2.6)*.6+vn(q*5.3)*.4;}
// Part du ciel de la pièce vue par l'ouverture des lèvres.
float through(vec3 p,vec3 n){
  vec3 d=p-mouthC;vec2 c=vec2(clamp(dot(d,mouthX),-mouthS.x*.8,mouthS.x*.8),clamp(dot(d,mouthY),-mouthS.y*.8,mouthS.y*.8));
  vec3 to=mouthX*c.x+mouthY*c.y-d;float A=3.14159*mouthS.x*mouthS.y,q=dot(to,to);
  // Une dent qui affleure ou dépasse l'ouverture reçoit toute la pièce : elle n'est plus dans la bouche.
  float out_=smoothstep(-.0045,.0005,dot(d,normalize(cross(mouthX,mouthY))));
  return A/(A+2.2*q+2e-6)*max(clamp(dot(n,to/sqrt(q+1e-9))*.55+.45,0.,1.),out_);
}
vec2 dhx,dhy;
// Grain de la V8 : la même photo de peau donne le pigment, le micro-relief et la rugosité, à sa vraie taille (32 mm), rendue sans raccord par tools/skin.py.
const vec3 skinMean=vec3(.644,.272,.136);
void dermis(vec2 uv,float w,inout vec3 tex,inout vec2 slope){
  if(w<.004)return;vec2 dx=dFdx(uv),dy=dFdy(uv);vec2 px=vec2(length(dx),length(dy))*32.,k=max(vec2(.036),px)/max(px,vec2(1e-5));vec2 u=dx*k.x,v=dy*k.y;
  tex+=w*textureGrad(mottle,uv,dx,dy).rgb;
  slope+=w*vec2(sqrt(textureGrad(mottle,uv+u,dx,dy).g)-sqrt(textureGrad(mottle,uv-u,dx,dy).g),sqrt(textureGrad(mottle,uv+v,dx,dy).g)-sqrt(textureGrad(mottle,uv-v,dx,dy).g))/k;
}
vec3 bump(vec3 n,vec3 g){return normalize(n-g+n*dot(n,g));}
float D(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(3.14159*d*d);}
float V_(float nl,float nv,float a){return .5/(nl*sqrt(nv*nv*(1.-a*a)+a*a)+nv*sqrt(nl*nl*(1.-a*a)+a*a)+1e-5);}
void main(){
  vec3 n0=normalize(N),V=normalize(eye-P);
  float ao=mix(a0.x,max(a0.x,.72),a2.y),thin=1.-a0.y,red=a0.z,skin=step(a3.y*255./80.,.5),halo=skin*a3.w,tip=skin*a3.z*(1.-smoothstep(.2,.7,a1.x)),lips=smoothstep(.24-.18*lipBlend,.80+.24*lipBlend,mix(a0.w,halo,.62*lipBlend+.38*tip)-tip*tip*.30+(.10+.10*lipWear)*(vn(st*470.*vec2(.7,.6))-.5)+.16*(vn(st*470.*vec2(.19,.23)+4.)-.5)),wet=a1.x,oil=a1.y,pore=a1.z,hair=a1.w,beard=a2.x,orb=a2.y,ear=a2.z,nostril=a2.w,part=a3.y*255./80.;
  // Gradient de surface à partir des dérivées d'UV : aucune tangente à stocker.
  vec3 px=dFdx(P),py=dFdy(P);vec2 ux=dFdx(st),uy=dFdy(st);
  vec3 r1=cross(py,n0),r2=cross(n0,px);float det=dot(px,r1);float s=sign(det);det=max(abs(det),1e-14);
  float uvd=ux.x*uy.y-uy.x*ux.y;
  vec3 g=vec3(0),derm=vec3(0);vec2 dslope=vec2(0);float cav=0.,sulcus=0.,bend=0.,mot=.5,pig=.5,crease=0.,even=1.;
  if(part<.5&&wet<.9){
    float e=1./2048.;
    float squeeze=clamp(-strain*4.2,0.,1.);
    vec2 k=vec2(clamp(squeeze*1.25+.10,0.,1.),.62)*wrinkle*(1.-.85*max(tip,smoothstep(.02,.3,halo)));
    vec3 c=texture(relief,st).rgb,cx=texture(relief,st+vec2(e,0)).rgb,cy=texture(relief,st+vec2(0,e)).rgb;
    // Front et glabelle ont leurs propres plis (plis.js) : présents au repos, creusés par le muscle de chaque côté.
    float own_=smoothstep(.6383,.6447,st.y)*(1.-smoothstep(.081,.089,abs(st.x-.5)));c.r*=1.-own_;cx.r*=1.-own_;cy.r*=1.-own_;
    float sd=smoothstep(-.012,.012,st.x-.5);vec3 pk=plisGain+vec3(mix(plisMove.y,plisMove.x,sd),mix(plisMove.w,plisMove.z,sd),0.);
    vec2 pt=(st-plisArea.xy)/plisArea.zw,pe=1./vec2(1024.,640.);
    float f0_=dot(texture(plis,pt).xyz,pk);vec2 df=(vec2(dot(texture(plis,pt+vec2(pe.x,0)).xyz,pk),dot(texture(plis,pt+vec2(0,pe.y)).xyz,pk))-f0_)/(pe*plisArea.zw);
    bend=clamp(length(df)*.0075,0.,1.);df/=1.+1.9*length(df)*.00213; // pente adoucie : trop raide, un versant ne garderait que le rouge diffusé
    float h=-dot(c.rg,k),hx=-dot(cx.rg,k),hy=-dot(cy.rg,k);pig=c.b;crease=-h;
    vec2 dh=vec2(hx-h,hy-h)/e*.00050-df*.001;crease+=clamp(f0_*1.1,0.,.7);sulcus=clamp(f0_*1.7,0.,1.);
    // Grain : deux échelles tournées pour casser la répétition.
    vec2 t1=st*19.6,t2=mat2(.8,.6,-.6,.8)*st*31.;float e2=1./1024.;
    vec3 d1=texture(pores,t1).rgb,d2=texture(pores,t2).rgb;
    vec2 gd1=vec2(texture(pores,t1+vec2(e2,0)).r-d1.r,texture(pores,t1+vec2(0,e2)).r-d1.r)/e2*19.6;
    vec2 gp1=vec2(texture(pores,t1+vec2(e2,0)).g-d1.g,texture(pores,t1+vec2(0,e2)).g-d1.g)/e2*19.6;
    vec2 gd2=vec2(texture(pores,t2+vec2(e2,0)).r-d2.r,texture(pores,t2+vec2(0,e2)).r-d2.r)/e2*31.;
    gd2=gd2*mat2(.8,.6,-.6,.8);
    // La peau étirée se lisse, la peau comprimée se fronce.
    float relax=clamp(1.-strain*1.6,.45,1.7);
    // Là où la texture est étirée dans un seul sens, son grain deviendrait des stries : il s'efface.
    vec3 Pu=px*uy.y-py*ux.y,Pv=py*ux.x-px*uy.x;float lu=dot(Pu,Pu),lv=dot(Pv,Pv);even=clamp(1.9*min(lu,lv)/max(max(lu,lv),1e-30)*1.6-.12,0.,1.);even=mix(1.,even,orb);
    relax*=even;
    dh+=((gd1*.000075+gd2*.000036)*mix(1.,.42,orb)-gp1*.00017*pore)*poreGain*relax*(1.-lips*.45)*(1.-.6*tip);
    float fade=1.-hair*.7;dh*=fade;
    float own=(1.-smoothstep(.02,.75,orb))*smoothstep(.0,.6,even);dermis(st*14.7,own,derm,dslope);dermis(vec2(Q.x,-Q.y)*31.4+vec2(.13,.07),1.-own,derm,dslope);
    vec2 dxy=vec2(dot(dh,ux),dot(dh,uy))+dslope*.000050*grainGain*fade*(1.-lips)*mix(.8,1.25,age);
    g=s*(dxy.x*r1+dxy.y*r2)/det;float gl=length(g);g*=min(1.,1.1/max(gl,1e-5));
    cav=clamp(d1.g*pore*.9+(1.-d1.r)*.28+crease*.8,0.,1.);
    mot=mix(d1.b,d2.b,.5);
  }
  if(lips>.02&&wet<.9){
    vec2 q=st*470.;float e=.06,h=lipRelief(q);vec2 dl=vec2(lipRelief(q+vec2(e,0))-h,lipRelief(q+vec2(0,e))-h)/e*-470.*.000095*lipMat.w*lips*smoothstep(.10,.75,lips)*(1.-.7*tip);
    vec2 dxy=vec2(dot(dl,ux),dot(dl,uy));g+=s*(dxy.x*r1+dxy.y*r2)/det;crease=max(crease,h*.75*lips*min(1.,lipMat.w));
  }else if(part>1.5){
    vec2 q=st*470.;float e=.05,k=(part>2.5?.00015:.00003)*clamp(1.6-length(fwidth(q))*3.,0.,1.),h=papilla(q);vec2 dl=vec2(papilla(q+vec2(e,0))-h,papilla(q+vec2(0,e))-h)/e*470.*k;
    vec2 dxy=vec2(dot(dl,ux),dot(dl,uy));g+=s*(dxy.x*r1+dxy.y*r2)/det;mot=h;
  }
  float gl2=length(g);g*=min(1.,1.1/max(gl2,1e-5));
  if(wet>.02||lips>.02||part>.5){float t=through(P,n0);t=max(t,part<.5?.30*smoothstep(.45,.85,halo):0.);ao=part>.5?t:mix(max(ao,t*.9),t,smoothstep(.02,.98,wet));}
  vec3 n=bump(n0,g*1.25),nd=bump(n0,g*.8);
  if(dot(n0,V)<0.)n0=-n0;

  // Creux de l'orbite : sous l'arcade et contre le nez, la peau ne voit presque plus la lumière (V8 « socketShade »).
  float hollow=0.;if(part<.5&&Q.z>.03){float sd=Q.x>0.?1.:-1.;vec2 k=(Q.xy-(sd>0.?socketL:socketR).xy)*vec2(sd,1.)*1000.;
    hollow=exp(-pow((k.y-12.5-.012*k.x*k.x*step(0.,-k.x)+.010*k.x*k.x*step(0.,k.x))/5.2,2.)-pow((k.x+3.)/17.,2.))+.75*exp(-pow((k.x+18.5)/5.2,2.)-pow((k.y-5.)/8.5,2.))+.30*exp(-pow((k.y+13.-.02*k.x*k.x)/3.6,2.)-pow((k.x+7.)/11.,2.));}
  vec3 socket=exp(-hollow*socketGain*vec3(1.15,1.38,1.46));
  // Pigments : mélanine (tone), hémoglobine (rougeurs, lèvres, afflux), taches.
  vec3 alb=tone;
  vec3 photo=texture(mottle,st*3.1).rgb/vec3(.655,.315,.160),close=texture(mottle,st.yx*8.7).rgb/vec3(.655,.315,.160);
  alb*=mix(vec3(1),mix(vec3(dot(photo,vec3(.333))),photo,.45)*pow(mix(vec3(dot(close,vec3(.333))),close,.4),vec3(.8)),.8*(1.-lips*.6)*mix(.45,1.08,age)*mix(.6,.35,orb));
  if(derm.g>0.){vec3 d=clamp(derm/skinMean,.25,2.2);float dl=dot(d,vec3(.35,.5,.15));alb*=mix(vec3(1),mix(vec3(dl),d,vec3(.75,.75,.35))*mix(1.,dl,.35),min(1.,grainGain)*(1.-lips*.85));}
  // Variations larges de la peau, calculées : jamais de motif répété. Sang et mélanine varient chacun de leur côté.
  if(part<.5){vec3 q=Q*vec3(1.,1.25,1.);float a=vn(q.xy*46.+q.z*31.)+.5*vn(q.zy*97.+q.x*71.+9.)-.75,m=vn(q.yx*61.+q.z*43.+20.)+.5*vn(q.yz*128.+q.x*83.+33.)-.75;
    alb*=exp((vec3(-.02,-.10,-.09)*a+vec3(-.05,-.08,-.12)*m)*mix(.55,1.25,age)*(1.-lips*.8));}
  float blood=redness*(red*.85+(mot-.5)*.5)+flush*(red+.25*ear)+clamp(-strain,0.,.4)*.25-clamp(strain,0.,.4)*.35;
  alb*=pow(vec3(1.02,.60,.56),vec3(clamp(blood,-.25,1.4)));
  alb*=mix(vec3(1),vec3(.90,.80,.84),orb*mix(.22,.95,age));
  alb*=mix(1.,.5+pig,.55)*mix(vec3(1),vec3(.86,.68,.52),clamp((.47-pig)*3.2,0.,1.)*freckles);
  // Lèvres : peau fine, le sang domine. Plus sombres vers la ligne de contact, plus brunes sur peau foncée.
  float seam=1.-smoothstep(.15,.90,a0.x),dark=oral.w;
  vec3 lipc=mix(tone*vec3(.74,.46,.44),mix(vec3(.50,.195,.175),vec3(.20,.080,.068),dark),.44)*vec3(1.+.10*lipMat.y,1.,1.-.22*lipMat.y);
  lipc*=mix(vec3(1),vec3(.66,.46,.47),seam*.75);
  lipc=pow(max(lipc,1e-4),vec3(1.,1.+.16*(lipMat.x-1.),1.+.14*(lipMat.x-1.)));
  // La lèvre haute, à l'ombre, est plus soutenue ; la basse s'éclaircit au bombé. Le sang affleure par plaques.
  float high=smoothstep(.10,-.45,n0.y),blot=vn(st*470.*vec2(.42,.30))*.6+vn(st*470.*vec2(1.3,.8)+7.)*.4;
  lipc*=mix(vec3(1.07,1.05,1.04),vec3(.86,.77,.77),high);
  lipc=mix(lipc*vec3(1.04,1.13,1.11),lipc*vec3(.96,.82,.83),blot);
  // Couleur inégale : sang par zones, bord pâli, coussinets de teintes voisines, petites taches brunes.
  vec2 lq=st*470.;float patchy=vn(lq*vec2(.16,.22)+31.)*.65+vn(lq*vec2(.55,.5)+17.)*.35,edge=1.-smoothstep(.25,.95,lips),tint=lips>.02?cells(lq*vec2(.62,.27)+.4).y:0.;
  lipc*=mix(vec3(1),mix(vec3(1.07,1.20,1.17),vec3(.86,.66,.68),smoothstep(.25,.72,patchy))*(.93+.14*tint),min(1.2,.35+.75*lipWear));
  // Vers le bord, le sang se raréfie : la teinte rejoint celle de la peau, un peu plus brune.
  lipc=mix(lipc,tone*vec3(.86,.68,.62),edge*(.45+.30*min(1.,lipWear)));
  lipc=mix(vec3(dot(lipc,vec3(.35,.5,.15))),lipc,.86);
  lipc*=mix(vec3(1),vec3(.74,.62,.56),smoothstep(.72,.86,vn(lq*vec2(1.7,1.4)+9.))*.55*min(1.,lipWear));
  // Peau autour : rougeur légère qui déborde, puis l'ourlet clair juste au-dessus de la lèvre haute.
  float around=smoothstep(.02,.45,halo)*(1.-lips);alb*=mix(vec3(1),vec3(.88,.77,.74),tip*tip*(.45+.55*tip*tip)*.6);alb*=mix(vec3(1),vec3(.97,.87,.84),around*.75);
  alb*=1.+.05*exp(-pow((halo-.20)/.09,2.))*(1.-lips)*(1.-smoothstep(0.,.4,tip));
  vec2 dry=lips>.02&&lipWear>.01?flake(lq)*smoothstep(.45,1.2,lipWear):vec2(0);
  lipc=mix(lipc,mix(lipc,tone,.5)*1.12+.02,dry.x*.42);
  float vermil=lips*(1.-.50*tip*tip)*clamp(.88*min(lipMat.x,1.)+.10,0.,1.);
  alb=mix(alb,lipc*(.80+.40*mot)*(1.-.36*crease),vermil*smoothstep(-.05,1.05,lips+.30*(blot-.5)));
  alb*=mix(vec3(1),vec3(.62,.30,.30),lips*smoothstep(.62,1.05,crease)*clamp(lipWear-.35,0.,1.)); // gerçures
  alb=mix(alb,lipPaint.rgb*(.88+.2*mot)*(1.-.35*crease),lips*lipPaint.a);
  
  float coat=skin*beard*beardShade*(1.-lips);alb*=mix(vec3(1),beardMore.z*vec3(1.,.97,.97),coat*(.82+.36*(mot-.5)));
  // Crâne rasé : ombre grise dès la lisière. Coiffé : la peau reste nue au bord, l'ombre vient sous les cheveux, plus chaude.
  float worn=min(1.,scalpTint.a*1.5)*smoothstep(.055,.085,Q.z);
  alb*=mix(vec3(1),mix(vec3(.40,.37,.36),vec3(.46,.36,.30),worn),smoothstep(.42*worn,mix(.9,1.1,worn),hair+(mot-.5)*.5)*scalpShade*.95*hairline());
  // Sous une chevelure, le cuir prend la teinte des cheveux : aucun trou clair entre les mèches.
  alb=mix(alb,scalpTint.rgb,smoothstep(mix(.10,.40,worn),mix(.55,.95,worn),hair+(mot-.5)*.25*worn)*scalpTint.a*hairline());
  alb*=1.-cav*.34;
  alb*=mix(vec3(1),vec3(.87,.83,.81),sulcus);
  float rough=mix(.47,.36,oil*sebum)+(mot-.5)*.09;
  float inner=min(length(P-canthusL),length(P-canthusR))*1e3,moist=1.-smoothstep(.2,2.6,inner);
  alb=mix(alb,alb*vec3(.97,.70,.66),.62*moist+.24*(1.-smoothstep(1.,7.,inner)));rough=mix(rough,.30,moist);
  float f0=.028,mask=1.;
  if(part>.5){ // dents, gencives, langue
    float t=a3.z,gap=a3.w,gum=smoothstep(1.25,1.75,part);
    // Émail : collet jaune, corps ivoire, bord libre translucide et bleuté ; l'ombre se loge entre les couronnes.
    vec3 body=mix(vec3(.60,.47,.29),vec3(.84,.82,.77),oral.x),neck=body*vec3(.90,.78,.60),edge=body*vec3(.76,.83,.88);
    vec3 enamel=mix(neck,body,smoothstep(.0,.42,t));enamel=mix(enamel,edge,smoothstep(.70,1.,t)*.7);
    enamel*=(.94+.12*vn(st*470.*vec2(.35,.12)))*mix(vec3(1),vec3(.50,.36,.27),gap*.9);
    vec3 gums=mix(vec3(.56,.235,.215),vec3(.27,.115,.10),clamp(oral.w*.75+oral.y,0.,1.))*(.84+.3*mot);
    if(part>2.5){float mid=exp(-pow(dot(P-mouthC,mouthX)/.0016,2.));
      // Dos de la langue : enduit pâle au centre, bords plus rouges, papilles rondes rouges semées dessus.
      float coat=vn(st*210.)*.5+vn(st*760.)*.5,bud=1.-smoothstep(.10,.26,length(fract(st*230.+vec2(vn(st*90.),vn(st*90.+7.)))-.5));
      alb=mix(vec3(.47,.165,.155),vec3(.60,.37,.33),clamp(.15+.75*coat*smoothstep(-.2,.7,n0.y+.3),0.,1.)*.8)*(.88+.24*mot)*(1.-.34*mid);
      alb=mix(alb,vec3(.50,.13,.12),bud*.38);rough=.40+.12*coat;}
    else{alb=mix(enamel,gums,gum);rough=mix(.17,.30,gum);f0=mix(.052,.035,gum);mask=mix(.45,1.,gum);}
    rough=mix(rough,.14,clamp(oral.z-.6,0.,1.)*.7);
  }else if(wet>.02){
    float w=smoothstep(.15,.95,wet);alb=mix(alb,mix(vec3(.50,.27,.235),tone*vec3(.86,.62,.57),.55)*mix(vec3(.40,.56,.60),vec3(1.),smoothstep(-.55,.25,n0.y)),w*.80);float film=smoothstep(.60,1.,wet);rough=mix(rough,.17,film);f0=mix(f0,.035,film);n=normalize(mix(n,n0,film*.7));
  }
  rough=mix(rough,mix(.48,.25,clamp(lipMat.z+.45*(1.-smoothstep(.2,.95,a0.x)),0.,1.))+(.10+.14*lipWear)*(patchy-.5)+.10*lipWear+.22*dry.x+.14*lipWear*(tint-.5),lips);
  alb*=1.-nostril*.72;
  vec3 L=keyDir;float sh=shadow(P,n0);
  float nl=dot(nd,L);
  float wrap=clamp((nl+.12)/1.12,0.,1.);float base=clamp((dot(n0,L)+.16)/1.16,0.,1.);
  vec3 dif=keyColor*sh*mix(vec3(wrap),vec3(base,wrap,wrap),vec3((.5-.35*orb)*(1.-.85*bend),0.,0.));
  vec3 F=normalize(vec3(.86,.12,.5));
  float fl=clamp(dot(nd,F)*.5+.5,0.,1.);dif+=fillColor*fl*fl*ao;
  // Tempe et contour du crâne : la chevelure y arrête la lumière arrière.
  float veil=1.-.92*min(1.,scalpTint.a*1.2)*max(smoothstep(.0,.2,hair),smoothstep(.054,.068,abs(Q.x))*smoothstep(.290,.318,Q.y));
  float cave=(1.-.9*ear*(1.-smoothstep(.45,.95,ao)))*veil;dif+=rimColor*cave*clamp((dot(nd,rimDir)+.1)/1.1,0.,1.)*mix(ao,1.,.3);
  vec3 bounce=vec3(1.,.72,.62);
  // Occlusion colorée : la lumière qui rebondit dans un creux de peau en ressort rouge.
  vec3 aoc=ao/(1.-(1.-ao)*vec3(.50,.33,.27)*(1.-.45*orb)*(1.-.75*smoothstep(.05,.6,wet)*(1.-step(.5,part)))+1e-4*bounce);aoc=pow(aoc,vec3(1.12));
  dif+=ambient*mix(.35,1.2,n.y*.5+.5)*2.4*aoc;
  // Transmission des tissus fins : oreilles, ailes du nez, paupières.
  float back=clamp(dot(-n0,L)*.75+.25,0.,1.)*sh+.0;
  // Pavillon : 1,5 à 6 mm de peau et de cartilage. Le rouge traverse, le vert et le bleu sont mangés par le sang ; veinules visibles en contre-jour.
  float mm=mix(6.5,1.5,thin)*(1.+.35*(mot-.5));float vein=1.-.30*ear*smoothstep(.62,.90,1.-abs(2.*vn(st*vec2(95.,70.))-1.));
  vec3 pass=exp(-vec3(.26,.95,1.35)*mm)*vec3(1.35,.85,.62)*vein;
  vec3 behind=keyColor*back*.9+rimColor*veil*pow(clamp(dot(-n0,rimDir)*.5+.5,0.,1.),1.6)*.75;
  dif+=behind*pass*thin*mix(.10,.48*earGlow,smoothstep(.15,.8,ear))*mix(1.,.45,oral.w)*(1.-wet);

  // Double lobe spéculaire : film gras large, sébum serré.
  float nv=max(dot(n,V),.02),so=clamp(pow(nv+ao,2.)-1.+ao,0.,1.)*(1.-cav*.55);
  vec3 H=normalize(L+V);float vh=max(dot(V,H),0.),Fk=f0+(1.-f0)*pow(1.-vh,5.);float nls=max(dot(n,L),0.),nh=max(dot(n,H),0.);
  float w=keySize*.17,aA=min(1.,rough*rough*1.45+w),aB=min(1.,rough*rough*.5+w*.55);
  sh*=1.-.9*nostril;float spec=(D(nh,aA)*V_(nls,nv,aA)*.68+D(nh,aB)*V_(nls,nv,aB)*.32)*nls*sh;
  float glint=mix(.62,1.5,smoothstep(.25,.95,1.-cav+(mot-.5)*.6));
  vec3 sp=glint*keyColor*3.14159*spec*Fk*mix(1.15,2.1,oil*sebum);
  vec3 HR=normalize(rimDir+V);float nr=max(dot(n,rimDir),0.);
  sp+=rimColor*cave*(1.-lips*.8)*3.14159*D(max(dot(n,HR),0.),aA)*V_(nr,nv,aA)*nr*(f0+(1.-f0)*pow(1.-max(dot(V,HR),0.),5.))*ao;
  float Fe=f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.);
  sp+=studio(reflect(-V,n),rough,0.)*Fe*so*mix(.8,1.25,oil)*mix(.25,1.,veil);
  if(wet>.02&&part<.5)sp+=studio(reflect(-V,n),.12,.4)*.035*smoothstep(.75,1.,wet)*ao;
  sp*=1.-beardMore.w*min(1.,coat*1.3);dif*=1.-.85*nostril;dif*=socket;sp*=mix(vec3(1),socket,.8);
  // Film de salive : un second reflet net, posé sur la normale lisse.
  if(part>.5||wet>.02){float w5=part>.5?1.:smoothstep(.02,.98,wet);dif+=w5*keyColor*vec3(.075,.030,.026)*smoothstep(0.,.0004,mouthS.x*mouthS.y*3.)*sqrt(ao);float film=.045*oral.z*(part>.5?1.:smoothstep(.75,1.,wet));vec3 hs=normalize(L+V);sp+=studio(reflect(-V,normalize(mix(n,n0,.35))),part>2.5||part<.5?.30:part>1.4?.34:.24,.35)*film*(1.+4.*pow(1.-nv,4.))*ao*1.3;sp+=keyColor*sh*D(max(dot(normalize(mix(n,n0,.5)),hs),0.),.055)*film*.10*nls;dif*=mix(1.,mix(.35,1.,smoothstep(0.,.25,ao)),w5);sp*=mix(1.,smoothstep(0.,.12,ao),w5);}
  else if(lips>.02&&lipMat.z>.3){float film=.035*(lipMat.z-.3)*lips;sp+=studio(reflect(-V,normalize(mix(n,n0,.45))),.10,.8)*film*(1.+5.*pow(1.-nv,4.))*mix(sh,1.,.35)*so;}
  float flag=smoothstep(.115,.205,P.y);dif*=flag;sp*=flag;

  if(viewMode>.5){
    if(viewMode<1.5){alb=vec3(.46);sp*=.6;mask=.15;}
    else if(viewMode<2.5){float t=clamp(strain*3.2,-1.,1.);alb=t<0.?mix(vec3(.42),vec3(.85,.16,.05),-t):mix(vec3(.42),vec3(.04,.30,.80),t);sp*=.4;mask=0.;}
    else if(viewMode<3.5){alb=mix(vec3(.02,.05,.12),vec3(1.,.36,.12),pow(thin,1.5));dif=vec3(.5+.5*ao);sp*=0.;mask=0.;}
  }
  oDiffuse=vec4(clamp(dif,0.,12.),1.);oSpecular=vec4(min(sp,vec3(4.)),1.);oAlbedo=vec4(sqrt(clamp(alb,0.,1.)),1.-mask);
}`

const eyeShape=`
uniform float R;uniform vec4 lac,coin;uniform vec2 span;const float rc=.00958,oc=.0063;
float sq(float x){return x*x;}
float surface(float c){float s=oc*oc*(1.-c*c),q=rc*rc-s;float t=c>0.&&q>0.?oc*c+sqrt(q):0.;float k=.0007,h=max(0.,k-abs(R-t))/k;return max(R,t)+h*h*k*.25;}
// Conjonctive au-delà du globe, caroncule et repli semi-lunaire. Hauteur en mm, repère fixe de l'orbite.
// lac : commissure nasale (u,y), volume, regard horizontal.
float shell(float q){float M=R*1e3,m=M*M*.70139,h=sqrt(M*M-min(q,m)),d=h-.395*M;return h-d*(1.-exp(-max(q-m,0.)/(2.*h*d)));}
float bed(float u){return 3.6*smoothstep(9.5,16.,-u);}
float tissue(vec2 p){
  float d=p.x-lac.x,y=p.y-lac.y-.13*d;
  // coin : le repli est une réserve. Vers la tempe il se déroule, vers le nez il passe sous la caroncule, qui recule.
  float mou=1.-coin.x,at_=3.75+.9*coin.x-1.2*coin.y,cd=1.75+.18*coin.x-.22*coin.y,cy=-.12-.25*coin.z;
  float lobe1=(.95-.12*coin.y-.12*coin.x)*exp(-sq((d-cd)/(1.15+.12*coin.x))-sq((y-cy)/1.05)),fold1=.10*mou*(1.-.6*coin.y)*exp(-sq((d-at_-.14*y*y)/(.75+.3*coin.x))-sq(y/1.9));
  // Un seul creux, large et peu profond, au pied de la caroncule : pas de strie sur le blanc.
  float groove1=-.09*mou*exp(-sq((d-at_+.75-.13*y*y)/.55)-sq(y/1.8))-.05*exp(-sq((d-.62)/.3)-sq(y/.8));
  float lobe=.95*exp(-sq((d-1.75)/1.15)-sq((y+.12)/1.05)),fold=.24*exp(-sq((d-3.75-.16*y*y-.35*lac.w)/.36)-sq(y/1.9)),groove=-.22*exp(-sq((d-3.05-.14*y*y)/.38)-sq(y/1.7));
  return shell(dot(p,p))+bed(p.x)-.30-2.4*smoothstep(-1.6,1.4,p.x-span.y)-2.*smoothstep(.2,1.6,-d)+lac.z*mix(lobe+fold+groove,lobe1+fold1+groove1,coin.w);
}
`
export const eyeVS=head+`
layout(location=0) in vec2 grid;uniform mat4 view,proj,headM;uniform vec3 center;uniform mat3 gaze;uniform float side;`+eyeShape+`
out vec3 P,O,H;out float depth;
void main(){
  float th=grid.x*1.95,ph=grid.y*6.2831853;vec3 d=vec3(sin(th)*cos(ph),sin(th)*sin(ph),cos(th));
  O=d*surface(d.z);vec3 h=gaze*O*1000.;vec2 p=vec2(h.x*side,h.y);
  // Les bords du globe s'étalent sous les commissures, puis la conjonctive les prolonge.
  float r=length(p),w=smoothstep(10.2,14.2,r)*step(0.,h.z);p*=1.+.16*w;h.z=mix(h.z,sqrt(max(0.,sq(R*1e3)-dot(p,p))),w);h.xy=vec2(p.x*side,p.y);
  if(h.z>0.&&r<16.5){float a=h.z,b=tissue(p),k=max(0.,1.-abs(a-b));h.z=max(a,b)+k*k*.25-3.*smoothstep(-.5,1.2,p.x-span.y);}
  H=h;vec4 q=headM*vec4(center+h*.001,1.);P=q.xyz;q=view*q;depth=-q.z;gl_Position=proj*q;
}`
// Portage de l'œil de la V8 (nova.js, origin.js) : réfraction analytique, stroma en relief,
// limbe, sclère vascularisée, fenêtre à croisillon, ombre de la paupière et ménisque.
export const eyeFS=head+light+eyeShape+`
in vec3 P,O,H;in float depth;uniform mat4 headM;uniform mat3 gaze;uniform vec3 center;
uniform sampler2D iris,veinsMap,feed;uniform float feedGain;uniform vec2 lids[24];uniform float side,pupil,irisR,wetness,viewMode,blink;
uniform vec4 irisTint,tissueTone,white,gloss,band;
// tissueTone : chaud/froid, mélanine, saturation, relief · band : limbe, largeur, douceur, profondeur de chambre
// white : vaisseaux, clarté, chaleur · gloss : reflet, taille de fenêtre, larmes, caustique
float saturate1(float x){return clamp(x,0.,1.);}
float bell(float x){return exp(-x*x);}
float hash21(vec2 a){vec3 p=fract(vec3(a.xyx)*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float grain(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),f.x),f.y);}
vec2 rotate2(vec2 a,float v){float c=cos(v),b=sin(v);return mat2(c,b,-b,c)*a;}
// Bords libres et pentes, continues d'un échantillon à l'autre.
float at(int i){return mix(span.x,span.y,.5-.5*cos(3.14159265*float(i)/23.));}
vec4 lidAt(float x){
  float u=clamp((x*side-span.x)/(span.y-span.x),0.,1.),t=acos(1.-2.*u)*7.3211;int i=int(min(t,22.));float f=t-float(i);
  int p=max(i-1,0),q=min(i+2,23);vec2 a=lids[i],b=lids[i+1],s0=(b-lids[p])/(at(i+1)-at(p)),s1=(lids[q]-a)/(at(q)-at(i));
  return vec4(mix(a,b,clamp((x*side-at(i))/(at(i+1)-at(i)),0.,1.)),mix(s0,s1,f)*side);
}
`+apertureGLSL+`
// L'atlas radial réserve ses 31 % centraux à la pupille : les fibres s'étirent, le limbe reste fixe.
vec2 fiberUV(vec2 ir,float opening){
  float r=length(ir),u=saturate1((r-opening)/(1.-opening)),m=.31+.665*u+.085*(opening-.35)*sin(u*3.14159);
  vec2 uv=vec2(.495,.496)+rotate2(ir/max(r,.0001),side>0.?1.967+.037*ir.x:-.218)*(.49*m);return vec2(uv.x,1.-uv.y);
}
vec3 fibers(vec2 uv,float lod){return pow(max(textureLod(iris,uv,lod).rgb,0.),vec3(1./2.2));}
float stroma(vec2 uv,float lod){return dot(fibers(uv,lod),vec3(.43,.48,.09));}
vec3 irisColor(vec2 plane,vec2 slope,vec3 L,float aa){
  float radial=length(plane),lod=clamp(log2(aa*500.),0.,7.);vec3 hole=apertureField(plane,radial);vec2 t=plane-hole.yz;
  float opening=pupil,tr=length(t),warp=0.,lip=0.;
  if(aperture.y>0.){
    float reach=(1.-smoothstep(0.,.54,abs(hole.x)))*(1.-smoothstep(.88,1.,radial));
    opening=mix(pupil,clamp(tr-hole.x,-.4,.96),reach);warp=aperture.y*saturate1(aperture.x+length(pupilAxes.xy-1.)+length(pupilOffset));
    opening=mix(opening,min(.14,pupil),.47*warp*(1.-smoothstep(.64,.99,radial)));lip=warp*exp(-abs(hole.x)*16.);
  }
  // Parallaxe : le relief du stroma déplace la fibre le long du rayon réfracté.
  vec2 shift=slope*(.32*(stroma(fiberUV(t,opening),lod)-.32)*tissueTone.w/(irisR*1e3));
  vec2 uv=fiberUV(t+shift,opening),e=vec2(.0021,0.);
  vec2 grad=vec2(stroma(uv+e,lod)-stroma(uv-e,lod),-(stroma(uv+e.yx,lod)-stroma(uv-e.yx,lod)));
  vec3 pig=mix(fibers(uv,lod),fibers(fiberUV(t-.043*slope,opening),lod),.16*tissueTone.w);
  if(warp>0.){
    vec2 q=rotate2(t+shift,side>0.?1.64:-.53),pu=vec2(.495+side*(.285+.119*tanh(3.9*q.x)),1.-(.496+.47*q.y));
    float w=smoothstep(.03,.81,warp)*(1.-smoothstep(.11,.49,tr));pig=mix(pig,fibers(pu,lod),w);grad*=1.-.72*w;
  }
  float fiber=clamp(1.+tissueTone.w*dot(grad,rotate2(L.xy,side>0.?1.967:-.218))*1.65,.53,1.8);
  float r=length(plane+shift),c=1.-band.y,fe=max(.00001+aa*.5,band.y*band.z);
  float absorb=band.x*smoothstep(c-fe,c+fe,r),val=dot(pig,vec3(.32,.54,.14));
  pig=max(vec3(0.),mix(vec3(val),pig,tissueTone.z));
  pig=mix(pig,val*irisTint.rgb*1.9,irisTint.a*mix(.45,1.,smoothstep(.30,.72,r)));
  pig=mix(pig,val*(tissueTone.x<0.?vec3(.57,.98,1.23):vec3(1.14,.72,.44)),abs(tissueTone.x)*smoothstep(.35,.76,r));
  vec3 col=pow(max(pig,0.),vec3(2.15))*fiber*max(.35,.92-.69*gloss.w*dot(plane,L.xy))*(1.-absorb)*mix(.58,1.16,saturate1(L.z));
  col*=exp(-vec3(1.02,1.90,2.32)*tissueTone.y*(.82+.24*smoothstep(.42,.94,r)+.30*(.48-val)));
  col*=vec3(1.+.17*lip,1.-.11*lip,1.-.26*lip)*(1.-.59*lip*lip);
  float pe=max(.0075,.55*min(.14,fwidth(hole.x)))+.087*pupilEdge.y*aperture.y;
  return mix(vec3(.0026,.0019,.0015),col,smoothstep(.0035-pe,.0035+pe,hole.x));
}
// Fenêtre à croisillon, halo de la source, petite lampe froide et ciel. Fresnel compris.
vec3 window_(vec3 r,vec3 n,float rough,vec3 L){
  vec3 X=normalize(cross(vec3(0.,1.,0.),L));vec2 q=vec2(dot(r,X),dot(r,cross(L,X)))-vec2(side*.012,0.);
  vec2 d=abs(q)-vec2(.172,.116)*gloss.y;float b=max(d.x,d.y),front=smoothstep(.6,.9,dot(r,L));
  float pane=front*(1.-smoothstep(-rough,rough,b)),grid=smoothstep(.003,.017+rough,abs(q.x+.052*gloss.y));
  pane*=1.-smoothstep(.025,.146,q.y)*(.24+.69*grain(vec2((q.x+.51*q.y)*48.,side*1.41)));
  vec3 key=keyColor/max(keyColor.g,1e-4),env=key*pane*(5.+37.*grid)*(.9+.9*q.y)+key*vec3(1.,.86,.70)*front*(4.*bell(length(q)*4.3)+1.2*bell(length(q)*2.));
  vec2 w=r.xy-vec2(.72,.15);env+=vec3(.64,.79,1.)*smoothstep(.3,.55,r.z)*(16.*bell(length(w)*43.)+1.6*bell(length(w)*8.));
  env+=vec3(.27,.34,.45)*smoothstep(-.29,.5,r.y)*(1.-smoothstep(.25,.55,abs(r.x)));
  return env*(.025+.975*pow(1.-saturate1(dot(r,n)),5.));
}
void main(){
  mat3 h3=mat3(headM);vec3 V=transpose(h3)*normalize(eye-P),ray=-V,L=transpose(h3)*keyDir;mat3 M=gaze;
  vec2 hp=vec2(H.x*side,H.y);float mm=clamp(max(length(dFdx(H)),length(dFdy(H))),.002,1.);
  // --- cornée analytique, en mm dans le repère du globe
  vec3 o=transpose(M)*H,v=transpose(M)*ray,C=vec3(0.,0.,oc*1e3),dl=o-C;float cr=rc*1e3,along=dot(dl,v),disc=along*along+cr*cr-dot(dl,dl);
  vec3 hit=o-v*(along+sqrt(max(.0001,disc))),nc=normalize(hit-C);float I=irisR*1e3;
  float onCap=smoothstep(I+1.75,I+.35,length(o.xy))*step(0.,o.z)*smoothstep(0.,2.,disc);
  // --- normale de la conjonctive : gradient analytique du support
  vec2 e=vec2(.05,0.);float t0=tissue(hp);vec3 nt=normalize(vec3(-(tissue(hp+e)-t0)/e.x*side,-(tissue(hp+e.yx)-t0)/e.x,1.));
  float over=smoothstep(-.95,.75,t0-sqrt(max(0.,sq(R*1e3)-dot(hp,hp))))*step(0.,H.z);over=mix(over,1.,coin.w*smoothstep(3.,7.,-hp.x)*step(0.,H.z));
  vec3 ns=normalize(mix(normalize(H),nt,over)),n=normalize(mix(ns,M*nc,onCap*(1.-coin.w*smoothstep(3.,7.,-hp.x)*smoothstep(I-1.8,I+.25,length(o.xy)))));
  // --- iris réfracté
  vec3 rf=refract(v,nc,1./1.376);vec2 slope=rf.xy/min(-.18,rf.z);float apex=(oc+rc)*1e3;
  vec2 plane=(hit.xy+(apex-band.w-hit.z)*slope)/I;float rim=length(plane),aa=clamp(fwidth(rim),.0001,.14);
  vec3 col=irisColor(plane,slope,transpose(M)*L,aa);rim=mix(2.,rim,onCap);
  // --- sclère
  vec4 lid=lidAt(H.x);vec2 edge=max(vec2(0.),(lid.xy-H.y)*vec2(1.,-1.));float near=min(edge.x,edge.y);
  float t=clamp((hp.x-span.x)/(span.y-span.x)*2.-1.,-1.,1.),in_=hp.x-span.x,out_=span.y-hp.x,corner=1.-smoothstep(0.,2.4,min(in_,out_));
  vec3 lo=normalize(o);vec2 ang=vec2(atan(lo.x,max(-.87,lo.z)),asin(clamp(lo.y,-1.,1.))),vuv=.5+ang*vec2(.19*side,.28)+side*vec2(.014,.064);
  float bord=mix(rim,length(o.xy)/I,coin.w*step(0.,o.z)*smoothstep(3.,7.,-hp.x));if(o.z<0.)bord=2.;float exterior=smoothstep(.85,1.29,bord),blush=smoothstep(.34,1.,abs(t));
  float ves=mix(texture(veinsMap,vuv).r,textureLod(veinsMap,vuv,1.6).r,.3),vas=saturate1(white.x*ves*exterior*(.52+1.13*blush));
  vec3 scl=mix(vec3(.560,.566,.600),vec3(.59,.430,.405),blush*.80);scl*=mix(vec3(1.),vec3(.85,.25,.19),vas);
  scl*=white.y*vec3(1.+.25*white.z,1.-.1*white.z,1.-.23*white.z)*(.95+.10*grain(o.xy*.9));
  scl*=mix(vec3(.52,.57,.62),vec3(1.),smoothstep(.95,1.22,bord));
  // Caroncule et repli : chair humide, rose, vascularisée, à grain fin.
  float d=in_+.25*(grain(hp*3.)-.5),pl=(.9*coin.x-1.2*coin.y)*coin.w,fleshy=(1.-smoothstep(2.1+pl*.6-.5*coin.w,4.4+pl+.9*coin.w,d))*lac.z;fleshy=clamp(fleshy,0.,1.);
  vec3 pink=mix(vec3(.55,.27,.225),vec3(.60,.36,.32),smoothstep(1.2,4.,d))*(.86+.30*grain(hp*5.+3.));
  // Au fond des sillons le sang et l'ombre foncent la muqueuse ; le repli tendu pâlit et laisse voir la sclère.
  {float gy=hp.y-lac.y-.13*in_,a=3.75+.9*coin.x-1.2*coin.y,mou=1.-coin.x,s1=mou*bell((in_-a+.75-.13*gy*gy)/.6)*bell(gy/2.2);
  pink=mix(pink,vec3(.66,.47,.43),coin.w*coin.x*.7*smoothstep(2.6,3.6,in_));fleshy*=1.-.45*coin.w*coin.x*smoothstep(2.8,4.,in_);
  scl=mix(scl,pink,fleshy);scl*=mix(vec3(1.),vec3(.90,.80,.78),clamp(s1*coin.w*lac.z,0.,1.));}
  float cover=1.-smoothstep(.937,1.074,rim+.019*(grain(H.xy*6.)-.5));
  // --- ombre de la paupière, contact, puis ombre portée réelle
  vec2 north=normalize(vec2(-lid.z,1.));float ahead=max(0.,surface(o.z/length(o))*1e3-R*1e3);
  float gap=edge.x*max(.36,north.y),lit=smoothstep(-.44,1.,dot(north,L.xy)),stand=clamp(1.18-.24*onCap*ahead,.38,2.4),sf=stand*(.27+1.5*lit)/max(.76,L.z);
  float direct=.055+.945*exp(-(1.-smoothstep(-1.78,1.78,(gap-sf)/(.63+.64*stand)))*(.74+1.56*lit));
  float contact=(1.-.82*exp(-min(gap,edge.y)*2.4))*(1.-.44*sq(t));contact=mix(contact,max(contact,.62),fleshy);
  float sh=shadow(P,h3*n);sh=mix(sh,beam((shadowM*vec4(P,1.)).xy*.5+.5),.35);float vis=max(.01,contact*direct);
  // --- lumière diffuse de la sclère, puis iris éclairé par la même clé
  float nl=saturate1(dot(n,L)*.65+.35);vec3 F=transpose(h3)*normalize(vec3(.86,.12,.5));float fl=saturate1(dot(n,F)*.5+.5);
  vec3 sky=(fillColor*fl*fl+ambient*mix(.6,1.2,n.y*.5+.5)*2.6)*contact,dif=keyColor*nl*vis*mix(vec3(sh),vec3(sqrt(sh),sh,sh),.15)+sky+rimColor*saturate1(dot(h3*n,rimDir))*contact;
  dif+=vec3(.024,.006,.003)*keyColor*(1.-direct)*contact*sh*exterior;
  col*=keyColor*sh*vis*mix(vis,1.,.55)*1.30+(ambient*3.2+fillColor*.8)*contact;
  // --- reflets et film lacrymal
  float zone=onCap;vec3 bump=vec3(grain(o.xy*2.3)-.5,grain(o.xy*2.3+9.)-.5,0.)*.10*(1.-zone);
  vec3 N=normalize(n+bump),r_=reflect(ray,N);float rough=.021+.012*(1.-wetness)+.030*(1.-zone)+min(.05,mm*.12);
  float seen=smoothstep(0.,1.9,edge.x)*smoothstep(.05,.46,near)*mix(1.,.55,fleshy);
  float power=keyColor.g*mix(.25,1.,sh);
  vec3 sp=window_(r_,N,rough,L)*seen*mix(.10,1.,zone)*gloss.x*power;
  // La personne d'en face : la cornée est un miroir bombé, l'image tient dans la pupille et déborde un peu sur l'iris.
  if(feedGain>0.){
    vec3 D=normalize(transpose(h3)*(eye-(headM*vec4(center,1.)).xyz)),A=normalize(cross(vec3(0.,1.,0.),D));float f=dot(r_,D);
    vec2 q=vec2(dot(r_,A),dot(r_,cross(D,A)))/max(f,.05)/vec2(.80,.60),e2=smoothstep(vec2(1.),vec2(.72),abs(q));
    vec3 you=texture(feed,q*.5+.5).rgb;you*=you;you=mix(vec3(dot(you,vec3(.25,.65,.10))),you,.62)*vec3(.90,.98,1.10);
    sp+=you*feedGain*.20*mix(1.,.45,smoothstep(.08,.35,mm))*step(.05,f)*e2.x*e2.y*mix(.22,1.,1.-smoothstep(pupil-.02,pupil+.10,rim))*zone*seen;
  }
  float trail=grain(vec2(H.x*1.1,side*11.)),speck=grain(vec2(H.x*14.+side,2.7*edge.y)),shine=.35+.55*bell((t+.61*L.x*side)/.45)+.23*bell((t-.83)/.18),am=.62+.49*wetness;
  float men=bell((edge.y-am*(.125+.045*trail))/(.034*am+mm*.42));
  float line=(.03+pow(trail,2.)*(.30+.65*speck))*men*shine*mix(1.,.35,fleshy)+.014*bell(edge.x/.12);
  float pool=.07*corner*bell((edge.y-.16*am)/(.046*am+.62*mm))*sq(.22+.89*speck);
  // Perles spéculaires sur la caroncule.
  float g=pow(saturate1(dot(normalize(ns+vec3(grain(hp*7.)-.5,grain(hp*7.+5.)-.5,0.)*.24),normalize(L+V))),46.);
  sp+=vec3(1.,.93,.84)*gloss.z*power*((line+pool)*smoothstep(.11,.72,edge.x)+fleshy*g*.08*smoothstep(.03,.38,near));
  // Liseré conjonctival chaud au contact des bords et des commissures.
  float wet=bell((edge.y-.2)/.23)*smoothstep(0.,.42,edge.x);scl=mix(scl,vec3(.50,.25,.21),wet*.55);
  float tip=.62*exp(-3.2*near)*corner;scl=mix(scl,vec3(.40,.165,.135),tip);cover*=1.-tip;
  // À la pointe, la muqueuse rejoint la peau : même teinte, même lumière, donc pas de coupe visible.
  float melt=1.-smoothstep(.05,1.05+1.3*clamp(-lac.x-15.9,0.,1.6),in_);scl=mix(scl,vec3(.60,.335,.27),melt*.9);dif=mix(dif,max(dif,keyColor*nl*mix(vis,1.,.7)*sh+sky),melt);sp*=1.-.8*melt;
  // Estompe du coin : sous la paupière haute la muqueuse s'assombrit et se réchauffe peu à peu, elle rejoint la peau sans coupe.
  float nez=1.-smoothstep(4.,10.,in_),fondu=nez*coin.w*exp(-sq(edge.x/.42));scl=mix(scl,vec3(.42,.215,.165),fondu*.72);dif*=1.-.42*nez*coin.w*exp(-edge.x/.75);sp*=1.-.8*fondu;
  if(viewMode>.5&&viewMode<3.5){scl=vec3(.5);col=mix(vec3(.10),vec3(.32),smoothstep(pupil-.02,pupil+.02,rim));sp*=.3;}
  oDiffuse=vec4(clamp(dif,0.,12.)*(1.-cover),1.);oSpecular=vec4(clamp(sp+col*cover,0.,8.),1.);oAlbedo=vec4(sqrt(clamp(scl,0.,1.)),.55);
}`

export const strandVS=head+fetchVertex+`
layout(location=0) in vec2 corner;layout(location=1) in uvec3 ids;layout(location=2) in vec4 a;layout(location=3) in vec3 dir;layout(location=4) in vec3 bend;layout(location=5) in vec2 b;
uniform vec3 eye;uniform vec2 screen;uniform float lengthGain,widthGain,sway,kind,casting,R;uniform vec4 follow;uniform vec2 turn;uniform vec3 keyDir,socketL,socketR;
out vec3 P,T;out float t,rnd,cover,ex,depth;
void main(){
  vec3 A=vertexAt(ids.x).xyz,B=vertexAt(ids.y).xyz,C=vertexAt(ids.z).xyz;
  vec3 X=normalize(B-A),Z=normalize(cross(X,C-A)),Y=cross(Z,X);mat3 F=mat3(X,Y,Z);
  vec3 root=A+(B-A)*a.x+(C-A)*a.y;t=corner.x;rnd=b.x;float L=a.z*lengthGain;
  vec3 d=F*dir,k=F*bend;bool left=root.x>0.;float emerge=1.;
  // Cils : orientés dans le repère de la tête, ils pivotent autour de leur racine avec la fermeture et le regard (V8).
  if(kind>3.5){
    d=dir;k=bend;vec2 q=(left?follow.xz:follow.yw)*(.86+.28*rnd);k*=1.-.55*smoothstep(-.15,-.8,q.x);k.y*=1.+sway;float cs=cos(q.x),sn=sin(q.x),cy=cos(q.y),sy=sin(q.y);
    mat3 M=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy)*mat3(1.,0.,0.,0.,cs,-sn,0.,sn,cs);d=M*d;k=M*k;
    emerge=1.-.84*(left?turn.x:turn.y)*(1.-smoothstep(.08,.47,t));
  }else k*=1.+sway;vec3 p=root-Z*.0002+(d*t+k*t*t)*L;vec3 tan_=normalize(d+2.*k*t);
  float soft=0.;
  if(casting>.5){
    // Ombre portée : la même fibre, projetée le long de la lumière sur la peau (sourcils) ou sur le globe (cils).
    vec3 l=normalize(transpose(mat3(headM))*keyDir);
    if(casting<1.5){float h=max(0.,dot(p-root,Z));p+=-l*min(h/max(dot(l,Z),.3),.003)+Z*.00016;soft=.00020+h*.45;emerge*=.72;}
    else{
      vec3 o=p-(left?socketL:socketR);float r=R+.0002,b1=dot(o,l),h=b1*b1-dot(o,o)+r*r;
      float s=b1-sqrt(max(h,0.));if(h<=0.||s<0.)emerge=0.;p-=l*s;soft=.00034+s*.10;emerge*=.50*smoothstep(0.,.25,t)*(1.-smoothstep(.0135,.0165,length((p-(left?socketL:socketR)).xy)));
    }
    tan_=normalize(tan_-l*dot(tan_,l));
  }
  p=mix(p,(headM*vec4(p,1.)).xyz,b.y);T=normalize(mix(tan_,mat3(headM)*tan_,b.y));
  vec4 q=view*vec4(p,1.);depth=-q.z;float px=2.*depth/(proj[1][1]*screen.y);
  float w=a.w*widthGain*(kind>2.5&&kind<3.5?.30*(1.-t)+3.*t*(1.-t):1.-.86*t*t),W=max(w,px*1.7)+soft;cover=w/W*emerge*(casting>.5?2.2:kind>.5&&kind<1.5?1.7:1.);if(casting>1.5)p+=normalize(eye-(headM*vec4(p,1.)).xyz)*.0017;else if(kind>.5&&kind<1.5)p+=normalize(eye-p)*(casting>.5?.0009:.0013);else if(kind>3.5&&casting<.5)p+=normalize(eye-p)*.0019;ex=corner.y;
  vec3 S=normalize(cross(T,eye-p));p+=S*corner.y*W*.5;P=p;gl_Position=proj*view*vec4(p,1.);
}`
export const strandFS=head+light+`
in vec3 P,T;in float t,rnd,cover,ex,depth;uniform vec3 hairColor;uniform float opacity,kind,casting,grey,pre;
void main(){
  if(casting>.5){float e=1.-ex*ex,al=clamp(cover*e*e,0.,.8);vec3 hue=casting>1.5?vec3(.0,.016,.022):vec3(.0,.046,.052);oDiffuse=vec4(hue*al*keyColor*(casting>1.5?1.:shadow(P,normalize(T+keyDir))),al);oSpecular=vec4(0,0,0,al*(casting>1.5?1.:.8));oAlbedo=vec4(0);return;}
  vec3 V=normalize(eye-P),L=keyDir,H=normalize(L+V);vec3 tt=normalize(T);
  float tl=dot(tt,L),th=dot(tt,H),s=sqrt(max(0.,1.-tl*tl));float sh=mix(.35,1.,shadow(P,normalize(L+V)*.6));
  vec3 c=mix(hairColor*mix(.72,1.35,rnd),vec3(.31,.275,.24)*mix(.6,1.2,fract(rnd*7.3)),step(fract(rnd*31.7),grey));if(kind>.5&&kind<1.5)c*=mix(.38,1.2,t);
  vec3 r=c*(keyColor*s*sh*.62+fillColor*.35+rimColor*.55*sqrt(max(0.,1.-pow(dot(tt,rimDir),2.)))+ambient*2.1);
  float th2=dot(tt,normalize(rimDir+V));
  r+=(keyColor*sh*pow(max(0.,1.-th*th),70.)*.035+rimColor*pow(max(0.,1.-th2*th2),30.)*.05)*(.35+c*2.);
  if(kind>1.5&&kind<2.5)r+=(rimColor*.10+keyColor*.03*sh);
  float al=cover*opacity*(1.-.4*t)*smoothstep(1.,.25,abs(ex))*1.25;if(pre>.5&&al*2.2<fract(rnd*61.7))discard;
  oDiffuse=vec4(0,0,0,al);oSpecular=vec4(r*al,al);oAlbedo=vec4(0,0,0,al);
}`

// Chevelure, à la façon des jeux : des rubans texturés (une mèche chacun) posés en couches le long
// des guides, puis quelques cheveux libres pour casser la silhouette.
const guided=`
uniform sampler2D guides,shadowDepth;uniform mat4 view,proj,headM,lagM,shadowM;uniform vec3 eye,keyDir,centre;uniform vec2 screen;uniform vec4 spot;
uniform float parents,casting,time,wind,flexGain,tiles;uniform vec4 curl,card; // curl : longueur d'onde, amplitude, mèche, frisottis · card : demi-largeur, serrage des pointes, largeur d'un cheveu, opacité des cheveux libres
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
vec4 node(int i,int k){return texelFetch(guides,ivec2((i/2048)*32+k,i%2048),0);}
vec3 path(int i,float u,out vec3 d){
  float x=clamp(u,0.,.9999)*30.;int k=int(x);float f=x-float(k);
  vec3 b=node(i,k).xyz,c=node(i,k+1).xyz,a=k>0?node(i,k-1).xyz:2.*b-c,e=k<29?node(i,k+2).xyz:2.*c-b;
  d=.5*((c-a)+2.*(2.*a-5.*b+4.*c-e)*f+3.*(3.*b-a-3.*c+e)*f*f);
  return .5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-e)*f*f+(3.*b-a-3.*c+e)*f*f*f);
}
// Boucles et ondulations : la mèche entière s'enroule autour de son guide. radial : dehors de la spire.
vec3 coil(inout vec3 tan_,vec3 A,vec3 B,vec4 info,float s,float jitter,out vec3 radial,out float tight){
  radial=B;tight=0.;if(curl.y<=0.)return vec3(0);
  tight=smoothstep(.13,.20,curl.y/curl.x);float w=6.2832/curl.x*(1.+(info.y-.5)*mix(.03,.22,tight)),f=s*w+info.z+jitter,amp=curl.y*smoothstep(0.,mix(.09,.035,tight),s)*(.75+.5*info.y),k=mix(.25,1.,tight);
  radial=A*cos(f)+B*sin(f);tan_=normalize(tan_+amp*w*(-A*sin(f)+B*cos(f)*k));return amp*(A*cos(f)+B*sin(f)*k);
}
vec3 carry(vec3 p,float s,float r){
  float flex=smoothstep(.015,.30,s)*flexGain;vec3 g=vec3(sin(time*1.7+p.x*14.+p.y*9.),.25*sin(time*2.3+p.x*20.),sin(time*1.3+p.y*11.+1.7))+vec3(.7,.1,-.3);
  return mix((headM*vec4(p,1.)).xyz,(lagM*vec4(p,1.)).xyz,flex)+g*wind*.022*flex*(.7+.6*r);
}
// Lumière filtrée par l'épaisseur de cheveux, calculée au sommet : elle varie doucement, sans grain.
uniform float blunt;
float beamAt(vec2 q){if(spot.z<=0.)return 1.;vec2 e=(q-spot.xy)/vec2(spot.z,spot.w);float r=length(vec2(e.x*e.x,e.y)),b=1.-smoothstep(.62,1.12,r);return b*b;}
float lit(vec3 p){
  vec3 q=(shadowM*vec4(p,1.)).xyz*.5+.5;float m=0.;
  for(int i=0;i<5;i++){vec2 o=i<1?vec2(0):vec2(i<3?1.:-1.,i%2<1?1.:-1.)*.0095;m+=exp(-max(0.,q.z-textureLod(shadowDepth,q.xy+o,0.).r-.004)*.6*85.);}
  return beamAt(q.xy)*(.05+.95*m/5.);
}
`
export const cardVS=head+`
layout(location=0) in vec2 corner;
`+guided+`
out vec3 P,T,S,N;out vec2 uv;out float arc,lamp,buried,tone,side,tail,front,brief;
void main(){
  int i=gl_InstanceID;vec4 info=node(i,31);float L=info.x,r1=h1(float(i)+1.),r2=h1(float(i)+1.37),r3=h1(float(i)+1.71),t=corner.x,s=t*L;
  vec3 d;vec3 p=path(i,t,d);vec3 tan_=normalize(d+1e-7),out_=normalize(p-vec3(0.,min(p.y,.315),.022)),A=normalize(cross(tan_,out_+vec3(.013,.007,.019))),B=cross(A,tan_),radial;float tight;
  p+=coil(tan_,A,B,info,s,0.,radial,tight);
  // Dressée, la mèche n'a plus de surface à épouser : elle s'oriente au hasard et comble les vides.
  float stand=smoothstep(.55,.95,dot(normalize(d+1e-7),out_));
  // La mèche épouse la surface ; un léger pivot aléatoire évite l'effet de tuiles.
  vec3 face=normalize(mix(B,radial,tight*.8)+A*(r2-.5)*mix(.22,4.,stand)),X=normalize(cross(tan_,face)+1e-6);
  // La mèche part un peu en deçà de sa racine : la raie se referme.
  float seam=step(node(i,0).w,-.5);front=smoothstep(.374,.356,node(i,0).y)*(1.-seam); // au bord de la raie, la mèche est pleine dès la racine
  float lengthy=smoothstep(.08,.20,L)*(1.-tight);
  p-=tan_*(.004+.004*front+(.003+.006*r2)*lengthy)*(1.-smoothstep(0.,.03,s))*smoothstep(.02,.06,L);
  p=carry(p,s,r1);T=normalize(mat3(headM)*tan_);X=normalize(mat3(headM)*X);vec3 F=normalize(cross(X,T));
  float w=card.x*mix(1.,.42,max(0.,node(i,0).w))*mix(.75,1.3,r3)*mix(1.,card.y,smoothstep(.30,1.,t))*mix(1.,mix(.10,.30,smoothstep(.6,.9,blunt)),smoothstep(blunt-.25,1.,t))*smoothstep(-.012,.012,s)*mix(1.,mix(mix(.22,.6,seam),1.,smoothstep(0.,.035,s)),lengthy);
  // Vu par la tranche, un ruban disparaîtrait : il se tourne un peu vers la caméra.
  vec3 V=normalize((casting>.5?p+keyDir:eye)-p),Y=normalize(cross(T,V)+1e-6);Y*=dot(Y,X)<0.?-1.:1.;X=normalize(mix(X,Y,.10+.65*pow(1.-abs(dot(F,V)),2.)));
  p+=X*corner.y*w-normalize(cross(X,T))*corner.y*corner.y*w*.22*sign(dot(cross(X,T),mat3(headM)*out_)+1e-6);
  N=normalize(mat3(headM)*mix(out_,face,.15+.25*tight));S=X;side=corner.y;arc=s;tone=info.y;buried=mix(mix(.84,.66,smoothstep(.05,.16,L)),1.,smoothstep(0.,.8,info.w));tail=t;
  float n=curl.y/curl.x>.16?5.+floor(r1*3.):floor(r1*5.);uv=vec2((n+(corner.y*(r2<.5?-1.:1.)*.5+.5))/8.,t);
  // Courte, la mèche se courbe vite : le reflet suit sa direction d'ensemble, sinon il s'allume par écailles.
  brief=1.-smoothstep(.10,.24,L);T=normalize(mix(T,normalize(mat3(headM)*(node(i,24).xyz-node(i,3).xyz)+1e-6),.8*brief));
  P=p;lamp=casting>.5?1.:lit(p+N*.002);gl_Position=proj*view*vec4(p,1.);
}`
const cardAlpha=`
uniform sampler2D cards;uniform float blunt;
// Les niveaux réduits de la texture perdent de la matière : on la rend à distance.
in float front;
float body(vec4 c,vec2 uv,float arc,float tail){vec2 px=fwidth(uv*vec2(1024.));float lod=max(0.,log2(max(px.x,1e-3)));return clamp(c.r*(1.+.30*lod),0.,1.)*smoothstep(-.002,.004+.008*front,arc-(.004+.020*front)*clamp(c.g*1.6-.3,0.,1.))*(1.-smoothstep(-.12,.02,tail-mix(blunt,1.,clamp(c.g*1.3-.15,0.,1.))));}
`
export const cardDepthFS=head+`in vec2 uv;in float arc,tail;`+cardAlpha+`void main(){if(body(texture(cards,uv),uv,arc,tail)<.42)discard;}`
const fibre=`
uniform vec3 hairColor,tipColor;uniform float grey,gloss;
vec3 pigment(float id,float t){vec3 c=mix(hairColor,tipColor,smoothstep(.25,1.,t));float g=clamp(grey+(id-.5)*3.2*grey*(1.-grey),0.,1.);return mix(c*mix(.74,1.28,id),vec3(.36,.355,.345),g);}
// Deux reflets (Marschner) : la surface, neutre ; l'intérieur de la fibre, coloré et plus large. Le contre-jour traverse les pointes.
vec3 strandLight(vec3 c,vec3 X,vec3 N,vec3 V,float sh,float ao,float shift,float gloss){
  vec3 L=keyDir;float wrap=clamp(dot(N,L)*.62+.38,0.,1.),tl=dot(X,L),sl=sqrt(max(0.,1.-tl*tl)),tr=dot(X,rimDir),sr=sqrt(max(0.,1.-tr*tr)),back=smoothstep(-.40,.50,dot(N,rimDir))*ao;
  vec3 r=c*(keyColor*mix(1.,sl,.7)*sh*wrap*.66+fillColor*(.5+.5*dot(N,normalize(vec3(.86,.12,.5))))*ao*1.1+rimColor*sr*back*.38+ambient*2.4*ao*(.6+.4*N.y));
  vec3 X1=normalize(X-N*(.09+shift)),X2=normalize(X+N*(.12-shift)),H=normalize(L+V),Hr=normalize(rimDir+V);
  float a1=dot(X1,H),a2=dot(X2,H),b1=dot(X1,Hr),b2=dot(X2,Hr);vec3 tint=pow(c,vec3(.72))*1.7;
  r+=keyColor*sh*wrap*ao*gloss*(.020*pow(max(0.,1.-a1*a1),90.)+tint*.21*pow(max(0.,1.-a2*a2),34.));
  r+=rimColor*back*gloss*(.009*pow(max(0.,1.-b1*b1),70.)+tint*.060*pow(max(0.,1.-b2*b2),18.));
  return max(r+c*rimColor*pow(clamp(dot(-V,rimDir),0.,1.),5.)*.8*back,0.);
}
`
export const cardFS=head+light+fibre+cardAlpha+`
in vec3 P,T,S,N;in vec2 uv;in float arc,lamp,buried,tone,side,tail,brief;uniform float soft,under;
void main(){
  vec4 k=texture(cards,uv,-1.3);float a=body(k,uv,arc,tail);
  // Vers la pointe, la mèche se défait en cheveux fins et transparents ; sans quoi chaque bout dessine une écaille.
  float end=smoothstep(mix(.35,.70,smoothstep(.35,.9,blunt)),1.,tail),fil=.5+.5*sin(side*23.+tone*40.+k.g*5.);a*=1.-end*(.45+.55*fil);
  // Passe 1 : le cœur des mèches, opaque, bords lissés par le MSAA. Passe 2 : la frange douce, fondue par-dessus.
  float al=soft>.5?a*.85:clamp((a-.55)/max(fwidth(a),.08)+.5,0.,1.);if(al<.02)discard;
  vec3 V=normalize(eye-P),X=normalize(T+S*(k.a-.5)*.55),n=normalize(N+S*side*.28);
  float ao=buried*mix(.16,1.12,smoothstep(.12,.85,k.b))*mix(.82,1.,smoothstep(0.,.03,arc))*(1.-.30*end);
  // Vue dans son axe, une mèche courte ne renvoie presque plus de reflet : ses voisines le masquent.
  float lean=smoothstep(.25,.80,abs(dot(normalize(T),V)))*brief;
  vec3 r=strandLight(pigment(clamp((k.g-.5)*1.15+.5+(tone-.5)*.08,0.,1.),tail),X,n,V,lamp,ao,(tone-.5)*.03+(k.g-.5)*.10,gloss*(1.-.65*lean));
  r*=smoothstep(.05,.20,P.y)*under;oDiffuse=vec4(0,0,0,al);oSpecular=vec4(r*(soft>.5?al:1.),al);oAlbedo=vec4(0,0,0,al);
}`
export const wispVS=head+`
layout(location=0) in vec2 corner;
`+guided+`
uniform float loose;out vec3 P,T,N;out float t,rnd,cover,ex,lamp,deep,lock;
void main(){
  int i=gl_InstanceID%int(parents);float id=float(gl_InstanceID)+1.,r1=h1(id),r2=h1(id+.37),r3=h1(id+.71);vec4 info=node(i,31);float L=info.x;t=corner.x;float u=t*mix(.75,1.,r3),s=u*L;rnd=r1;
  vec3 d;vec3 p=path(i,u,d);vec3 tan_=normalize(d+1e-7),out_=normalize(p-vec3(0.,min(p.y,.315),.022)),A=normalize(cross(tan_,out_)+1e-6),B=cross(A,tan_),radial;float tight;
  p+=coil(tan_,A,B,info,s,(r1-.5)*1.2,radial,tight);
  // Un cheveu libre s'écarte peu à peu de la mèche, vers l'extérieur.
  // La plupart restent dans leur mèche, étalés sur sa largeur et son épaisseur : ce sont eux qu'on voit.
  bool free=float(gl_InstanceID)<loose;deep=free?1.:r3;lock=h1(float(i)+7.3);
  if(!free){
    float gather=mix(1.,card.y,smoothstep(.2,1.,t)),k=(r2-.5)*2.;
    p+=A*card.x*1.9*k*gather*(.6+.4*smoothstep(0.,.03,s))+B*(.0003+mix(.0016,.0042,smoothstep(.12,.3,L))*r3)*smoothstep(0.,.015,s);
    p-=tan_*(.003+.007*r1)*(1.-smoothstep(0.,.03,s))*smoothstep(.12,.25,L);
    p+=(A*sin(s*(26.+40.*r1)+r2*40.)+B*sin(s*(22.+30.*r2)+r1*40.))*.0011*(.3+curl.w)*smoothstep(0.,.05,s);
  }
  float away=smoothstep(.0,.12,s)*(.4+curl.w);if(free)p+=A*(r2-.5)*(.007*smoothstep(-.001,.002,s)+.007*smoothstep(0.,.02,s))+(A*(r1-.5)*.014+B*r3*.007)*away+away*.0016*(A*sin(s*(40.+70.*r2)+r1*40.)+B*sin(s*(35.+60.*r3)+r2*40.));
  float brief=1.-smoothstep(.10,.24,L);tan_=normalize(mix(tan_,normalize(node(i,24).xyz-node(i,3).xyz+1e-6),.6*brief)+A*(r1-.5)*.16);
  p=carry(p,s,r1);T=normalize(mat3(headM)*tan_);N=normalize(mat3(headM)*out_);
  vec4 q=view*vec4(p,1.);float px=-2.*q.z/(proj[1][1]*screen.y),w=card.z*(1.-.7*t),W=max(w,px*1.3);cover=w/W*smoothstep(0.,mix(.012,.003,free?0.:smoothstep(.12,.25,L)),s)*(1.-smoothstep(.6,1.,t));ex=corner.y;
  p+=normalize(cross(T,eye-p)+1e-6)*corner.y*W*.5;P=p;lamp=lit(p+N*.002);gl_Position=proj*view*vec4(p,1.);
}`
export const wispFS=head+light+fibre+`
in vec3 P,T,N;in float t,rnd,cover,ex,lamp,deep,lock;uniform vec4 card;
void main(){
  float al=clamp(cover*card.w,0.,.8)*max(0.,1.-ex*ex);vec3 r=strandLight(pigment(rnd,t)*mix(.88,1.62,lock)*mix(.85,1.15,smoothstep(0.,.7,t)),normalize(T),normalize(N),normalize(eye-P),lamp,mix(.36,1.35,deep*deep),(rnd-.5)*.10,gloss*mix(.35,1.,deep))*smoothstep(.05,.20,P.y);r=min(r,vec3(1.5)); // aucun cheveu isolé ne doit éblouir
 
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
  if(m<.02||texture(depthT,uv).r>=1.){o=vec4(c,1.);return;}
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
  vec2 q=uv-vec2(.5,.55);if(d>=1.)c+=back*exp(-dot(q,q)*5.)*(1.-a.a);
  float z=near*far/(far-d*(far-near));if(d>=1.)z=focus*1.8;
  // Les cheveux fins n'écrivent pas de profondeur : leur couverture les sépare du fond, sinon le contour s'y dissout.
  float coc=clamp((z-focus)/z*aperture,-1.,1.);if(d>=1.)coc*=1.-.92*smoothstep(.02,.22,a.a);
  o=vec4(c,coc);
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
