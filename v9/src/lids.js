// Dessin de la fente palpébrale, appliqué au maillage fin après l'expression.
// Les réglages déplacent les bords libres réels : une paupière close le reste, quel que soit le dessin.
// Repère de travail : millimètres autour du centre du globe, u > 0 vers la tempe.
export const lidDefaults={width:0,tilt:0,upperArc:0,lowerArc:0,peak:0,nasalTaper:0,temporalTaper:0,caruncle:1}
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),step=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}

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
  const nasal=5.7+p.width*2.2,temporal=1.5+p.width*2,tilt=(3.6+p.tilt*5)*Math.PI/180
  for(let i=0;i<N;i++){
    const t=spread[i],u=x0+L*t,a=step(-3,x0,u),b=step(3,x1,u)
    // La commissure nasale s'étire vers le lac lacrymal, bien plus que la temporale.
    const v=u-nasal*clamp((u+1)/(x0+1))**2.3-0+temporal*b*b
    const chord=clamp(yn+(yt-yn)*t,m[i*2+1],m[i*2]),up=m[i*2]-chord,lo=m[i*2+1]-chord
    // Les bords bruts finissent en ellipse. Ce facteur en fait une amande, avec un lac nasal arrondi.
    const kn=Math.max(.60-.46*p.nasalTaper,taper(t/(.24+.12*p.nasalTaper))),kt=taper((1-t)/(.30+.2*p.temporalTaper))
    const k=kn*kt,s=Math.sin(Math.PI*t),skew=1+p.peak*.30*(.5-t)*2*s
    const open=clamp(gap(i)/4)
    out[i*2]=chord+up*k*(1+.24*p.upperArc*s)*skew-m[i*2]
    out[i*2+1]=chord+lo*k*(.93+.30*p.lowerArc*s)-m[i*2+1]
    // Inclinaison de l'axe : la tempe monte, le coin nasal reste en place.
    const lift=Math.tan(tilt)*(v-x0*.72)*(.35+.65*open)*(1-.35*b)
    out[i*2]+=lift;out[i*2+1]+=lift
    U[i]=v-u
  }
  return {dy:out,dx:U,x0,x1,raw:m}
}
const TN=256,T=new Float32Array((TN+1)*5)
/** Déplace la peau de l'orbite. `list` : indices, `d` : positions xyz+tension en mètres. */
export function apply(d,list,joint,s,R,D){
  const {x0,x1,raw,dy,dx}=D,[jx,jy,jz]=joint,L=x1-x0
  // Bords et déplacements rééchantillonnés une fois : la boucle ne fait plus que des lectures.
  for(let n=0;n<=TN;n++){
    const f=Math.acos(1-2*n/TN)/Math.PI*(N-1),i=Math.min(N-2,f|0),q=i+1
    const a=spread[i],w=clamp((n/TN-a)/(spread[q]-a)),v=1-w,o=n*5
    T[o]=raw[i*2]*v+raw[q*2]*w;T[o+1]=raw[i*2+1]*v+raw[q*2+1]*w;T[o+2]=dy[i*2]*v+dy[q*2]*w;T[o+3]=dy[i*2+1]*v+dy[q*2+1]*w;T[o+4]=dx[i]*v+dx[q]*w
  }
  for(let n=0;n<list.length;n++){
    const o=list[n]*4,u=(d[o]-jx)*s*1e3,out=u<x0?x0-u:u>x1?u-x1:0
    // Au-delà des coins, l'effet s'éteint vers le nez, la tempe, le sourcil et la joue.
    if(out>=16)continue
    const y=(d[o+1]-jy)*1e3,z=(d[o+2]-jz)*1e3,f=clamp((u-x0)/L)*TN,i=Math.min(TN-1,f|0),h=f-i,g=1-h,p=i*5
    const up=T[p]*g+T[p+5]*h,lo=T[p+1]*g+T[p+6]*h,mid=(up+lo)/2,a=y>up?y-up:0,b=y<lo?lo-y:0
    const side=1-step(0,u<x0?13:16,out),ey=1-step(0,y>mid?9.5:12,y>mid?a:b),e=a+b>.4?(a+b-.4)/7:0,ex=Math.exp(-e*e)
    if(ey<.001&&ex<.001)continue
    const w=up>lo?clamp((y-lo)/(up-lo)):.5
    const Y=y+((T[p+3]*g+T[p+8]*h)*(1-w)+(T[p+2]*g+T[p+7]*h)*w)*ey*side,X=u+(T[p+4]*g+T[p+9]*h)*ex*side
    // Conserver la distance au support : la paupière glisse sur le globe au lieu de s'aplatir.
    const was=shell(R,u*u+y*y),near=1-step(1.5,9,z-was),Z=z+(shell(R,X*X+Y*Y)+bed(X)-bed(u)-was)*near*Math.max(ex,ey)*side
    d[o]=jx+X*s*1e-3;d[o+1]=jy+Y*1e-3;d[o+2]=jz+Z*1e-3
  }
}
