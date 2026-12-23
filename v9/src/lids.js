// Dessin de la fente palpébrale, appliqué au maillage fin après l'expression.
// Les réglages déplacent les bords libres réels : une paupière close le reste, quel que soit le dessin.
// Repère de travail : millimètres autour du centre du globe, u > 0 vers la tempe.
export const lidDefaults={width:0,tilt:0,upperArc:0,lowerArc:0,peak:0,nasalTaper:0,temporalTaper:0,caruncle:1,full:.35,round:1}
const clamp=(x,a=0,b=1)=>x>b?b:x>a?x:a,step=(a,b,x)=>{x=(x-a)/(b-a);return x>=1?1:x>0?x*x*(3-2*x):0}

/** Support de la conjonctive : le globe, prolongé sans cassure sous les commissures (V5.15). */
export function shell(R,q){
  const limit=R*R*.70139;if(q<=limit)return Math.sqrt(R*R-q)
  const shoulder=Math.sqrt(R*R-limit),drop=shoulder-.395*R
  return shoulder-drop*(1-Math.exp(-(q-limit)/(2*shoulder*drop)))
}
/** Lit nasal : le canthus interne repose sur l'os du nez, il ne plonge pas avec le globe. Même loi dans le shader de l'œil. */
export const bed=u=>3.6*step(9.5,16,-u)
const N=24
// Abscisses resserrées aux deux commissures, où la courbure se concentre.
export const spread=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(Math.PI*i/(N-1)))
const taper=x=>x>=1?1:Math.sqrt(Math.max(0,x*(2-x)))
/** Bords cibles à partir des bords bruts : largeur, inclinaison, arcs, amandes. */
export function design(raw,p){
  const {table:m,x0,x1}=raw,out=new Float32Array(N*2),U=new Float32Array(N)
  const L=x1-x0,gap=i=>m[i*2]-m[i*2+1],yn=(m[0]+m[1])/2,yt=(m[N*2-2]+m[N*2-1])/2
  const nasal=5.7+p.width*2.2,ajar=clamp(Math.max(...Array.from({length:N},(_,i)=>gap(i)))/7),
    // Étirer la commissure vers la tempe plisse la peau qui la borde : presque rien au repos, rien paupière close.
    temporal=.4*ajar+p.width*2*(.3+.7*ajar),tilt=(3.6+p.tilt*5)*Math.PI/180
  for(let i=0;i<N;i++){
    const t=spread[i],u=x0+L*t,a=step(-3,x0,u),b=step(3,x1,u)
    // La commissure nasale s'étire vers le lac lacrymal, bien plus que la temporale.
    const v=u-nasal*clamp((u+1)/(x0+1))**2.3-0+temporal*b*b
    const chord=clamp(yn+(yt-yn)*t,m[i*2+1],m[i*2]),up=m[i*2]-chord,lo=m[i*2+1]-chord
    // Les bords bruts finissent en ellipse. Ce facteur en fait une amande, avec un lac nasal arrondi.
    const kn=Math.max(.13-.08*p.nasalTaper,taper(t/(.24+.12*p.nasalTaper))),kt=taper((1-t)/(.30+.2*p.temporalTaper))
    const k=kn*kt,s=Math.sin(Math.PI*t),skew=1+p.peak*.30*(.5-t)*2*s
    const open=clamp(gap(i)/4)
    out[i*2]=chord+up*k*(1+.24*p.upperArc*s)*skew-m[i*2]
    out[i*2+1]=chord+lo*k*(.93+.30*p.lowerArc*s)-m[i*2+1]
    // Inclinaison de l'axe : la tempe monte, le coin nasal reste en place.
    const lift=Math.tan(tilt)*(v-x0*.72)*(.35+.65*open)*(1-.35*b)
    out[i*2]+=lift;out[i*2+1]+=lift
    U[i]=v-u
  }
  if(p.round)arch(out,U,m,x0,L,p)
  return {dy:out,dx:U,x0,x1,raw:m}
}
/**
 * Profil de l'arc, obtenu en intégrant deux fois sa courbure. Elle reste positive et continue : aucun réglage
 * ne peut créer de coude ni de creux. Vers le nez elle s'éteint, et la ligne file droit dans la commissure.
 */
const VN=128,V_=new Float32Array(VN+1)
function vault(p){
  const a=.24+.42*p.nasalTaper,b=.05+.40*p.temporalTaper
  let slope=0,y=0;V_[0]=0
  for(let n=0;n<VN;n++){
    const t=(n+.5)/VN,q=2*t-1
    y+=slope/VN;V_[n+1]=y
    slope-=step(-.10,a,t)*step(-b,b,1-t)*(1+Math.max(-.8,1.5+1.5*p.upperArc)*q*q)*Math.exp(-(.10+1.5*p.peak)*q)/VN
  }
  for(let n=0;n<=VN;n++)V_[n]-=y*n/VN
  return V_
}
/**
 * Voûte de la paupière haute : un seul arc de coin à coin, dont la courbure varie sans rupture. Les bords
 * mesurés sont une suite de droites et de coudes ; seules leur hauteur sur la pupille et leurs coins restent.
 * Une cassure ne peut venir que d'un réglage de graisse ou de pli, jamais du bord lui-même.
 */
function arch(out,U,m,x0,L,p){
  const X=i=>x0+L*spread[i]+U[i],Y=i=>m[i*2]+out[i*2],a=X(0),w=X(N-1)-a,y0=Y(0),y1=Y(N-1)
  const V=vault(p),form=t=>{const f=clamp(t)*VN,n=Math.min(VN-1,f|0);return V[n]+(V[n+1]-V[n])*(f-n)}
  let k=1;while(k<N-2&&X(k)<0)k++
  const g=clamp(-X(k-1)/(X(k)-X(k-1))),t0=-a/w,high=Y(k-1)*(1-g)+Y(k)*g-(y0+(y1-y0)*t0)
  if(high<=0)return
  const mix=Math.min(1,p.round)*step(0,3,high)
  for(let i=1;i<N-1;i++){
    // L'arête visible est l'épaisseur de la paupière, qui passe sous le bord devant la cornée : c'est elle qui doit être lisse.
    const t=(X(i)-a)/w,goal=y0+(y1-y0)*t+high*form(t)/form(t0)+.36*(Math.exp(-(((X(i)-1.2)/6.2)**2))-1)*Math.min(1,6*t*(1-t))
    // Jamais sous le bord inférieur : une paupière presque close reste close.
    out[i*2]+=(Math.max(goal,m[i*2+1]+out[i*2+1])-Y(i))*mix
  }
}
const TN=256,T=new Float32Array((TN+1)*5),BN=96,B=new Float32Array((BN+1)*4)
/** Déplace la peau de l'orbite. `list` : indices, `d` : positions xyz+tension en mètres. */
export function apply(d,list,joint,s,R,D){
  const {x0,x1,raw,dy,dx}=D,[jx,jy,jz]=joint,L=x1-x0
  // Bords et déplacements rééchantillonnés une fois : la boucle ne fait plus que des lectures.
  for(let n=0;n<=TN;n++){
    const f=Math.acos(1-2*n/TN)/Math.PI*(N-1),i=Math.min(N-2,f|0),q=i+1
    const a=spread[i],w=clamp((n/TN-a)/(spread[q]-a)),v=1-w,o=n*5
    T[o]=raw[i*2]*v+raw[q*2]*w;T[o+1]=raw[i*2+1]*v+raw[q*2+1]*w;T[o+2]=dy[i*2]*v+dy[q*2]*w;T[o+3]=dy[i*2+1]*v+dy[q*2+1]*w;T[o+4]=dx[i]*v+dx[q]*w
  }
  // Les bords finissent en ellipse : leur déplacement casse net à la commissure. La peau, à distance du
  // bord, suit une version lissée (±2,6 mm) qui se prolonge vers la tempe, sinon la cassure s'y imprime.
  for(let n=0;n<=BN;n++){
    let a=0,b=0,c=0,e=0,w=0
    for(let k=-6;k<=6;k++){const q=1-k*k/49,h=clamp((L*.5+(L*.5+5)*n/BN+k*.43)/L)*TN|0;a+=T[h*5+2]*q;b+=T[h*5+3]*q;c+=T[h*5]*q;e+=T[h*5+1]*q;w+=q}
    B[n*4]=a/w;B[n*4+1]=b/w;B[n*4+2]=c/w;B[n*4+3]=e/w
  }
  for(let n=0;n<list.length;n++){
    const o=list[n]*4,u=(d[o]-jx)*s*1e3,out=u<x0?x0-u:u>x1?u-x1:0
    // Au-delà des coins, l'effet s'éteint vers le nez, la tempe, le sourcil et la joue.
    if(out>=16)continue
    const y=(d[o+1]-jy)*1e3,z=(d[o+2]-jz)*1e3,f=clamp((u-x0)/L)*TN,i=Math.min(TN-1,f|0),h=f-i,g=1-h,p=i*5
    const up=T[p]*g+T[p+5]*h,lo=T[p+1]*g+T[p+6]*h,mid=(up+lo)/2,a=y>up?y-up:0,b=y<lo?lo-y:0
    let du=T[p+2]*g+T[p+7]*h,dl=T[p+3]*g+T[p+8]*h,fa=a,fb=b
    const skin=step(.4,3,Math.max(a+b,out))*step(.5,.75,(u-x0)/L)
    if(skin){
      const e=clamp((u-x0-L*.5)/(L*.5+5))*BN,c=Math.min(BN-1,e|0)*4,v=e-c/4,at=k=>B[c+k]*(1-v)+B[c+4+k]*v
      du+=(at(0)-du)*skin;dl+=(at(1)-dl)*skin
      if(y>mid)fa+=(Math.max(0,y-at(2))-fa)*skin;else fb+=(Math.max(0,at(3)-y)-fb)*skin
    }
    const side=1-step(0,u<x0?13:16,out),ey=1-step(0,y>mid?9.5:12,y>mid?fa:fb),e=fa+fb>.4?(fa+fb-.4)/7:0,ex=Math.exp(-e*e)
    if(ey<.001&&ex<.001)continue
    const w=up>lo?clamp((y-lo)/(up-lo)):.5
    // Le bout arrondi du maillage, étiré vers le nez, finirait en coupe droite : on le pince en pointe.
    const tip=(1-step(.15,1.3,u-x0))*(1-step(0,.5,out)),off=y>mid?y-mid:mid-y,pinch=tip&&off<1.6?tip*.8*(1-step(.1,.9,off))*(y-mid):0
    const Y=y-pinch+(dl*(1-w)+du*w)*ey*side,X=u+(T[p+4]*g+T[p+9]*h)*ex*side
    // Conserver la distance au support : la paupière glisse sur le globe au lieu de s'aplatir.
    const was=shell(R,u*u+y*y),near=1-step(1.5,9,z-was),Z=z+(shell(R,X*X+Y*Y)+bed(X)-bed(u)-was)*near*Math.max(ex,ey)*side
    d[o]=jx+X*s*1e-3;d[o+1]=jy+Y*1e-3;d[o+2]=jz+Z*1e-3
  }
}

// Grille de 1 mm autour de l'orbite, pour tendre la peau entre le bord libre, le nez et le sourcil.
const GX=-34,GY=-22,GW=61,GH=43,GN=GW*GH
const Z0=new Float32Array(GN),W0=new Float32Array(GN),H0=new Float32Array(GN),M0=new Float32Array(GN),floor_=new Float32Array(GN),top_=new Float32Array(GN),loose=new Float32Array(GN),far=new Float32Array(GN),todo=new Uint16Array(GN),soft=new Uint16Array(GN),wide=new Float32Array(GN),swap=new Float32Array(GN),low_=new Float32Array(GN),fold_=new Float32Array(GN)
/**
 * Fermeture : la paupière basse n'est pas un volet, elle glisse vers le nez (3,3 mm en moyenne, Shore 1985) et le
 * point lacrymal monte vers la caroncule. La peau défile sur la surface tendue par `drape`, à appeler juste avant.
 */
export function slide(d,list,joint,s,D,shut,below){
  if(shut<.01)return
  const [jx,jy,jz]=joint,{raw:m,dy,dx,x0,x1}=D,L=x1-x0,lo=u=>{
    let k=0;while(k<N-2&&x0+L*spread[k+1]+dx[k+1]<u)k++
    const a=x0+L*spread[k]+dx[k],b=x0+L*spread[k+1]+dx[k+1],t=clamp((u-a)/(b-a));return (m[k*2+1]+dy[k*2+1])*(1-t)+(m[k*2+3]+dy[k*2+3])*t
  },c0=x0+dx[0],c1=x1+dx[N-1]
  for(let n=0;n<list.length;n++){
    const o=list[n]*4,u=(d[o]-jx)*s*1e3,y=(d[o+1]-jy)*1e3,e=u-c0
    if(e<0||u>c1+8||y<-17)continue
    const edge=lo(u),depth=edge-y,tail=1-step(-11,-.5,u-c1)
    // La peau basse part avec le bord ; la joue, à 13 mm, ne bouge plus. La paupière haute, elle, ne glisse pas.
    const go=3.3*shut*step(0,8,e)*tail*below[n]/255*(1-step(1.5,13,depth))
    const up=.35*shut*step(1,5,e)*(1-step(7,16,e))*(depth>0?1-step(1,9,depth):1-step(1,7,-depth))
    if(go<.001&&up<.001)continue
    const U=u-go,Y=y+(lo(U)-edge)*(1-step(1,9,Math.abs(depth)))+up,g=[u-GX,y-GY,U-GX,Y-GY]
    if(g[0]<1||g[1]<1||g[0]>GW-2||g[1]>GH-2)continue
    d[o]=jx+U*s*1e-3;d[o+1]=jy+Y*1e-3;d[o+2]+=(smooth(H0,g[2],g[3])-smooth(H0,g[0],g[1]))*1e-3
  }
}
const read=(g,x,y)=>{const i=clamp(Math.floor(x),0,GW-2),j=clamp(Math.floor(y),0,GH-2),a=clamp(x-i),b=clamp(y-j),o=j*GW+i;return (g[o]*(1-a)+g[o+1]*a)*(1-b)+(g[o+GW]*(1-a)+g[o+GW+1]*a)*b}
/** Lecture en B-spline quadratique : la pente reste continue, l'éclairage ne montre pas la grille. */
const smooth=(g,x,y)=>{
  const i=clamp(Math.round(x),1,GW-2),j=clamp(Math.round(y),1,GH-2),a=x-i,b=y-j,o=j*GW+i
  const l=.5*(.5-a)*(.5-a),m=.75-a*a,r=.5*(.5+a)*(.5+a),p=o-GW,q=o+GW
  return .5*(.5-b)*(.5-b)*(g[p-1]*l+g[p]*m+g[p+1]*r)+(.75-b*b)*(g[o-1]*l+g[o]*m+g[o+1]*r)+.5*(.5+b)*(.5+b)*(g[q-1]*l+g[q]*m+g[q+1]*r)
}
/**
 * Membrane de l'orbite. `full` : relief du tissu au-dessus de l'œil (1 : anatomique, 0 : peau tendue).
 * Autour du canthus interne, la peau est toujours tendue : le raccord nez-paupières ne garde ni trou ni arête.
 */
export function drape(d,list,joint,s,R,D,full,skin,bent){
  const [jx,jy,jz]=joint,{raw:m,dy,dx,x0,x1}=D,L=x1-x0,C=[]
  for(let i=0;i<N;i++){const x=x0+L*spread[i]+dx[i];C.push([x,m[i*2]+dy[i*2],m[i*2+1]+dy[i*2+1]])}
  const tip=[C[0][0],(C[0][1]+C[0][2])/2],ridge=-Math.abs(jx)*1e3 // milieu du nez
  // Couche visible seulement : la doublure des paupières passe derrière.
  top_.fill(-99);low_.fill(99);Z0.fill(0);W0.fill(0)
  for(let pass=0;pass<2;pass++)for(let n=0;n<list.length;n++){
    const o=list[n]*4,x=(d[o]-jx)*s*1e3-GX,y=(d[o+1]-jy)*1e3-GY,z=(d[o+2]-jz)*1e3
    if(x<0||y<0||x>=GW-1||y>=GH-1)continue
    const i=x|0,j=y|0,a=x-i,b=y-j,q=j*GW+i
    if(!pass){
      // Enveloppes par paraboles : elles glissent avec les sommets. Un simple « plus proche case » sauterait
      // chaque fois qu'un sommet change de case, et l'arcade vibrerait à l'image.
      const I0=i?i-1:0,I1=i+2<GW?i+2:GW-1,J1=j+2<GH?j+2:GH-1,dry=skin[n]>200
      for(let J=j?j-1:0;J<=J1;J++){
        const dy=y-J,Y=2.2*dy*dy
        for(let I=I0,r=J*GW+I0;I<=I1;I++,r++){const dx=x-I,e=2.2*dx*dx+Y;if(z-e>top_[r])top_[r]=z-e;if(dry&&z+e<low_[r])low_[r]=z+e}
      }
      continue
    }
    const A=1-a,B=1-b,keep=step(-2.6,-1.1,z-((top_[q]*A+top_[q+1]*a)*B+(top_[q+GW]*A+top_[q+GW+1]*a)*b));if(!keep)continue
    let w=A*B*keep;Z0[q]+=z*w;W0[q]+=w;w=a*B*keep;Z0[q+1]+=z*w;W0[q+1]+=w;w=A*b*keep;Z0[q+GW]+=z*w;W0[q+GW]+=w;w=a*b*keep;Z0[q+GW+1]+=z*w;W0[q+GW+1]+=w
  }
  // Distance au bord libre, semée segment par segment : au-delà de 4 mm elle ne sert plus.
  far.fill(16)
  for(let k=0;k<N-1;k++)for(let c=1;c<3;c++){
    const A=C[k],B=C[k+1],ex=B[0]-A[0],ey=B[c]-A[c],l=ex*ex+ey*ey+1e-9
    const i0=clamp(Math.ceil(Math.min(A[0],B[0])-4-GX),0,GW),i1=clamp(Math.floor(Math.max(A[0],B[0])+5-GX),0,GW),j0=clamp(Math.ceil(Math.min(A[c],B[c])-4-GY),0,GH),j1=clamp(Math.floor(Math.max(A[c],B[c])+5-GY),0,GH)
    for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){const x=i+GX-A[0],y=j+GY-A[c],t=clamp((x*ex+y*ey)/l),e=(x-ex*t)**2+(y-ey*t)**2,q=j*GW+i;if(e<far[q])far[q]=e}
  }
  let cells=0,softs=0,hidden=0,seen=1e-6
  for(let i=0;i<GW;i++){const x=i+GX
    let u=null,l=null;for(let k=0;k<N-1;k++){const A=C[k],B=C[k+1];if(x>=A[0]&&x<B[0]){const t=(x-A[0])/(B[0]-A[0]);u=A[1]+(B[1]-A[1])*t;l=A[2]+(B[2]-A[2])*t;break}}
    const mid=u!==null?(u+l)/2:x<tip[0]?tip[1]:(C[N-1][1]+C[N-1][2])/2
  for(let j=0;j<GH;j++){
    const q=j*GW+i,y=j+GY,best=far[q],inside=u!==null&&y<u&&y>l,above=y>mid
    const D1=inside?0:Math.sqrt(best),r=Math.hypot(x-tip[0],y-tip[1])
    const up=above?step(-20,-15,x)*(1-step(8,21,x))*(1-step(7,19.5,y)):0
    // Même raccord au coin externe, en laissant vivre un pli volontaire au-dessus de lui.
    const oy=(C[N-1][1]+C[N-1][2])/2,outer=(1-step(3.5,9,Math.hypot(x-C[N-1][0],y-oy)))*(1-step(22,25.5,x))*(1-.7*Math.min(1,full)*step(.5,4,y-oy))
    const inner=(1-step(4.5,10.5,r))*step(-27,-22,x),near=Math.max(inner,.45*outer)
    // Plus loin que la membrane, vers le nez : une zone où sa pente rejoint celle de la peau, sans arête.
    const melt=(1-step(7,17,Math.hypot((x-tip[0]+2)*(x>tip[0]-2?.8:1),y-tip[1])))*step(ridge+1.5,ridge+6,x)*step(-21,-17,y)*(1-step(0,11,x-tip[0]))
    const hold=Math.max(near,melt)
    M0[q]=step(.15-.15*inner+.75*outer,2.6-1.9*inner+.9*outer,D1)*Math.min(1.2,Math.max(hold,1-full)*Math.max(hold,up)+(full>1?(1-full)*up*(1-hold):0))
    // Peau repliée sur elle-même : plusieurs couches dans la même case.
    fold_[q]=step(1.2,2.6,top_[q]-low_[q]);M0[q]=Math.max(M0[q],.5*fold_[q]*up*step(.5,2.6,D1))
    if(Math.abs(x)<7&&above&&D1<3){hidden+=fold_[q];seen++}
    floor_[q]=shell(R,x*x+y*y)+bed(x)+.35+1.15*step(0,3.5,D1)+(above?0:.6*outer*(1-step(-1,1.5,x-C[N-1][0])))-9*step(-.5,6,x-C[N-1][0]) // passé la tempe, plus de globe : rien ne soutient la peau
    // Attache progressive à la peau mesurée : une case qui passerait d'un coup de fixe à libre ferait sauter
    // tout son voisinage d'une image à l'autre.
    const known=step(.02,.30,W0[q]),free=1-known*(1-step(.15,1.6,D1)*step(0,.22,Math.max(near,up)))
    H0[q]=W0[q]>1e-4?floor_[q]+(Z0[q]/W0[q]-floor_[q])*known:floor_[q];Z0[q]=H0[q];floor_[q]-=8*(1-known);loose[q]=free
    if(free>0&&i&&j&&i<GW-1&&j<GH-1)todo[cells++]=q
    if(melt>.01&&D1>.4&&known&&i&&j&&i<GW-1&&j<GH-1){wide[softs]=Math.min(1,melt*1.6)*step(.4,1.6,D1)*known;soft[softs++]=q}
  }}
  // Membrane harmonique avec obstacle : elle s'appuie sur le globe et se tend jusqu'au front et au nez.
  for(let k=0;k<44;k++)for(let n=0;n<cells;n++){
    const q=todo[n],h=H0[q],p=loose[q],goal=Z0[q]+((H0[q-1]+H0[q+1]+H0[q-GW]+H0[q+GW])/4-Z0[q])*p;let v=h+(goal-h)*(k<40?1+.7*p:1)
    if(v<floor_[q])v+=(floor_[q]-v)*p;H0[q]=v
  }
  // Raccord : lissage de Taubin (un pas en avant, un pas en arrière). Il efface les plis de moins de
  // 6 mm et garde les formes larges ; une simple diffusion aplatirait les flancs et ferait saillir l'arête du nez.
  for(let k=0;k<80;k++){
    const g=k&1?-.74:.70
    for(let n=0;n<softs;n++){const q=soft[n];swap[n]=(H0[q-1]+H0[q+1]+H0[q-GW]+H0[q+GW])/4}
    for(let n=0;n<softs;n++){const q=soft[n];H0[q]+=(swap[n]-H0[q])*wide[n]*g}
  }
  for(let n=0;n<list.length;n++){
    const o=list[n]*4,x=(d[o]-jx)*s*1e3-GX,y=(d[o+1]-jy)*1e3-GY
    if(x<0||y<0||x>=GW-1||y>=GH-1)continue
    const m=read(M0,x,y);bent[n*3+2]=0;if(!m)continue
    // Une peau repliée garde ses couches dans l'ordre : le dessous reste dessous, en plus serré.
    const z=(d[o+2]-jz)*1e3,deep=Math.max(0,read(Z0,x,y)-z);d[o+2]+=(smooth(H0,x,y)-.4*deep-z)*m*Math.max(skin[n]/255,1-step(1.2,2.6,deep))*1e-3
    const w=Math.min(1,m*5)*Math.max(read(fold_,x,y),deep>.8?1:0)*skin[n]/255
    if(w>.02){bent[n*3]=(smooth(H0,x-.5,y)-smooth(H0,x+.5,y))*s;bent[n*3+1]=smooth(H0,x,y-.5)-smooth(H0,x,y+.5);bent[n*3+2]=w}
  }
  return hidden/seen
}
