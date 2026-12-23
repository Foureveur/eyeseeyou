// Poils : cils, sourcils, duvet, barbe, cheveux ras. Chaque racine est ancrée à un
// triangle de peau et exprimée dans son repère, elle suit donc toutes les déformations.
import {stream} from '../../src/presence/math.js'

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const mad=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],lerp=(a,b,t)=>a+(b-a)*t

export const STRIDE=15 // ids(3) w1 w2 len width | dir(3) bend(3) rnd weight

class Set_{
  constructor(face,data=face.data){this.face=face;this.data=data;this.ids=[];this.f=[]}
  at(v){const d=this.data,o=v*4;return [d[o],d[o+1],d[o+2]]}
  add(tri,w1,w2,len,width,dir,bend,rnd,free){
    const [a,b,c]=tri.map(v=>this.at(v)),T=norm(sub(b,a)),N=norm(cross(T,sub(c,a))),B=cross(N,T)
    const local=v=>free?v:[dot(v,T),dot(v,B),dot(v,N)]
    this.ids.push(...tri);this.f.push(w1,w2,len,width,...local(dir),...local(bend),rnd,this.face.masks[tri[0]*16+12]/255)
  }
  done(segments,kind){
    // Ordre mêlé : baisser la densité éclaircit partout, au lieu de vider un côté.
    const n=this.ids.length/3,w=this.f.length/n,r=stream(n+5);for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));for(let k=0;k<3;k++){const t=this.ids[i*3+k];this.ids[i*3+k]=this.ids[j*3+k];this.ids[j*3+k]=t}for(let k=0;k<w;k++){const t=this.f[i*w+k];this.f[i*w+k]=this.f[j*w+k];this.f[j*w+k]=t}}
    return {ids:Uint32Array.from(this.ids),data:Float32Array.from(this.f),count:this.ids.length/3,segments,kind}
  }
}

const KNOTS=[[10.5,317.5],[20,320],[31,322.2],[40,321.8],[50,317]]
/** Ligne d'un sourcil (mm, x vers la tempe) : tracé d'origine, réglages d'ensemble, puis poignées. */
export function browLine(b={},sx=1){
  const {browHeight:h=0,browTilt:a=0,browArch:c=0,browGap:g=0,browLong:l=0,browPath:p=[]}=b,o=sx>0?0:10
  return KNOTS.map(([x,y],i)=>{const t=i/4;return [x+3.5*g*(1-.45*t)+6*l*t*t+(p[o+i*2]??0),y+4*h+4*a*(t-.35)+4.5*c*(Math.sin(Math.PI*t**1.25)-.45)+(p[o+i*2+1]??0)]})
}
export const beardDefaults={beard:0,beardLength:.05,beardMous:1,beardChin:1,beardSoul:.8,beardCheek:1,beardNeck:.35,beardBurn:1,beardLine:.5,beardCurl:.3,beardTone:0,beardGrey:0}
const cut=(label,v)=>({label,v:{...beardDefaults,...v}})
export const beardStyles={
  rase:cut('Rasé',{}),ombre:cut('Trois jours',{beard:.7,beardLength:.07}),courte:cut('Courte',{beard:.9,beardLength:.16}),pleine:cut('Pleine',{beard:1,beardLength:.34}),longue:cut('Longue',{beard:1,beardLength:.85,beardCurl:.5}),
  bouc:cut('Bouc',{beard:1,beardLength:.2,beardCheek:0,beardNeck:.1,beardBurn:0}),moustache:cut('Moustache',{beard:1,beardLength:.32,beardChin:0,beardSoul:0,beardCheek:0,beardNeck:0,beardBurn:0}),collier:cut('Collier',{beard:1,beardLength:.18,beardMous:0,beardSoul:.2})
}
const sm=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)}
const cell=(i,j)=>{const q=Math.sin(i*127.1+j*311.7)*43758.5453;return (q-Math.floor(q))*2-1}
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=sm(0,1,x-i),v=sm(0,1,y-j);return (cell(i,j)*(1-u)+cell(i+1,j)*u)*(1-v)+(cell(i,j+1)*(1-u)+cell(i+1,j+1)*u)*v}
/** Densité (0–1) et longueur relative en un point du visage au repos (mm). */
export function beardZones(b){
  const c={...beardDefaults,...b},power=Math.min(1,c.beard*1.15)
  return (x,y,z=60)=>{
    if(z<26||y>310||y<148)return [0,0]
    const a=Math.abs(x),must=sm(231,236,y)*(1-sm(248,253.5,y+Math.max(0,a-13)*.30))*(1-sm(25,33,a)),goat=1-sm(31,43,a+(y-215)*.10)
    // Ligne de joue : part des commissures, reste basse, puis remonte vers les pattes.
    const t=Math.max(0,Math.min(1,(a-27)/44)),line=236+26*(c.beardLine-.5)+3*t+25*t*t,below=1-sm(line-11,line+5,y),neck=1-sm(180,193,y),back=sm(29,43,z)
    const soul=(1-sm(5,9,a))*sm(209,215,y),gap=sm(211,218,y)*sm(6,10,a)*(1-sm(17,23,a))
    const beside=goat*(1-sm(236,243,y))*(1-must),chin=beside*(1-soul)*(1-.45*gap),cheek=(1-goat)*(1-must)*below*back
    const burn=sm(31,39,z)*(1-sm(48,64,z))*sm(203,216,y)*(1-sm(290,307,y))*sm(44,50,a)
    let w=(1-neck)*(must*c.beardMous+beside*soul*c.beardSoul+chin*Math.max(c.beardChin,sm(224,234,y)*c.beardMous*.8)+cheek*c.beardCheek)
    w+=neck*c.beardNeck*Math.max(c.beardChin,c.beardCheek)*sm(152,176,y)*(1-sm(44,62,a))*.8;w=Math.max(w,burn*c.beardBurn)
    const long=(1-neck)*(must*.55+(1-must)*(.36+.64*goat*(1-.45*sm(206,232,y))))+neck*.30
    return [Math.min(1,w)*power,long*(1-.5*sm(232,268,y)*(1-must))]
  }
}
export function grow(face,seed=9){
  // Le neutre de référence est gardé : les sourcils se replantent quand leur tracé change.
  const r=stream(seed),{quads,masks,partFace}=face,data=face.data.slice()
  const F=quads.length/4,P=v=>[data[v*4],data[v*4+1],data[v*4+2]],M=(v,k)=>masks[v*16+k]/255
  // Tirage proportionnel à l'aire et à la densité.
  const scatter=(...a)=>scatterWith(r,...a)
  function scatterWith(r,count,density,make){
    const cum=new Float64Array(F);let sum=0
    for(let f=0;f<F;f++){
      if(!partFace[f]){
        const q=f*4,a=P(quads[q]),c=P(quads[q+2]),d=density(quads[q],a)
        if(d>0){const n=cross(sub(c,a),sub(P(quads[q+3]),P(quads[q+1])));sum+=d*Math.hypot(...n)}
      }
      cum[f]=sum
    }
    const set=new Set_(face)
    for(let i=0;i<count;i++){
      const t=r()*sum;let lo=0,hi=F-1
      while(lo<hi){const m=lo+hi>>1;cum[m]<t?lo=m+1:hi=m}
      const q=lo*4,tri=r()<.5?[quads[q],quads[q+1],quads[q+2]]:[quads[q],quads[q+2],quads[q+3]]
      let u=r(),v=r();if(u+v>1){u=1-u;v=1-v}
      const p=P(tri[0]),n=norm(cross(sub(P(tri[1]),p),sub(P(tri[2]),p)))
      make(set,tri,u,v,p,n)
    }
    return set
  }
  const flat=(d,n)=>norm(mad(d,n,-dot(d,n)))

  const crown=[.012,.4,-.035]
  const scalp=scatter(46000,v=>{const m=M(v,7);return m*m},(s,tri,u,v,p,n)=>{
    const away=flat(norm(sub(p,crown)),n),swirl=cross(n,away)
    const d=norm(mad(mad(away,swirl,.35+r(-.25,.25)),n,.75+r(-.15,.3)))
    s.add(tri,u,v,lerp(.0025,.0062,M(tri[0],7))*r(.7,1.15),r(.00008,.00012),d,mad([0,0,0],n,-.45),r())
  }).done(2,0)
  // Barbe : replantée quand la coupe change. La même carte de zones sert aux poils et à l'ombre de la peau (Face.stubble).
  const growBeard=(b={})=>{
    const c={...beardDefaults,...b},z=beardZones(c),rb=stream(seed+31),size=c.beardLength,curl=c.beardCurl,long=.0007+.062*size**1.6,full=Math.min(1,size*4)
    const lip=(tri,u,v)=>(M(tri[0],3)*(1-u-v)+M(tri[1],3)*u+M(tri[2],3)*v)
    // Mèches : un bruit doux oriente ensemble les poils voisins.
    const lay2=(x,y)=>noise(x/4.2+7,y/6+3)*.62+noise(x/1.7+31,y/2.6+11)*.38
    return scatterWith(rb,c.beard>0?Math.round((22000+26000*full)*(face.light?.6:1)):0,(v,p)=>{const w=z(p[0]*1e3,p[1]*1e3,p[2]*1e3)[0],up=p[1]>.232&&Math.abs(p[0])<.03;return p[2]>.026&&p[1]>.15&&p[1]<.312?(w*1.2+.04)*(up?1.9:1):0},(s,tri,u,v,p,n)=>{
      const A=P(tri[0]),B=P(tri[1]),C=P(tri[2]),x=(A[0]*(1-u-v)+B[0]*u+C[0]*v)*1e3,y=(A[1]*(1-u-v)+B[1]*u+C[1]*v)*1e3,d=(A[2]*(1-u-v)+B[2]*u+C[2]*v)*1e3
      if(lip(tri,u,v)>.42||M(tri[0],10)>.35||M(tri[0],11)>.2)return
      // Lisière irrégulière : quelques poils dépassent, d'autres manquent.
      const wob=noise(x/3+50,y/3)*2.6,[w,share]=z(x+wob,y+wob+rb(-1.6,1.6),d);if(rb()>w)return
      const a=Math.abs(x),side=Math.sign(x)||1,must=y>233&&a<32,g=lay2(x,y),wild=(.15+curl)*(.3+.7*full),bulk=.55+.6*rb()**.7
      let L=long*share*bulk*(rb()<.06?1.35:1);const lie=Math.min(1,L/.005)
      if(must)L=Math.min(L,.0125,(y-232)*.0009+.0018)
      const down=must?[side*(.10+a*.034),-1,.05]:[x*(a>30?.004:.010)*(1-.6*lie)*(1+.8*rb()),-1,.08+(y<205?.5*lie:0)]
      const f=flat(down,n),t=norm(mad(f,cross(n,f),g*.75*(.35+lie*.65)+rb(-.13,.13)*(1+2*wild))),stand=(must?.34:.62)-.30*lie
      const dir=norm(mad(t,n,stand+rb(-.10,.16)+.25*wild*rb()))
      const bend=[-x*.026*Math.min(1,L/.03)*(must?0:1)+g*.35*lie+rb(-.35,.35)*wild-side*(must?-.10:a*.004*lie),-.42*lie+rb(-.25,.25)*wild,(must?-.06:-.02-.10*lie)+rb(-.25,.3)*wild]
      s.add(tri,u,v,L,(.045+.05*rb())*(1+.25*full)*1e-3*(face.light?1.35:1),dir,bend,rb())
    }).done(6,1)
  }
  const vellus=scatter(12000,(v,p)=>p[2]>.02&&p[1]>.18?(1-M(v,3))*(1-M(v,4))*(1-M(v,9)*.9)*(1-M(v,7))*(1-M(v,11)):0,(s,tri,u,v,p,n)=>{
    const d=norm(mad(flat([p[0]*8,-1,-.2],n),n,.55+r(-.2,.4)))
    s.add(tri,u,v,r(.0009,.0026),r(.000014,.000024),mad(d,[r(-.3,.3),r(-.3,.3),0],1),mad([0,0,0],n,-.4),r())
  }).done(3,2)

  // Projection frontale pour planter les sourcils sur leur tracé.
  const cell=.004,grid=new Map()
  for(let f=0;f<F;f++){
    const a=P(quads[f*4]);if(partFace[f]||a[2]<.06||a[1]<.298||a[1]>.362)continue
    const c=quads.subarray(f*4,f*4+4),xs=[...c].map(v=>P(v)[0]),ys=[...c].map(v=>P(v)[1])
    for(let i=Math.floor(Math.min(...xs)/cell);i<=Math.floor(Math.max(...xs)/cell);i++)for(let j=Math.floor(Math.min(...ys)/cell);j<=Math.floor(Math.max(...ys)/cell);j++){
      const k=i*1000+j;(grid.get(k)??grid.set(k,[]).get(k)).push(f)
    }
  }
  function locate(x,y){
    for(const f of grid.get(Math.floor(x/cell)*1000+Math.floor(y/cell))??[])for(const o of [[0,1,2],[0,2,3]]){
      const tri=o.map(k=>quads[f*4+k]),[a,b,c]=tri.map(P),d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
      const u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/d,v=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/d
      if(d>0&&u>=0&&v>=0&&u+v<=1)return {tri,u,v,n:norm(cross(sub(b,a),sub(c,a)))}
    }
  }
  const half=[4.3,4.6,4.1,3.3,2.0]
  const curve=(a,t)=>{const s=t*4,i=Math.min(3,Math.floor(s)),k=s-i,g=j=>a[Math.max(0,Math.min(4,j))];return .5*(2*g(i)+(g(i+1)-g(i-1))*k+(2*g(i-1)-5*g(i)+4*g(i+1)-g(i+2))*k*k+(3*g(i)-g(i-1)-3*g(i+1)+g(i+2))*k**3)}
  // Implantation de la V8 (natural-brow.js) : des touffes de un à quatre poils peignés ensemble,
  // chacun courbé entre trois points de la peau.
  function growBrow(b={}){
  const r=stream(seed+77),brow=new Set_(face,data),anchors=[]
  for(const sx of [-1,1]){
    const path=browLine(b,sx),mess=b.browMess??1,thick=b.browThick??1,long=b.browHair??1
    path.forEach(([x,y])=>{const h=locate(sx*x/1e3,y/1e3);anchors.push(h&&{tri:h.tri,u:h.u,v:h.v})})
    const jit=()=>r()+r()-1,step_=x=>x*x*(3-2*x)
    const bind=(x,y)=>{
      const u=(x+15.1)/30.7-.035,t=Math.max(0,Math.min(1,u)),px=curve(path.map(p=>p[0]),t)+(u-t)*40,py=curve(path.map(p=>p[1]),t)+y*thick*curve(half,t)/2.05
      const h=locate(sx*px/1e3,py/1e3);if(!h)return
      const [A,B,C]=h.tri.map(P);return {...h,p:mad(mad(A,sub(B,A),h.u),sub(C,A),h.v)}
    }
    for(let i=0;i<520;i++){
      const t=r();if(t<.30&&r()>.10+.9*step_(t/.30)||t>.78&&r()<(t-.78)*2.4)continue
      const x=-15.1+30.7*t,comb=1-Math.exp(-7*t),fan=Math.sin(9*t+sx),h=(r()*2-1)*(1.82+.24*fan)*(1-t)**.31
      const y=h-.61*(1-comb)+.31*Math.sin(t*5+sx)-.37*t
      for(let j=0,n=1+3*r();j<n;j++){
        const rx=x+.52*jit(),ry=y+.33*jit(),L=long*(1.17+3.34*r())*(.78+.22*comb)*(1-.32*t*t)*1.12
        const dx=L*(.23+.76*comb+.42*mess*jit()),dy=L*(.82-.88*comb-.22*h+.08*fan+.43*mess*jit())/Math.max(.6,thick),bow=.10+.34*r()
        const strength=(.22+.46*r())*(.21+.79*Math.sin(Math.PI*t)**.55),a=bind(rx,ry),b=bind(rx+.465*dx,ry+.6*dy+.5*bow),c=bind(rx+dx,ry+dy)
        if(!a||!b||!c)continue
        const lift=(.10+.42*bow)*1e-3,tip=mad(c.p,b.n,.8*lift),mid=mad(b.p,b.n,lift),ctrl=[0,1,2].map(k=>2*mid[k]-.5*(a.p[k]+tip[k]))
        const d=[0,1,2].map(k=>2*(ctrl[k]-a.p[k])),e=[0,1,2].map(k=>tip[k]-a.p[k]-d[k]),len=Math.hypot(...sub(tip,a.p))||1e-3
        brow.add(a.tri,a.u,a.v,len,(.036+.070*r())*(.50+.95*strength)*1e-3,d.map(k=>k/len),e.map(k=>k/len),r())
      }
    }
  }
  return Object.assign(brow.done(6,3),{anchors})
  }

  // Cils : les deux rangées de la V8 (mèches, vigueur, courbure), plantées sur la lèvre
  // antérieure du bord libre, dans les triangles fins qui portent la paupière.
  const upper=new Set_(face),lower=new Set_(face),step=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)}
  for(const side of [2,3]){
    const j=face.joints[side],sx=side===2?1:-1,m=face.margins(side),skin=new Uint8Array(face.total),tris=[]
    for(const v of face.orbit[side])skin[v]=1
    for(let f=0;f<F;f++){
      const q=[0,1,2,3].map(k=>quads[f*4+k]);if(!q.every(v=>skin[v]))continue
      for(const t of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){
        const [A,B,C]=t.map(P),n=cross(sub(B,A),sub(C,A));if(n[2]<=0||Math.min(A[2],B[2],C[2])<j[2]+.003)continue
        tris.push({t,A,B,C,x0:Math.min(A[0],B[0],C[0]),x1:Math.max(A[0],B[0],C[0]),y0:Math.min(A[1],B[1],C[1]),y1:Math.max(A[1],B[1],C[1])})
      }
    }
    const project=(x,y)=>{
      let best=null,top=-1
      for(const h of tris){
        if(x<h.x0||x>h.x1||y<h.y0||y>h.y1)continue
        const {A,B,C}=h,d=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]);if(Math.abs(d)<1e-14)continue
        const w1=((x-A[0])*(C[1]-A[1])-(C[0]-A[0])*(y-A[1]))/d,w2=((B[0]-A[0])*(y-A[1])-(x-A[0])*(B[1]-A[1]))/d
        if(w1<-.001||w2<-.001||w1+w2>1.001)continue
        const z=A[2]*(1-w1-w2)+B[2]*w1+C[2]*w2;if(z>top){top=z;best=[h.t,w1,w2]}
      }
      return best
    }
    for(const up of [true,false]){
      const count=up?150:70,L=m.x1-m.x0;let comb=0,curl=.4,stop=0,centre=0,size=1
      for(let i=0;i<count;i++){
        let t=(i+r())/count*1.74-.775;const vigor=Math.sqrt(Math.max(.02,1-((t-.155)/1.03)**2))
        if(r()<.29){comb=(r()-.5)*.37;curl=.18+r()*.42}
        const angle=comb+(r()-.5)*.21,cover=step(-.86,-.02,t)*(1-.35*step(.84,1,t))
        let len=(.42+.58*vigor)*(.33+.74*r())*(up?6.7:3.5)
        if(!up){if(i>=stop){stop=i+1+Math.floor(r()*5);centre=t+(stop-i-1)*.84/count;size=.59+.59*r()};t+=.45*(centre-t);len*=size}
        if(t<-.76||r()>.30+cover)continue
        const row=(r()-.48)*.35,u=(t*.5+.5)*L,k=Math.max(0,Math.min(22.999,Math.acos(Math.max(-1,Math.min(1,1-2*u/L)))/Math.PI*23)),q=Math.floor(k),e=up?0:1
        const y=m.table[q*2+e]*(1-k+q)+m.table[q*2+2+e]*(k-q),off=(up?.06:.30)+Math.max(0,row)*(up?1:1.6)
        let hit=null;for(let o=off;!hit&&o<2.2;o+=.2)hit=project(j[0]+(m.x0+u)*sx*1e-3,j[1]+(y+(up?o:-o))*1e-3)
        if(!hit)continue
        // Vers le nez, la peau surplombe le bord : les cils sortent d'abord vers l'avant, sinon elle les avale.
        const out=up?step(-.05,-.45,t):0,fan=up?step(.22,.96,t):0,dir=up?1:-1,pitch=(up?.10+angle*.40+row*.72:.20+angle*.36+row*.5)-(.33-.96*row)*fan*.5-out*.12
        const d=[sx*(.40*t+.06+angle*(up?1.12:1.67)),dir*pitch,1.12],b=[sx*(.16*t+.10*fan),dir*(curl+(r()-.5)*.2)*(up?.82:.8),-.40]
        ;(up?upper:lower).add(...hit,len*(.50+.50*cover)*1e-3,(.052+r()*.066)*(up?1.12:.62)*(.55+.45*cover)*1e-3,d,b,r(),true)
      }
    }
  }
  return {growBrow,growBeard,scalp,beard:growBeard(),vellus,brow:growBrow(),lash:upper.done(10,4),lower:lower.done(8,4)}
}
