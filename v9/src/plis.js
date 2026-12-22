// Plis du front et de la glabelle, dessinés pour chaque personne : trois couches de creux (0 à 1) sur 128 × 80 mm de peau.
// x : rides horizontales du front · y : rides du lion et racine du nez · z : ridules fines de la peau détendue.
export const AREA={u:-64,w:292,U:128,W:80,span:470} // mm sur la peau dépliée ; span : largeur de toute la texture
const NX=1024,NY=640,PX=NX/AREA.U
const stream=seed=>{let s=(Math.imul(seed+11,2654435761)>>>0)||1;return (a=0,b=1)=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return a+(b-a)*s/4294967296}}
const wave=r=>{const k=[1,2,3,4].map(i=>[r(.5,1)/i,r(.6,1.4)*i,r(0,6.28)]);return t=>k.reduce((a,[g,f,p])=>a+g*Math.sin(t*f*6.28+p),0)*.6}
const NEAR=Float32Array.from({length:141},(_,i)=>Math.exp(-(i+.5)/20))
const step=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
/** Trace un sillon : `at(t)` en mm, demi-largeur et profondeur le long du trait. */
function groove(cut,length,at,width,depth){
  const n=Math.ceil(length/Math.max(.07,.3*width(.5)))
  for(let i=0;i<=n;i++){
    const t=i/n,[u,w]=at(t),s=width(t),d=depth(t);if(d<.01)continue
    const x=(u-AREA.u)*PX,y=(w-AREA.w)*PX,R=Math.ceil(2.6*s*PX)
    const f=1/(PX*PX*s*s),x0=Math.max(0,Math.ceil(x-R)),x1=Math.min(NX-1,x+R)
    for(let j=Math.max(0,Math.ceil(y-R));j<=Math.min(NY-1,y+R);j++)for(let k=x0,h=(j-y)*(j-y);k<=x1;k++){
      const q=((k-x)*(k-x)+h)*f;if(q>=7)continue
      const o=j*NX+k,i=q*20|0,a=d*NEAR[i];if(a>cut[o])cut[o]=a
    }
  }
}
export function folds(seed){
  const r=stream(seed),layer=()=>new Float32Array(NX*NY),[front,frown,fine]=[layer(),layer(),layer()]
  // Front : les rides suivent l'arc des sourcils, s'interrompent et ne se valent pas.
  const count=4+Math.floor(r(0,2.99)),arch=r(.4,2.1),lean=r(-.02,.02);let w0=325+r(0,3)
  for(let i=0;i<count;i++){
    const parts=r()<.45?[[-1,r(-.25,.05)],[r(-.05,.2),1]]:[[-1,1]],half=r(27,40)*(1-.05*Math.abs(i-2)),power=r(.45,1)*(i===count-1?.6:1),drift=wave(r)
    for(const [a,b] of parts){
      const jump=r(-.7,.7),mine=wave(r),thick=wave(r),shift=r(-3,3)
      const at=t=>{const u=(a+(b-a)*t)*half+shift;return [u,w0+jump+.0047*u*u*(1-.10*i)+arch*(.5-.5*Math.cos(Math.min(1,Math.abs(u)/19)*Math.PI))+lean*u+.75*drift(u/90)+.28*mine(t)]}
      groove(front,(b-a)*half,at,t=>.66+.20*thick(t),t=>power*(1-.35*step(0,1,.5+.5*mine(t+.3)))*step(0,.22,t)*step(0,.22,1-t))
    }
    // Rides secondaires, courtes, entre deux grandes.
    for(let k=0;k<3;k++){const u0=r(-32,24),L=r(7,17),dy=r(1.6,3.4),m=wave(r),p=r(.18,.42);groove(front,L,t=>{const u=u0+L*t;return [u,w0+dy+.0047*u*u+arch*(.5-.5*Math.cos(Math.min(1,Math.abs(u)/19)*Math.PI))+.3*m(t)]},()=>.42,t=>p*Math.sin(Math.PI*t))}
    w0+=r(4.2,6.6)
  }
  // Lion : deux traits verticaux jamais jumeaux, parfois un troisième, et le pli couché à la racine du nez.
  const strong=r()<.5?-1:1
  for(const s of [-1,1]){
    const u0=r(5.2,7.8),tilt=r(.8,4.5),low=r(299,303),L=s===strong?r(19,26):r(13,20),p=s===strong?1:r(.45,.85),m=wave(r)
    groove(frown,L,t=>[s*(u0+tilt*t*t+.35*m(t*.6)),low+L*t],t=>.62+.45*Math.sin(Math.PI*Math.min(1,t*1.25)),t=>p*step(0,.42,t)*(1-step(.42,1,t)))
    if(r()<.6){const v0=u0+r(2.6,4.5),l=r(5,9);groove(frown,l,t=>[s*(v0+1.4*t),low+3+l*t],()=>.6,t=>.4*Math.sin(Math.PI*t))}
  }
  if(r()<.45){const u0=r(-1.6,1.6),l=r(6,11),m=wave(r);groove(frown,l,t=>[u0+.4*m(t),306+l*t],()=>.6,t=>.34*Math.sin(Math.PI*t))}
  for(let k=0;k<2;k++){const h=r(5,8),y=295.5+k*r(2.6,3.6),p=k?.35:.62;groove(frown,2*h,t=>{const u=(t*2-1)*h;return [u,y-.018*u*u]},()=>.62,t=>p*Math.sin(Math.PI*t))}
  // Ridules : un froissé fin, surtout couché, qui croise les pores.
  for(let k=0;k<420;k++){
    const u0=r(-46,46),low=Math.abs(u0)<9?304:322+.004*u0*u0,w=r(low,362),L=r(3,11),a=r(-.32,.32)+(Math.abs(u0)<9&&w<322?1.35:0)+(r()<.16?r(-.9,.9):0),p=r(.25,1),m=wave(r),c=Math.cos(a),s=Math.sin(a)
    groove(fine,L,t=>[u0+c*L*t,w+s*L*t+.22*m(t)],()=>.17,t=>p*Math.sin(Math.PI*t))
  }
  const out=new Float32Array(NX*NY*4),soft=[volume(front),volume(frown)]
  for(let i=0;i<NX*NY;i++){out[i*4]=.55*front[i]+soft[0][i];out[i*4+1]=.55*frown[i]+soft[1][i];out[i*4+2]=fine[i]}
  return {data:out,width:NX,height:NY}
}
/** Volume du pli : la vallée est large et douce, la peau se bombe de part et d'autre. Calculé au quart de la taille. */
function volume(cut){
  const K=4,w=NX/K,h=NY/K,low=new Float32Array(w*h)
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++)low[(j>>2)*w+(i>>2)]+=cut[j*NX+i]/(K*K)
  const blur=mm=>{
    const s=mm*PX/K,R=Math.ceil(2.6*s),k=Array.from({length:2*R+1},(_,i)=>Math.exp(-.5*((i-R)/s)**2)),z=k.reduce((a,b)=>a+b)
    const pass=(a,W,H)=>{const o=new Float32Array(W*H);for(let j=0;j<H;j++)for(let i=0;i<W;i++){let v=0;for(let q=-R;q<=R;q++){const x=i+q;if(x>=0&&x<W)v+=a[j*W+x]*k[q+R]}o[i*H+j]=v/z}return o}
    return pass(pass(low,w,h),h,w)
  }
  const a=blur(1.15),b=blur(3.1),o=new Float32Array(NX*NY)
  for(let i=0;i<w*h;i++)a[i]=1.9*a[i]-2.1*b[i]
  // Agrandissement quadratique : des pentes continues, sans facettes.
  const T=Array.from({length:K},(_,i)=>{const t=(i+.5)/K;return [.5*(1-t)**2,.5+t*(1-t),.5*t*t]}),at=(x,m)=>Math.min(m-1,Math.max(0,x))
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const y=j>>2,x=i>>2,p=T[j&3],q=T[i&3];let v=0;for(let n=0;n<3;n++)for(let m=0;m<3;m++)v+=p[n]*q[m]*a[at(y+n-1,h)*w+at(x+m-1,w)];o[j*NX+i]=v}
  return o
}
