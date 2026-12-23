// Chevelure : des mèches guides coiffées sur le crâne réel (gravité, raie, volume, collisions),
// lues par le GPU qui en tire les cheveux, les boucles et le mouvement. Repère du crâne, mètres.
import {stream} from '../../src/presence/math.js'

export const PARENTS=6144,POINTS=32,ROWS=2048 // une texture : 3 blocs de 2048 mèches, 32 texels chacune
const C=[0,.315,.022],TH=128,UP=44,DOWN=72,RW=UP+DOWN,LOW=.066,TAU=Math.PI*2
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,step=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}

export const hairDefaults={
  hairStyle:'court',hairLength:.12,hairSides:.45,hairLayers:.8,hairVolume:.32,hairLift:.12,hairPart:.55,hairPartAmt:.45,hairBack:.35,hairFringe:0,hairFace:.7,hairTuck:0,
  hairCurl:.12,hairCurlSize:.5,hairClump:.5,hairFrizz:.3,hairDensity:1,hairWidth:1,hairTie:0,hairTieHeight:.5,hairFlat:0,hairLine:0,hairTemple:0,hairCrown:0,
  hairTone:.72,hairRed:.05,hairGrey:0,hairTips:.1,hairDye:0,hairDyeAmt:.85,hairGloss:.6,hairSway:1,hairWind:0
}
/** Bruit doux de -1 à 1 : les cheveux voisins se ressemblent, sans motif. */
const drift=(x,y,z)=>(Math.sin(x*190+z*83+1.3)+Math.sin(y*171-x*97+z*140+4.1)+Math.sin(z*233+x*59-y*120+2.2))/3
const base=hairDefaults,look=(label,v)=>({label,v:{...Object.fromEntries(['hairLength','hairSides','hairLayers','hairVolume','hairLift','hairPart','hairPartAmt','hairBack','hairFringe','hairFace','hairTuck','hairCurl','hairCurlSize','hairClump','hairFrizz','hairTie','hairTieHeight','hairFlat'].map(k=>[k,base[k]])),...v}})
/** Une raie tracée au peigne ondule à peine. */
const meander=(z,amt)=>.0035*Math.sin(z*95+.6)*(1-.75*amt)
/** Coiffures de départ : chacune ne fait que placer les curseurs. */
export const hairStyles={
  rase:look('Rasé',{}),
  court:look('Court',{}),
  brosse:look('Brosse',{hairLength:.07,hairSides:.3,hairLift:.75,hairBack:.1,hairPartAmt:0,hairVolume:.3,hairCurl:0}),
  arriere:look('En arrière',{hairLength:.24,hairSides:.35,hairLift:.12,hairBack:1,hairPartAmt:0,hairVolume:.45,hairCurl:.12}),
  carre:look('Carré',{hairLength:.36,hairSides:1,hairLayers:.05,hairVolume:.45,hairLift:0,hairPart:.35,hairPartAmt:1,hairBack:.1,hairCurl:.05,hairFrizz:.18}),
  frange:look('Carré à frange',{hairLength:.32,hairSides:1,hairLayers:0,hairVolume:.45,hairLift:0,hairPart:0,hairPartAmt:1,hairBack:0,hairFringe:.75,hairCurl:0,hairFrizz:.15}),
  long:look('Long',{hairLength:.8,hairSides:1,hairLayers:.35,hairVolume:.5,hairLift:0,hairPart:.2,hairPartAmt:1,hairBack:.2,hairCurl:.08,hairFrizz:.2}),
  ondule:look('Ondulé',{hairLength:.68,hairSides:1,hairLayers:.45,hairVolume:.6,hairLift:.02,hairPart:.45,hairPartAmt:1,hairBack:.25,hairCurl:.32,hairCurlSize:.7,hairClump:.65,hairFrizz:.2}),
  boucle:look('Bouclé',{hairLength:.42,hairSides:1,hairLayers:.7,hairVolume:.95,hairLift:.15,hairPart:.3,hairPartAmt:.8,hairBack:.15,hairCurl:.88,hairClump:.75,hairFrizz:.5}),
  afro:look('Afro',{hairLength:.20,hairSides:.9,hairLayers:1,hairVolume:.8,hairLift:1,hairPartAmt:0,hairBack:0,hairCurl:1,hairCurlSize:0,hairClump:.45,hairFrizz:.9}),
  carree:look('Coupe carrée',{hairLength:.24,hairSides:.10,hairLayers:1,hairVolume:.4,hairLift:1,hairPartAmt:0,hairBack:0,hairCurl:1,hairCurlSize:0,hairClump:.45,hairFrizz:.8,hairFlat:1}),
  queue:look('Queue',{hairLength:.62,hairSides:1,hairLayers:.4,hairVolume:.25,hairLift:0,hairPartAmt:0,hairBack:1,hairTie:1,hairTieHeight:.6,hairCurl:.15}),
  chignon:look('Chignon',{hairLength:.7,hairSides:1,hairLayers:.4,hairVolume:.3,hairLift:0,hairPartAmt:0,hairBack:1,hairTie:2,hairTieHeight:.85,hairCurl:.1})
}
export const hairDyes=[['Naturelle',[0,0,0]],['Rouge',[.36,.012,.015]],['Cuivre',[.42,.10,.018]],['Rose',[.60,.13,.24]],['Violet',[.13,.03,.24]],['Bleu',[.015,.07,.28]],['Vert',[.02,.15,.08]]]
const pigments=[[.60,.48,.33],[.40,.275,.15],[.185,.108,.058],[.074,.043,.025],[.028,.018,.0125],[.009,.0068,.0058]]
export function hairColor(c){
  const t=clamp(c.hairTone)*(pigments.length-1),i=Math.min(pigments.length-2,Math.floor(t)),h=pigments[i].map((x,k)=>lerp(x,pigments[i+1][k],t-i))
  const red=[1.5,.62,.34].map(k=>lerp(1,k,c.hairRed)),d=hairDyes[c.hairDye]?.[1]??[0,0,0],a=c.hairDye?c.hairDyeAmt:0
  return h.map((x,k)=>lerp(x*red[k],d[k]*(1-.55*clamp(c.hairTone-.3)),a))
}
/** Part des racines conservées : recul du front, golfes temporaux, tonsure. Le shader de peau a la même formule. */
export function hairline([x,y,z],c){
  const f=y-.355+(.112-z)*.6,edge=(c.hairLine*.055+c.hairTemple*.05*step(.014,.042,Math.abs(x)))*step(.325,.35,y)
  const front=edge>.0005?step(-.004,.006,f-edge):1,r=Math.hypot(x,(y-.400)*.8,z+.012)
  return front*(1-c.hairCrown*(1-step(.012+.03*c.hairCrown,.030+.045*c.hairCrown,r)))
}

/** Texture des mèches : huit motifs côte à côte, racine en haut. Couverture, tirage, hauteur, inclinaison du cheveu. */
export function lockTexture(seed=5){
  const W=128,H=1024,N=8,r=stream(seed),out=new Uint8Array(W*N*H*4),z=new Float32Array(W*N*H).fill(-1)
  for(let q=0;q<out.length;q+=4){out[q+1]=out[q+2]=out[q+3]=128}
  for(let n=0;n<N;n++){
    const curly=n>4,many=curly?4:6+n%2,locks=Array.from({length:many},(_,i)=>({x:.5+((i+.5)/many-.5)*.64+(r()-.5)*.08,id:r(),h:r(),end:lerp(.70,1,r())})),count=curly?96:128
    for(let i=0;i<count;i++){
      const x0=.5+(r()+r()-1)*.44,lock=locks.reduce((b,l)=>Math.abs(l.x-x0)<Math.abs(b.x-x0)?l:b),end=lock.end*lerp(.80,1,r()**.6),h=(lock.h*.35+r()*.65)*(i<44?.78:1),id=clamp(lock.id*.30+r()*.70)
      const a1=(r()-.5)*.05,f1=2+r()*3,p1=r()*TAU,a2=curly?.035+r()*.05:(r()-.5)*.018,f2=curly?14+r()*10:8+r()*8,p2=r()*TAU,wide=i<44?lerp(3.2,7.5,r()):lerp(1.3,2.8,r()),pull=lerp(.45,.92,r()),loose=r()<.12?2.6:1
      const X=v=>{const e=v*v*(3-2*v);return x0+(lock.x-x0)*pull*e+(a1*Math.sin(f1*v*3+p1)*loose+a2*Math.sin(f2*v*3+p2))*Math.min(1,v*5)}
      for(let y=0;y<H*end;y++){
        const v=y/H,x=clamp(X(v),.045,.955)*W,dx=(X(v+.004)-X(v-.004))/.008,w=wide*.8*(1-.72*step(end-.22,end,v)),hh=h*.85+.15*(1-v)
        for(let k=Math.floor(x-w);k<=x+w+1;k++){
          if(k<1||k>W-2)continue
          const c=clamp(w*.5+.6-Math.abs(k+.5-x));if(c<=0)continue
          const q=y*W*N+n*W+k,o=q*4,round=1-.35*Math.min(1,Math.abs(k+.5-x)/w)
          out[o]=Math.max(out[o],Math.round(255*(out[o]/255+c*(1-out[o]/255))))
          if(hh*c>z[q]){z[q]=hh*c;out[o+1]=id*255;out[o+2]=hh*round*255;out[o+3]=clamp(.5+dx*.35)*255}
        }
      }
    }
  }
  return {data:out,width:W*N,height:H}
}

export class Hair{
  constructor(face,seed=21){
    this.face=face;this.data=new Float32Array(POINTS*(PARENTS/ROWS)*ROWS*4);this.count=0
    this.map=new Float32Array((TH+1)*RW);this.n=[0,0,0]
    // Racines fixes, tirées une fois au prorata de l'aire : un réglage ne redistribue jamais les cheveux.
    const r=stream(seed),{quads,masks,partFace}=face,F=quads.length/4,d=face.data,cum=new Float64Array(F);let sum=0
    const P=v=>[d[v*4],d[v*4+1],d[v*4+2]]
    for(let f=0;f<F;f++){
      const q=f*4,m=masks[quads[q]*16+7]/255
      if(!partFace[f]&&m>.2){const a=P(quads[q]),b=P(quads[q+1]),c=P(quads[q+2]),e=P(quads[q+3]),u=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],v=[e[0]-b[0],e[1]-b[1],e[2]-b[2]];sum+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])*Math.min(1,m*1.6)}
      cum[f]=sum
    }
    this.roots=Array.from({length:PARENTS},()=>{
      const t=r()*sum;let lo=0,hi=F-1;while(lo<hi){const m=lo+hi>>1;cum[m]<t?lo=m+1:hi=m}
      return {v:[0,1,2,3].map(k=>quads[lo*4+k]),a:r(),b:r(),r:[r(),r(),r(),r(),r(),r()]}
    })
  }
  /** Enveloppe du buste : un rayon par direction autour du crâne, puis par hauteur autour du cou. */
  survey(){
    const {quads,partFace,masks,data:d}=this.face,m=this.map.fill(0),S=TH+1
    const ear=this.ear=[9,-9,9,-9];for(let v=0;v<d.length/4;v++)if(masks[v*16+10]>150){const y=d[v*4+1],z=d[v*4+2];ear[0]=Math.min(ear[0],y);ear[1]=Math.max(ear[1],y);ear[2]=Math.min(ear[2],z);ear[3]=Math.max(ear[3],z)}
    // Les cheveux plaquent l'oreille : elle ne compte que pour une partie de sa saillie.
    const put=(x,y,z,ear)=>{
      if(ear>.1)x-=Math.sign(x)*Math.max(0,Math.abs(x)-.071)*.6*Math.min(1,ear*1.5)
      const X=x-C[0],Y=y-C[1],Z=z-C[2],h=Math.hypot(X,Z),t=(Math.atan2(X,Z)/TAU+1)%1*TH
      const v=Y>0?Math.atan2(h,Y)/(Math.PI/2)*UP:UP+(-Y)/(C[1]-LOW)*(DOWN-1),ρ=Y>0?Math.hypot(h,Y):h
      const k=Math.min(RW-1,Math.round(v))*S+Math.round(t)%TH;if(ρ>m[k])m[k]=ρ
    }
    for(let f=0;f<partFace.length;f++){
      if(partFace[f])continue
      const o=[0,1,2,3].map(k=>quads[f*4+k]*4),big=Math.hypot(d[o[0]]-d[o[2]],d[o[0]+1]-d[o[2]+1],d[o[0]+2]-d[o[2]+2]),n=big>.007?5:big>.003?3:1
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){
        const a=(i+.5)/n,b=(j+.5)/n,w=[(1-a)*(1-b),a*(1-b),a*b,(1-a)*b],q=k=>w[0]*d[o[0]+k]+w[1]*d[o[1]+k]+w[2]*d[o[2]+k]+w[3]*d[o[3]+k]
        put(q(0),q(1),q(2),masks[quads[f*4]*16+10]/255)
      }
    }
    for(let j=0;j<RW;j++){ // trous : voisin le plus proche sur la ligne, puis ligne du dessus
      const o=j*S;let any=false;for(let i=0;i<TH;i++)any||=m[o+i]>0
      if(!any){for(let i=0;i<TH;i++)m[o+i]=j?m[o-S+i]:.09;continue}
      const row=m.slice(o,o+TH);for(let i=0;i<TH;i++)if(!row[i])for(let k=1;k<TH/2;k++){const a=row[(i+k)%TH]||row[(i-k+TH)%TH];if(a){m[o+i]=a;break}}
    }
    for(let pass=0;pass<2;pass++){const s=m.slice();for(let j=0;j<RW;j++)for(let i=0;i<TH;i++){const a=Math.max(0,j-1)*S,b=Math.min(RW-1,j+1)*S,o=j*S;m[o+i]=s[o+i]*.4+(s[o+(i+1)%TH]+s[o+(i+TH-1)%TH]+s[a+i]+s[b+i])*.15}}
    let pole=0;for(let i=0;i<TH;i++)pole+=m[i]/TH;for(let i=0;i<TH;i++)m[i]=pole
    for(let j=0;j<RW;j++)m[j*S+TH]=m[j*S]
  }
  field(x,y,z){
    const X=x-C[0],Y=y-C[1],Z=z-C[2],h=Math.sqrt(X*X+Z*Z),S=TH+1
    let t=Math.atan2(X,Z)/TAU;if(t<0)t+=1;t*=TH
    const v=Math.min(RW-1.001,Y>0?Math.atan2(h,Y)/(Math.PI/2)*UP:UP-Y/(C[1]-LOW)*(DOWN-1)),i=Math.min(TH-1,t|0),j=v|0,a=t-i,b=v-j,o=j*S+i,m=this.map
    return (Y>0?Math.sqrt(h*h+Y*Y):h)-((m[o]*(1-a)+m[o+1]*a)*(1-b)+(m[o+S]*(1-a)+m[o+S+1]*a)*b)
  }
  /** Distance à la peau ; this.n reçoit la direction qui en sort. */
  distance(x,y,z){
    const e=.0025,f=this.field(x,y,z),n=this.n;n[0]=(this.field(x+e,y,z)-f)/e;n[1]=(this.field(x,y+e,z)-f)/e;n[2]=(this.field(x,y,z+e)-f)/e
    const l=Math.hypot(n[0],n[1],n[2])||1;n[0]/=l;n[1]/=l;n[2]/=l;return f/l
  }
  style(c){
    const {data:out,n:N}=this,d=this.face.data,K=POINTS-1,long=.012+c.hairLength**1.35*.50
    const curl=clamp(c.hairCurl,0,1.2),size=lerp(.6,1.5,c.hairCurlSize)
    // Des ondulations plates et larges aux boucles serrées.
    const wave=curl<.02?0:lerp(.085,.021,Math.min(1,curl**.9))*size,amp=curl<.02?0:wave*lerp(.05,.24,step(0,.8,curl))*lerp(step(.02,.20,long),1,step(.3,.6,curl)) // courte, une mèche n'a pas la place d'onduler
    this.shape={wave,amp,long}
    const px=c.hairPart*.045,tie=c.hairTie|0,W=[px*.35,.404,-.018]
    // Nœud d'attache, posé sur l'arrière du crâne.
    const ta=lerp(-.55,1.02,c.hairTieHeight),T=[0,C[1]+.1*Math.sin(ta),C[2]-.1*Math.cos(ta)]
    for(let k=0;k<4;k++){const g=this.distance(...T)-.010;T[0]-=N[0]*g;T[1]-=N[1]*g;T[2]-=N[2]*g}
    const Tn=[0,Math.sin(ta)*.9,-Math.cos(ta)],tl=Math.hypot(...Tn);Tn[1]/=tl;Tn[2]/=tl
    // Peu de mèches suffisent quand elles sont longues ; les plus hautes d'abord, elles masquent les autres.
    let count=0;const chosen=this.roots.slice(0,Math.round(PARENTS*lerp(1,.62,step(.05,.30,long))*lerp(1,.62,step(.6,.95,curl)*step(.05,.12,long))*clamp(c.hairDensity,.1,1)*(this.share??1))).sort((a,b)=>b.r[0]-a.r[0])
    // Une raie nette se borde mèche par mèche : semées au hasard, les racines y laissent des trous.
    const seam=!tie&&c.hairPartAmt>.6&&long>.05?this.seam(px,c.hairPartAmt):[]
    if(seam.length){chosen.length-=seam.length;chosen.unshift(...seam)} // en tête : elles restent quand la densité baisse
    for(const root of chosen){
      const [r0,r1,r2,r3,r4,r5]=root.r,{v,a,b}=root,w=[(1-a)*(1-b),a*(1-b),a*b,(1-a)*b]
      const p=root.at?[...root.at]:[0,1,2].map(k=>w[0]*d[v[0]*4+k]+w[1]*d[v[1]*4+k]+w[2]*d[v[2]*4+k]+w[3]*d[v[3]*4+k])
      if(r5>hairline(p,c)||p[1]<.359+.0025*r4&&p[2]>.108)continue
      // Lisière : à l'approche du front, les cheveux se raréfient, raccourcissent et s'affinent.
      const m7=root.at?1:[0,1,2,3].reduce((t,k)=>t+w[k]*this.face.masks[v[k]*16+7]/255,0),wild=drift(...p),rim=(1-step(.30,1,m7+.16*wild))*step(.0,.05,p[2])*step(.325,.345,p[1])
      if(!tie&&r3<rim*lerp(.45,.12,step(.05,.25,long)))continue
      this.distance(...p);const n=[...N],x0=p[0],y0=p[1],z0=p[2],g=(r1+r2+r3)/1.5-1
      const top=step(.318,.372,y0),frontal=step(.045,.085,z0)*step(.335,.352,y0)
      const bangs=c.hairFringe>0&&!tie&&z0>.050&&y0>.345&&Math.abs(x0)<.034+.012*step(.05,.1,z0)&&r4<.55+c.hairFringe
      // Raie : nette, elle partage au cheveu près ; souple, les cheveux passent peu à peu d'un sens à l'autre.
      const blur=lerp(.015,.0016,clamp(c.hairPartAmt)**1.5),off=x0-px-(px<0?-1:1)*.034*(1-clamp(c.hairPartAmt))**1.2-meander(z0,c.hairPartAmt)+g*lerp(.007,.0003,c.hairPartAmt)+.004*wild*(1-c.hairPartAmt),s=root.side??(off>0?1:-1),sway=lerp(Math.tanh(off/blur),s,Math.max(step(.12,.22,long),step(.7,.95,c.hairPartAmt))),crest=Math.exp(-((off/.011)**2))*(1-.9*step(.050,.070,z0))
      const parted=c.hairPartAmt*step(-.035,.015,z0)*step(.33,.36,y0)
      let L=long*lerp(c.hairSides,1,top)
      if(!tie)L+=(1-c.hairLayers)*step(.05,.13,long)*(y0-.318)*1.25
      L=Math.max(.006,L*(1+lerp(.10,.24,c.hairLayers)*g+.20*c.hairLayers*wild)*(1-.55*rim*(1-c.hairFringe*.5)))
      if(bangs)L=Math.max(.02,Math.hypot(y0-.362,z0-.112)*1.10+.022+.046*c.hairFringe+.004*g)
      // Dessus plat : chaque cheveu pousse à la verticale et s'arrête au même plan.
      const flat=tie||bangs?0:c.hairFlat*step(.346,.366,y0),shorn=tie||bangs?0:c.hairFlat*(1-step(.346,.366,y0))
      if(shorn)L=lerp(L,Math.max(.004,long*c.hairSides*.8),shorn)
      if(flat)L=lerp(L,Math.max(.008,.398+long*.95-y0+.0015*g),flat)
      let reach=0
      if(tie){reach=Math.hypot(p[0]-T[0],p[1]-T[1],p[2]-T[2])*1.35;L=reach+long*(tie===2?.7:1)*lerp(.72,1,r0**(c.hairLayers+.2))}
      const D=[n[0],n[1],n[2]],ds=L/(K-1)
      const layer=bangs?.0008+.0075*step(0,.07,Math.hypot(y0-.362,z0-.112))+.0006*r0:.0012+r0*.0055*(.4+c.hairDensity*.6)*step(.01,.07,L),puff=c.hairVolume*(tie?.35:1)*lerp(.6,1,top)*(1-.7*Math.max(0,c.hairBack)**2)
      const lift=bangs?0:c.hairLift*(1-(tie?1:0)),hold=lift*.93,phase=lerp(x0*38+z0*24+y0*30+r3*1.3,r3*TAU,step(.5,.85,curl)),ring=r0**.5
      // Courts, les cheveux voisins montent ensemble : tirée au hasard, chaque mèche percerait les autres.
      const rise=lerp(.35+.45*wild+.2*r0,r0,Math.max(step(.05,.18,L),step(.5,.8,curl)))
      let q=0,tail=-1;const o=this.offset(count)
      out[o]=p[0];out[o+1]=p[1];out[o+2]=p[2];out[o+3]=r0
      const sideX=x0>=0?1:-1
      for(let k=1;k<K;k++){
        q+=ds
        let cx,cy,cz,grav=(1-hold)*lerp(.5,1.25,step(.02,.16,L)),turn=1-Math.exp(-ds*lerp(95,62,step(.03,.2,L)))
        const slick=Math.max(0,c.hairBack)**2*(1-parted),sweep=Math.max(slick,.6*parted*frontal),near=1-step(lerp(.03,.12,sweep),lerp(.12,.22,sweep),q)
        if(tie&&tail<0){
          const tx=T[0]-p[0],ty=T[1]-p[1],tz=T[2]-p[2],l=Math.hypot(tx,ty,tz)
          if(l<ds*1.1+.004)tail=q
          cx=tx/l;cy=ty/l;cz=tz/l;const out_=cx*N[0]+cy*N[1]+cz*N[2];cx-=N[0]*out_*.85;cy-=N[1]*out_*.85;cz-=N[2]*out_*.85
          grav=0;turn=1-Math.exp(-ds*160)
        }else if(tie){cx=0;cy=.15;cz=-1.1*Math.exp(-(q-tail)/.03);grav=.9*step(0,.05,q-tail);turn=1-Math.exp(-ds*60)}
        else if(bangs){cx=x0*4;cy=0;cz=1.5*near*(1-step(.080,.104,p[2]));turn=1-Math.exp(-ds*70)}
        else{
          // Peignage : depuis l'épi du sommet, de part et d'autre de la raie, puis vers l'arrière.
          let bx=p[0]-W[0],by=p[1]-W[1],bz=p[2]-W[2];const l=Math.hypot(bx,by,bz)||1;bx/=l;by/=l;bz/=l
          const m=(1-parted)*(1-.9*slick);cx=bx*m+sway*1.35*parted;cy=by*m*.6-.15*parted;cz=bz*m-1.25*parted*frontal*(1-.85*crest*step(.15,.3,L)*(1-step(.2,.5,curl)))
          // Entre deux sens, les cheveux partent vers l'arrière et de côté, jamais droit devant.
          {const mid=c.hairPartAmt>0?step(0,.25,c.hairPartAmt)*step(-.02,.03,z0)*Math.exp(-((off/.030)**2))*(1-lift)*(1-step(.12,.25,L)):0;cz=lerp(cz,Math.min(cz,-1.1),mid);cx+=s*.55*mid}
          cz-=c.hairBack*1.7*(frontal+.45*(1-frontal));cy+=c.hairBack*.25*frontal;grav*=1-.8*slick*near
          const o_=Math.max(0,cx*N[0]+cy*N[1]+cz*N[2]);cx=(cx-N[0]*o_)*near;cy=(cy-N[1]*o_)*near;cz=(cz-N[2]*o_)*near
        }
        cx+=N[0]*lift*2.2+n[0]*lift*.8;cy+=N[1]*lift*2.2+n[1]*lift*.8-grav;cz+=N[2]*lift*2.2+n[2]*lift*.8
        if(flat){cx=lerp(cx,n[0]*.22,flat);cy=lerp(cy,1.6,flat);cz=lerp(cz,n[2]*.22,flat);turn=Math.max(turn,flat*(1-Math.exp(-ds*140)))}
        // Mèches rangées derrière l'oreille.
        if(c.hairTuck&&!tie&&!bangs&&z0>-.01&&p[2]>-.012&&p[1]<.334&&p[1]>.20){const k=c.hairTuck;cx=lerp(cx,0,k);cy=lerp(cy,.15,k);cz=lerp(cz,-1.6,k);turn=Math.max(turn,.75*k)}
        const cl=Math.hypot(cx,cy,cz)||1
        D[0]+=(cx/cl-D[0])*turn;D[1]+=(cy/cl-D[1])*turn;D[2]+=(cz/cl-D[2])*turn
        let dl=Math.hypot(D[0],D[1],D[2])||1
        p[0]+=D[0]/dl*ds;p[1]+=D[1]/dl*ds;p[2]+=D[2]/dl*ds
        if(tail>=0&&tie===2){
          // Chignon : la longueur s'enroule en tore autour du nœud.
          const u=q-tail,A=u/.024+phase,B=u/.012+phase*3,R=.023+.012*ring*Math.cos(B),h=.014+.013*ring*Math.sin(B),blend=step(0,.03,u)
          const e1=[1,0,0],e2=[0,Tn[2],-Tn[1]];for(let i=0;i<3;i++)p[i]=lerp(p[i],T[i]+Tn[i]*h+(e1[i]*Math.cos(A)+e2[i]*Math.sin(A))*R,blend)
        }else{
          // Ne jamais traverser la peau ; l'épaisseur s'installe en s'éloignant de la racine.
          const free=tail>=0?.003:layer+amp*.8*step(0,.05,q)+puff*(.003+.012*rise)*step(.0,.055,q)*(1-.45*crest*parted)
          const f=this.distance(p[0],p[1],p[2]),want=Math.min(free,.0006+q*.8)
          if(f<want){const g=want-f;p[0]+=N[0]*g;p[1]+=N[1]*g;p[2]+=N[2]*g;const t=D[0]*N[0]+D[1]*N[1]+D[2]*N[2];if(t<0){D[0]-=N[0]*t;D[1]-=N[1]*t;D[2]-=N[2]*t}}
          // Visage dégagé : les longueurs passent sur les côtés.
          if(!bangs&&!tie&&c.hairFace&&p[2]>.03&&p[1]<.352){
            const edge=lerp(.012,.088,c.hairFace)*step(.03,.075,p[2])*step(.355,.335,p[1])+.004*r0,sx=Math.abs(p[0])>.006?Math.sign(p[0]):s
            if(Math.abs(p[0])<edge){const g=(edge-Math.abs(p[0]))*Math.min(1,ds*60);p[0]+=sx*g;D[0]+=sx*.25;p[2]-=g*.5}
          }
          if(flat){const w=.076+.004*r1,k=Math.min(1,flat*1.8);if(Math.abs(p[0])>w)p[0]-=Math.sign(p[0])*(Math.abs(p[0])-w)*k;if(p[1]>.398+long)p[1]=lerp(p[1],.398+long,k)}
          if(tail>=0){const u=step(0,.05,q-tail),A=phase;const k=ring*.024*(.5+c.hairVolume)*ds/.05*(1-u);p[0]+=Math.cos(A)*k;p[1]+=Math.sin(A)*k}
        }
        const i=o+k*4;out[i]=p[0];out[i+1]=p[1];out[i+2]=p[2];out[i+3]=q
      }
      // Le guide est lissé : ni cassure au contact du visage, ni tremblement hérité des collisions.
      if(tie!==2)for(let pass=0;pass<6;pass++)for(let k=2;k<K-1;k++){const i=o+k*4;for(let e=0;e<3;e++)out[i+e]+=.5*((out[i+e-4]+out[i+e+4])*.5-out[i+e])}
      // Dernier texel : longueur, tirage, phase, part enfouie sous les autres mèches.
      // Coupe courte : le tour d'oreille est dégagé, aucune mèche ne passe sur le pavillon.
      if(!tie&&L<.20&&!shorn){
        const [e0,e1,e2,e3]=this.ear;let cut=0
        for(let k=1;k<K&&!cut;k++){const i=o+k*4,m=.0035+amp*1.3;if(out[i+1]>e0&&out[i+1]<e1+m&&out[i+2]>e2-.002&&out[i+2]<e3+.0015+m)cut=k}
        if(cut){const u=Math.max(.0045/L,(cut-1)/K)*(.86+.14*r2);L*=u;for(let k=K-1;k>0;k--){const x=k*u,j=x|0,f=x-j,a=o+j*4,i=o+k*4;for(let e=0;e<4;e++)out[i+e]=(j||e<3?out[a+e]:0)*(1-f)+out[a+4+e]*f}}
      }
      const i=o+K*4;out[i]=L;out[i+1]=r1;out[i+2]=phase;out[i+3]=tie?1:r0;out[o+3]=tie?0:root.at?-1:rim
      count++
    }
    this.count=count
    return this
  }
  /** Racines posées de part et d'autre de la raie, tous les 1,3 mm. */
  seam(px,amt){
    const r=stream(77),list=[],d=this.face.data,skin=[],line=px+(px<0?-1:1)*.034*(1-amt)**1.2
    // L'enveloppe est lissée : la vraie peau passe un peu au-dessus, on relève l'écart sur les sommets voisins.
    for(let v=0;v<d.length/4;v++){const o=v*4;if(Math.abs(d[o]-line)<.022&&d[o+1]>.35&&d[o+2]>-.05){const h=this.distance(d[o],d[o+1],d[o+2]);if(h>-.006&&h<.008)skin.push([d[o],d[o+1],d[o+2],h])}}
    for(let z=.114;z>-.034;z-=.0013)for(const side of [1,-1]){
      const p=[line+meander(z,amt)+side*(.0009+.0016*r()),.43,z+(r()-.5)*.001]
      for(let k=0;k<12;k++){const g=this.distance(...p);p[1]-=g*Math.max(.35,this.n[1])} // à la verticale : la rangée garde son tracé
      let sum=1e-9,up=0;for(const q of skin){const w=1/((q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2+4e-6)**2;sum+=w;up+=w*q[3]}
      for(let e=0;e<3;e++)p[e]+=this.n[e]*(up/sum+.0003)
      if(p[1]>.361)list.push({at:p,side,v:[0,0,0,0],a:0,b:0,r:[.35+.6*r(),r(),r(),r(),r(),r()]})
    }
    return list
  }
  /** Mèche i : bloc de colonnes, ligne. */
  offset(i){return ((i/ROWS|0)*POINTS+(i%ROWS)*POINTS*(PARENTS/ROWS))*4}
}
