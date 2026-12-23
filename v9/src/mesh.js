// Géométrie du visage : GNM Head v4, morphing épars puis subdivision Catmull-Clark.
// Une image courante ne recalcule que le tour des yeux. Le visage entier n'est
// réévalué que si une expression ou la morphologie change.

import {sculptor} from './sculpt.js'
import {apply,drape,slide,design,lidDefaults,spread} from './lids.js'

const types={u1:Uint8Array,i1:Int8Array,u2:Uint16Array,i2:Int16Array,f4:Float32Array}
export async function unpack(url){
  const response=await fetch(url)
  if(!response.ok)throw Error('Ressource introuvable · '+url)
  const buffer=await response.arrayBuffer()
  const size=new DataView(buffer).getUint32(0,true)
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)))
  const arrays={}
  for(const [name,a] of Object.entries(info.arrays))arrays[name]=new types[a.t](buffer,4+size+a.o,a.n)
  return {...info,arrays}
}

/** Tables d'un niveau Catmull-Clark sur une sélection de quads. Le bord reste linéaire. */
function level(quads,uvs,count){
  const F=quads.length/4,edges=new Map(),ea=[],eb=[],f0=[],f1=[],fe=new Uint32Array(F*4)
  for(let f=0;f<F;f++)for(let k=0;k<4;k++){
    const a=quads[f*4+k],b=quads[f*4+(k+1)%4],key=a<b?a*4194304+b:b*4194304+a
    let e=edges.get(key)
    if(e===undefined){e=ea.length;edges.set(key,e);ea.push(a);eb.push(b);f0.push(f);f1.push(-1)}
    else f1[e]=f
    fe[f*4+k]=e
  }
  const E=ea.length,valence=new Uint8Array(count),fixed=new Uint8Array(count)
  for(let e=0;e<E;e++){valence[ea[e]]++;valence[eb[e]]++;if(f1[e]<0)fixed[ea[e]]=fixed[eb[e]]=1}
  const seen=new Uint8Array(count),verts=[]
  for(const v of quads)if(!seen[v]){seen[v]=1;if(!fixed[v])verts.push(v)}
  const child=new Uint32Array(F*16),childUV=new Float32Array(F*32)
  for(let f=0;f<F;f++)for(let k=0;k<4;k++){
    const o=(f*4+k)*4,p=(k+3)%4
    child[o]=quads[f*4+k];child[o+1]=count+F+fe[f*4+k];child[o+2]=count+f;child[o+3]=count+F+fe[f*4+p]
    for(let c=0;c<2;c++){
      const u=i=>uvs[(f*4+i)*2+c],w=o*2+c
      childUV[w]=u(k);childUV[w+2]=(u(k)+u((k+1)%4))/2;childUV[w+4]=(u(0)+u(1)+u(2)+u(3))/4;childUV[w+6]=(u(k)+u(p))/2
    }
  }
  return {F,E,count,total:count+F+E,quads:Uint32Array.from(quads),a:Uint32Array.from(ea),b:Uint32Array.from(eb),
    f0:Int32Array.from(f0),f1:Int32Array.from(f1),valence,fixed,verts:Uint32Array.from(verts),child,childUV,
    acc:new Float32Array(count*4),all:{faces:range(F),edges:range(E),verts:Uint32Array.from(verts)}}
}
const range=n=>Uint32Array.from({length:n},(_,i)=>i)

/** Évalue un niveau sur place, 4 composantes par sommet. */
function evaluate(t,p,part=t.all){
  const {quads,a,b,f0,f1,count,F,acc,valence}=t,{faces,edges,verts}=part
  for(let i=0;i<verts.length;i++){const o=verts[i]*4;acc[o]=acc[o+1]=acc[o+2]=acc[o+3]=0}
  for(let i=0;i<faces.length;i++){
    const f=faces[i],q=f*4,A=quads[q]*4,B=quads[q+1]*4,C=quads[q+2]*4,D=quads[q+3]*4,o=(count+f)*4
    for(let k=0;k<4;k++){
      const s=p[o+k]=(p[A+k]+p[B+k]+p[C+k]+p[D+k])*.25
      acc[A+k]+=s;acc[B+k]+=s;acc[C+k]+=s;acc[D+k]+=s
    }
  }
  for(let i=0;i<edges.length;i++){
    const e=edges[i],A=a[e]*4,B=b[e]*4,o=(count+F+e)*4,g=f1[e]
    if(g<0){for(let k=0;k<4;k++)p[o+k]=(p[A+k]+p[B+k])*.5;continue}
    const G=(count+f0[e])*4,H=(count+g)*4
    for(let k=0;k<4;k++){
      const s=p[A+k]+p[B+k]
      p[o+k]=(s+p[G+k]+p[H+k])*.25
      acc[A+k]+=s;acc[B+k]+=s                    // 2 × milieu d'arête
    }
  }
  for(let i=0;i<verts.length;i++){
    const o=verts[i]*4,n=valence[verts[i]],w=1/(n*n),v=(n-3)/n
    for(let k=0;k<4;k++)p[o+k]=acc[o+k]*w+p[o+k]*v
  }
}

export const eyeRadius=(R,cos,r=.00958,off=.0063)=>{
  // Deux sphères (GNM §3.7.3) réunies par un raccord lisse au limbe.
  const s=off*off*(1-cos*cos),q=r*r-s
  const t=cos>0&&q>0?off*cos+Math.sqrt(q):0,k=.0007,h=Math.max(0,k-Math.abs(R-t))/k
  return Math.max(R,t)+h*h*k*.25
}

export class Face{
  constructor(pack){
    const {arrays:a}=pack
    Object.assign(this,{pack,shapes:pack.shapes,rings:pack.rings,N:a.position.length/3})
    const N=this.N
    this.index=Object.fromEntries(pack.shapes.map((s,i)=>[s.name,i]))
    this.weights=new Float32Array(pack.shapes.length)
    this.neutral=Float32Array.from(a.position)
    this.joints=pack.joints.map(j=>[...j])
    this.radius=pack.eye.sclera
    const uvs=new Float32Array(a.uvIndex.length*2)
    a.uvIndex.forEach((u,i)=>{uvs[i*2]=a.uv[u*2]/65535;uvs[i*2+1]=a.uv[u*2+1]/65535})
    const one=this.one=level(a.quads,uvs,N)
    // Second niveau : orbites et lèvres.
    const sel=[],rest=[]
    // Le pavillon passe aussi au niveau fin, avec une marge : son relief s'annule avant le raccord.
    const K=a.masks.length/this.N,ear=q=>[0,1,2,3].some(k=>a.masks[a.quads[q*4+k]*K+10]>20)
    for(let f=0;f<one.F*4;f++)(a.refine[f>>2]||ear(f>>2)?sel:rest).push(f)
    const take=(list,src,n)=>{const r=new src.constructor(list.length*n);list.forEach((f,i)=>r.set(src.subarray(f*n,f*n+n),i*n));return r}
    const two=this.two=level(take(sel,one.child,4),take(sel,one.childUV,8),one.total)
    this.total=two.total
    this.quads=concat(take(rest,one.child,4),two.child)
    const uv=concat(take(rest,one.childUV,8),two.childUV)
    this.partFace=new Uint8Array(this.quads.length/4)
    rest.forEach((f,i)=>{this.partFace[i]=a.part[a.quads[(f>>2)*4]]})
    this.data=new Float32Array(this.total*4)     // x y z tension
    this.normal=new Float32Array(this.total)     // octaédrique 12+12 bits
    this.nacc=new Float32Array(this.total*3)
    this.setupMasks(a);this.split(uv);this.setupPartial(a)
    this.restArea=null
    this.lids=this.lidVertices(a)
    this.pose(this.weights,null,true)
    this.foldAmount=[1,1,1];this.setupFolds();this.setupWarp();this.setupMobile(a)
    this.pose(this.weights,null,true)
  }
  /** Peint la carte de pilosité du menton et des joues (canal 8) à partir d'une fonction de la position au repos, en mm. */
  stubble(fn){
    const a=this.pack.arrays,P=a.position,K=a.masks.length/this.N,p=new Float32Array(this.total*4);let any=false
    for(let v=0;v<this.N;v++)if(!a.part[v]){const lip=a.masks[v*K+3]/255,w=fn(P[v*3]*1e3,P[v*3+1]*1e3,P[v*3+2]*1e3)[0]*(1-Math.min(1,lip*2))*(a.masks[v*K+11]>50?0:1);p[v*4]=w*255;any||=w>0}
    if(any){evaluate(this.one,p);evaluate(this.two,p)}
    for(let v=0;v<this.total;v++)this.masks[v*16+8]=Math.max(0,Math.min(255,p[v*4]+.5))
  }
  setupMasks(a){
    const oral=this.oral(a),halo=this.halo(a),_=this.commissures(a),K=a.masks.length/this.N,out=this.masks=new Uint8Array(this.total*16),p=new Float32Array(this.total*4)
    for(let g=0;g<4;g++){
      for(let v=0;v<this.N;v++)for(let k=0;k<4;k++){
        const m=g*4+k
        p[v*4+k]=m<K?a.masks[v*K+m]:m===12?a.headWeight[v]:m===13?a.part[v]*80:((a.part[v]?oral[v*2+m-14]:m===15?halo[v]:this.ends[v])*255)
      }
      evaluate(this.one,p);evaluate(this.two,p)
      for(let v=0;v<this.total;v++)for(let k=0;k<4;k++)out[v*16+g*4+k]=Math.max(0,Math.min(255,p[v*4+k]+.5))
    }
  }
  /** Paires de sommets qui se touchent quand la bouche est fermée : lèvre haute, lèvre basse, écart au repos. */
  pairLips(a,jaw){
    const {N}=this,K=a.masks.length/N,P=a.position,up=[],low=[];this.pairs=[]
    for(let v=0;v<N;v++)if(!a.part[v]&&a.masks[v*K+3]>150)(jaw[v]<.0125?up:low).push(v)
    const best=(v,list)=>{let b=-1,m=.0016**2;for(const w of list){const q=(P[v*3]-P[w*3])**2+(P[v*3+1]-P[w*3+1])**2+(P[v*3+2]-P[w*3+2])**2;if(q<m){m=q;b=w}}return b}
    const add=(u,l)=>this.pairs.push([u,l,P[u*3]-P[l*3],P[u*3+1]-P[l*3+1],P[u*3+2]-P[l*3+2]])
    for(const u of up){const l=best(u,low);if(l>=0&&best(l,up)===u)add(u,l)}
    // Contact : la peau autour de la fente suit les lèvres qui se repoussent, de moins en moins loin du bord.
    const S=this.SLOTS=27,wide=.026,slot=x=>(x/wide+1)/2*(S-1),half=this.pairs.reduce((m,p)=>Math.max(m,Math.abs(P[p[0]*3])),0)
    this.slot=this.pairs.map(([u,l])=>slot((P[u*3]+P[l*3])/2));this.meet=[]
    const line=new Float32Array(S),lz=new Float32Array(S),n=new Float32Array(S);for(const [i,[u,l]] of this.pairs.entries())for(let s=0;s<S;s++){const k=Math.exp(-(((s-this.slot[i])/1.2)**2))+1e-6;line[s]+=(P[u*3+1]+P[l*3+1])/2*k;lz[s]+=(P[u*3+2]+P[l*3+2])/2*k;n[s]+=k}
    const paired=new Map(this.pairs.flatMap(([u,l])=>[[u,1],[l,-1]]))
    for(let v=0;v<N;v++)if(!a.part[v]){
      const x=P[v*3],s=Math.max(0,Math.min(S-1.001,slot(x))),i=s|0,f=s-i,y0=(line[i]/n[i])*(1-f)+(line[i+1]/n[i+1])*f,z0=(lz[i]/n[i])*(1-f)+(lz[i+1]/n[i+1])*f
      const dy=(P[v*3+1]-y0)*1e3,dz=(P[v*3+2]-z0)*1e3,off=Math.max(0,Math.abs(x)-half)*1e3,r=Math.hypot(dy,off*1.4,Math.max(0,-dz-4)*.8);if(r>16)continue
      const side=paired.get(v)??(jaw[v]<.0125?1:-1),w=paired.has(v)?1:Math.exp(-((r/7.5)**2))*(1-Math.max(0,(r-11)/5));if(w>.01)this.meet.push([v,i,f,side*w])
    }
  }
  /** Commissures : proximité du coin (0 à 1), et creux large où les lèvres s'enfoncent avant de se perdre dans la joue. */
  commissures(a){
    const {N}=this,P=a.position,ends=this.ends=new Float32Array(N),out=this.cornerFix=new Float32Array(N*3),soft=new Map()
    const ease=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
    const tips=[1,-1].map(s=>{const [u,l]=this.pairs.reduce((m,p)=>P[p[0]*3]*s>P[m[0]*3]*s?p:m);return [0,1,2].map(k=>(P[u*3+k]+P[l*3+k])/2)})
    for(let v=0;v<N;v++)if(!a.part[v]){
      const s=P[v*3]>0?1:-1,c=tips[s>0?0:1],x=(P[v*3]-c[0])*s*1e3,y=(P[v*3+1]-c[1])*1e3
      if((P[v*3+2]-c[2])*1e3<-9)continue
      ends[v]=1-ease(1,13,Math.hypot(x,y))
      const z=(P[v*3+2]-c[2])*1e3,w=(1-ease(3.5,10,Math.hypot(x-.5,y)));if(w>0&&a.masks[v*(a.masks.length/N)+4]<40&&z>-.8-.5*Math.max(0,x))soft.set(v,w)
      out[v*3+2]=-.0004*Math.exp(-(((x-1)/6)**2)-((y+.3*Math.max(0,x))/4.5)**2)
    }
    const near=new Map([...soft.keys()].map(v=>[v,new Set()]))
    for(let q=0;q<a.quads.length;q+=4)for(let k=0;k<4;k++){const v=a.quads[q+k],u=a.quads[q+(k+1)%4];if(soft.has(v)&&soft.has(u)){near.get(v).add(u);near.get(u).add(v)}}
    const mate=new Map(this.pairs.flatMap(([u,l])=>[[u,l],[l,u]]))
    this.corners=[...soft].filter(([v])=>near.get(v).size>2).map(([v,w])=>({v,w,lift:a.masks[v*(a.masks.length/N)+3]>20?0:1,near:[...near.get(v)],mate:mate.get(v)??-1}))
  }
  /** Lisse le coin des lèvres après sculpture. Deux sommets en contact avancent ensemble : la bouche reste fermée. */
  blendCorners(n){
    const L=this.corners,at=new Map(L.map((c,i)=>[c.v,i])),move=new Float32Array(L.length*3)
    for(let pass=0;pass<12;pass++){
      L.forEach((c,i)=>{for(let k=0;k<3;k++){let s=0;for(const u of c.near)s+=n[u*3+k];move[i*3+k]=(s/c.near.length-n[c.v*3+k])*.5*c.w*(k===1?c.lift:1)}})
      L.forEach((c,i)=>{const j=at.get(c.mate);for(let k=0;k<3;k++)n[c.v*3+k]+=c.mate<0?move[i*3+k]:j===undefined?0:(move[i*3+k]+move[j*3+k])/2})
    }
  }
  /** Langue : elle repose sur le plancher quand la mâchoire descend, puis se lève, se décale ou sort. */
  lick(weights){
    const a=this.pack.arrays,P=a.position,c=this.cage,g=this.tongue,jaw=Math.max(0,Math.min(1,weights[this.index.jaw_drop]))
    if(!this.muscle){this.muscle=[];for(let v=0;v<this.N;v++)if(a.part[v]===3){const t=Math.max(0,Math.min(1,(P[v*3+2]-.055)/.062));const deep=Math.max(0,.2345-P[v*3+1]),k=Math.max(0,Math.min(1,(.0145-deep)/.0085));this.muscle.push([v,t,P[v*3],deep,k*k*(3-2*k)])}}
    const {out,up,side}=g;if(jaw<.01&&!out&&!up&&!side)return
    for(const [v,t,x,deep,free] of this.muscle){
      const o=v*4,t2=t*t,mid=t*(1-t)*4,edge=Math.min(1,Math.abs(x)/.021)
      // Repos : le dos s'affaisse, le milieu se creuse, les bords restent contre les molaires.
      c[o+1]-=jaw*(.0085*mid+.0035*t2)*(1-.45*edge*edge)*(1-.8*Math.max(0,up))*(1-.6*out)
      c[o+2]-=jaw*.004*t2*(1-out)
      // Sortie : le dessous reste attaché au plancher ; le dessus passe sur les dents et la lèvre, puis retombe.
      c[o+2]+=out*free*.034*t2*(1-.12*edge*edge*t)
      const tip=t2*t2*t2;c[o+1]+=out*free*(deep*.45*t+.0095*t2-.0125*tip*out)
      c[o]-=x*out*free*.20*t2
      // Pointe vers le palais (+) ou plaquée en bas (−), et décalage latéral.
      c[o+1]+=up*free*(.0135*t2*t+.002*mid);c[o+2]-=Math.max(0,up)*free*.0065*t2
      c[o]+=side*free*.0095*t2;c[o+2]-=Math.abs(side)*.0012*t2
    }
  }
  /** Contact des lèvres : celles qui se croiseraient se repoussent, celles que la personne ferme se rejoignent vraiment. */
  press(c,weights){
    const S=this.SLOTS,x=this.index,sum=this.pushY??=new Float32Array(S),n=this.pushN??=new Float32Array(S),sz=this.pushZ??=new Float32Array(S)
    const jaw=weights?weights[x.jaw_drop]:0,near=weights?weights[x.lips_toward]:0,seal=jaw>.01?Math.max(0,Math.min(1,(near/jaw-.45)/.35)):0
    let any=false
    for(let pass=0;pass<2;pass++){
      sum.fill(0);n.fill(0);sz.fill(0);any=false
      for(let i=0;i<this.pairs.length;i++){
        const [u,l,,y,z]=this.pairs[i],g=(c[u*4+1]-c[l*4+1]-y)*1e3,dz=(c[u*4+2]-c[l*4+2]-z)*1e3
        // Négatif : croisées. Positif : jour à fermer, seulement si la bouche se veut close.
        const push=g<0?-g:-g*seal*(1-Math.max(0,Math.min(1,(g-5)/4)));if(Math.abs(push)>.05)any=true
        // Lèvres rentrées : deux rangées de sommets, la plus croisée commande.
        const k0=1+(g<0?-g*1.5:0),s=this.slot[i];for(let q=Math.max(0,Math.floor(s-3));q<=Math.min(S-1,Math.ceil(s+3));q++){const e=(q-s)/1.15,k=Math.exp(-e*e)*k0;sum[q]+=push*k;sz[q]+=(g<0?Math.min(0,dz+.4)*Math.min(1,-g):0)*k;n[q]+=k}
      }
      if(!any)return
      for(const [v,i,f,w] of this.meet){
        const a=n[i]>1e-4?sum[i]/n[i]:0,b=n[i+1]>1e-4?sum[i+1]/n[i+1]:0,za=n[i]>1e-4?sz[i]/n[i]:0,zb=n[i+1]>1e-4?sz[i+1]/n[i+1]:0,o=v*4
        c[o+1]+=(a*(1-f)+b*f)*.5e-3*w;c[o+2]-=(za*(1-f)+zb*f)*.4e-3*w
      }
    }
  }
  /** Lèvres collantes : presque fermées, elles se touchent au lieu de laisser un jour. */
  stick(weights){
    const c=this.cage
    this.press(c,weights)
    for(const [u,l,x,y,z] of this.pairs){
      const U=u*4,L=l*4,dx=c[U]-c[L]-x,dy=c[U+1]-c[L+1]-y,dz=c[U+2]-c[L+2]-z,gap=Math.hypot(dx,dy,dz)*1e3
      if(gap>2.2)continue
      const t=Math.max(0,(gap-.7)/1.5),k=.5*(1-t*t*(3-2*t)),lap=.00020*k*2
      c[U]-=dx*k;c[U+1]-=dy*k+lap;c[U+2]-=dz*k;c[L]+=dx*k;c[L+1]+=dy*k+lap;c[L+2]+=dz*k
    }
  }
  /** Lèvres étalées sur la peau voisine (quelques mm) : la couleur et le relief s'y fondent sans bord. */
  halo(a){
    const {N}=this,K=a.masks.length/N,P=a.position;let h=Float32Array.from({length:N},(_,v)=>a.part[v]?0:a.masks[v*K+3]/255)
    for(let pass=0;pass<14;pass++){
      const sum=new Float32Array(N),w=new Float32Array(N)
      for(let q=0;q<a.quads.length;q+=4)for(let k=0;k<4;k++){
        const v=a.quads[q+k],u=a.quads[q+(k+1)%4],l=Math.hypot(P[v*3]-P[u*3],P[v*3+1]-P[u*3+1],P[v*3+2]-P[u*3+2])*1e3,g=1/(.3+l*l)
        sum[v]+=h[u]*g;w[v]+=g;sum[u]+=h[v]*g;w[u]+=g
      }
      // Pas borné par la taille des mailles : la largeur du fondu ne dépend pas du maillage.
      h=h.map((x,v)=>w[v]?x+(sum[v]/w[v]-x)*.5:x)
    }
    return h
  }
  /** Dents : hauteur depuis la gencive (0) jusqu'au bord (1) et creux entre les couronnes. Repère aussi le bord interne des lèvres. */
  oral(a){
    const {N}=this,P=a.position,out=new Float32Array(N*2),d=new Float32Array(N).fill(1),near=Array.from({length:N},()=>new Set())
    for(let q=0;q<a.quads.length;q+=4)for(let k=0;k<4;k++){
      const v=a.quads[q+k];if(a.part[v]!==1)continue
      for(const w of [a.quads[q+(k+1)%4],a.quads[q+(k+3)%4]]){near[v].add(w);if(a.part[w]===2)d[v]=0}
    }
    const len=(v,w)=>Math.hypot(P[v*3]-P[w*3],P[v*3+1]-P[w*3+1],P[v*3+2]-P[w*3+2])
    for(let pass=0,moved=true;moved&&pass<40;pass++){moved=false;for(let v=0;v<N;v++)for(const w of near[v])if(a.part[w]===1){const t=d[w]+len(v,w);if(t<d[v]-1e-7){d[v]=t;moved=true}}}
    for(let v=0;v<N;v++)if(a.part[v]===1&&near[v].size){
      out[v*2]=Math.min(1,d[v]/.0085)
      let x=0,y=0,z=0,l=0;for(const w of near[v]){x+=P[w*3]-P[v*3];y+=P[w*3+1]-P[v*3+1];z+=P[w*3+2]-P[v*3+2];l+=len(v,w)}
      const px=P[v*3],pz=P[v*3+2]-.080,r=Math.hypot(px,pz)||1 // l'arcade tourne autour de ce centre : dehors = vers la joue
      out[v*2+1]=Math.min(1,Math.max(0,(x*px+z*pz)/r/l*2.6))
    }
    // Une couronne = un îlot d'émail. On garde son centre et sa direction le long de l'arcade.
    const seen=new Uint8Array(N);this.crowns=[]
    for(let v=0;v<N;v++)if(a.part[v]===1&&near[v].size&&!seen[v]){
      const ids=[v];seen[v]=1
      for(let i=0;i<ids.length;i++)for(const w of near[ids[i]])if(a.part[w]===1&&!seen[w]){seen[w]=1;ids.push(w)}
      const c=[0,1,2].map(k=>ids.reduce((s,i)=>s+P[i*3+k],0)/ids.length),r=Math.hypot(c[0],c[2]-.080)
      const y=ids.map(i=>P[i*3+1])
      this.crowns.push({ids:Uint16Array.from(ids),t:Float32Array.from(ids,i=>Math.min(1,.35+out[i*2])),along:[(c[2]-.080)/r,-c[0]/r],up:c[1]>.2325,y0:c[1]>.2325?Math.max(...y):Math.min(...y)})
    }
    // Bord interne des lèvres : la lèvre basse suit la mâchoire, la haute non.
    const jaw=new Float32Array(N),s=this.shapes[this.index.jaw_drop];for(let k=0;k<s.n;k++)jaw[a.shapeIndex[s.o+k]]=-a.shapeDelta[(s.o+k)*3+1]*s.s
    const K=a.masks.length/N,pick=(score,test)=>{let b=0,m=-1e9;for(let v=0;v<N;v++)if(!a.part[v]&&a.masks[v*K+3]>127&&test(v)){const q=score(v);if(q>m){m=q;b=v}}return b}
    this.pairLips(a,jaw)
    const mid=v=>Math.abs(P[v*3])<.0012
    this.rim=[pick(v=>-P[v*3+1],v=>mid(v)&&jaw[v]<.012),pick(v=>P[v*3+1],v=>mid(v)&&jaw[v]>.012),pick(v=>P[v*3],()=>true),pick(v=>-P[v*3],()=>true)]
    return out
  }
  /** Dents : largeur (contact ou diastème) et longueur des couronnes, dans le neutre. */
  crown(gap,long){
    const n=this.neutral
    for(const {ids,t,along:[ax,az],y0} of this.crowns){
      let cx=0,cz=0;for(const i of ids){cx+=n[i*3];cz+=n[i*3+2]}cx/=ids.length;cz/=ids.length
      ids.forEach((v,i)=>{const o=v*3,u=(n[o]-cx)*ax+(n[o+2]-cz)*az,k=u*(.17-.30*gap)*t[i];n[o]+=ax*k;n[o+2]+=az*k;n[o+1]+=(n[o+1]-y0)*(.14+.30*long)*t[i]})
    }
  }
  /** Ouverture de la bouche, repère du crâne : centre, demi-largeur, demi-hauteur. */
  mouth(){
    const [u,l,r,k]=this.rim.map(v=>[...this.data.subarray(v*4,v*4+3)])
    return {at:[(r[0]+k[0])/2,(u[1]+l[1])/2,(u[2]+l[2])/2],size:[Math.max(.002,(r[0]-k[0])/2-.003),Math.max(0,(u[1]-l[1])/2-.0002)]}
  }
  /** Sommets de rendu : un par couple (sommet, UV), les coutures sont dédoublées. */
  split(uv){
    const n=this.quads.length,map=new Map(),id=[],st=[],idx=new Uint32Array(n)
    for(let i=0;i<n;i++){
      const u=Math.round(uv[i*2]*65535),v=Math.round(uv[i*2+1]*65535),key=this.quads[i]+':'+(u*65536+v)
      let r=map.get(key)
      if(r===undefined){r=id.length;map.set(key,r);id.push(this.quads[i]);st.push(u,v)}
      idx[i]=r
    }
    // Couture entre les deux finesses : le grand quad reprend le sommet que le maillage fin pose au milieu
    // de son bord. Sans lui, une fente s'ouvre d'une image à l'autre et des pixels y scintillent.
    const t=this.two,mid=new Map(),name=(a,b)=>a<b?a*4194304+b:b*4194304+a
    for(let e=0;e<t.E;e++)if(t.f1[e]<0)mid.set(name(t.a[e],t.b[e]),t.count+t.F+e)
    const vertex=(q,u,v)=>{const key=q+':'+(u*65536+v);let r=map.get(key);if(r===undefined){r=id.length;map.set(key,r);id.push(q);st.push(u,v)}return r}
    const F=n/4,coarse=F-t.F*4,tri=[]
    for(let f=0;f<F;f++){
      const q=f*4,ring=[];let from=0
      for(let k=0;k<4;k++){
        ring.push(idx[q+k]);if(f>=coarse)continue
        const p=q+(k+1)%4,m=mid.get(name(this.quads[q+k],this.quads[p]));if(m===undefined)continue
        from=ring.length;ring.push(vertex(m,Math.round((uv[(q+k)*2]+uv[p*2])/2*65535),Math.round((uv[(q+k)*2+1]+uv[p*2+1])/2*65535)))
      }
      for(let i=1;i<ring.length-1;i++)tri.push(ring[from],ring[(from+i)%ring.length],ring[(from+i+1)%ring.length])
    }
    this.render={ids:Uint32Array.from(id),uv:Uint16Array.from(st),tri:Uint32Array.from(tri)}
  }
  lidVertices(a){
    const out=[],K=a.masks.length/this.N
    for(let v=0;v<this.N;v++){
      if(a.part[v])continue
      const x=a.position[v*3],side=x>0?2:3,j=this.joints[side]
      const dx=x-j[0],dy=a.position[v*3+1]-j[1],dz=a.position[v*3+2]-j[2],d=Math.hypot(dx,dy,dz)
      if(dz<.003||d>this.radius+.0042||a.masks[v*K+9]<40)continue
      const gap=d-eyeRadius(this.radius,dz/d)
      out.push({v,side,gap:Math.max(.00012,Math.min(.0011,gap*.55))})
    }
    return out
  }
  /** Listes réduites : tout ce que les paupières peuvent toucher. */
  setupPartial(a){
    const hot=new Uint8Array(this.total),names=/^(eyes_|lid_|upper_lid)/
    this.eyeShapes=new Uint8Array(this.shapes.length)
    this.shapes.forEach((s,i)=>{if(names.test(s.name)){this.eyeShapes[i]=1;for(let k=0;k<s.n;k++)hot[a.shapeIndex[s.o+k]]=1}})
    // La tension d'un sommet dépend des quads voisins : un anneau de plus.
    const seed=hot.slice(0,this.N)
    for(let q=0;q<a.quads.length;q+=4)if([0,1,2,3].some(k=>seed[a.quads[q+k]]))for(let k=0;k<4;k++)hot[a.quads[q+k]]=1
    const shrink=t=>{
      const faces=[],edges=[],touched=new Uint8Array(t.count)
      const f=new Uint8Array(t.F)
      for(let i=0;i<t.F;i++){const q=i*4;if(hot[t.quads[q]]||hot[t.quads[q+1]]||hot[t.quads[q+2]]||hot[t.quads[q+3]]){f[i]=1;for(let k=0;k<4;k++)touched[t.quads[q+k]]=1}}
      // Les accumulateurs exigent toutes les faces voisines des sommets modifiés.
      for(let i=0;i<t.F;i++){const q=i*4;if(touched[t.quads[q]]||touched[t.quads[q+1]]||touched[t.quads[q+2]]||touched[t.quads[q+3]]){faces.push(i);hot[t.count+i]=f[i]}}
      for(let e=0;e<t.E;e++)if(touched[t.a[e]]||touched[t.b[e]]){edges.push(e);hot[t.count+t.F+e]=1}
      const verts=[...t.verts].filter(v=>touched[v]);for(const v of verts)hot[v]=1
      return {faces:Uint32Array.from(faces),edges:Uint32Array.from(edges),verts:Uint32Array.from(verts)}
    }
    // Un sommet de niveau 1 est écrasé par le lissage : garder la cage intacte.
    this.tongue={out:0,up:0,side:0};this.cage=new Float32Array(this.N*4)
    this.p1=shrink(this.one);this.p2=shrink(this.two)
    this.mid=new Float32Array(this.one.total*4)
    const faces=[],mark=new Uint8Array(this.total)
    for(let f=0;f<this.quads.length/4;f++){const q=f*4;if([0,1,2,3].some(k=>hot[this.quads[q+k]]))for(let k=0;k<4;k++)mark[this.quads[q+k]]=1}
    for(let f=0;f<this.quads.length/4;f++){const q=f*4;if([0,1,2,3].some(k=>mark[this.quads[q+k]]))faces.push(f)}
    this.nFaces=Uint32Array.from(faces)
    this.nVerts=Uint32Array.from({length:this.total},(_,i)=>i).filter(i=>mark[i])
    this.allFaces=range(this.quads.length/4);this.allVerts=range(this.total)
  }
  /** Tout ce qu'une expression peut déplacer. Le crâne, le cou et l'arrière des dents gardent leur calcul du neutre. */
  setupMobile(a){
    const hot=new Uint8Array(this.total),N=this.N,t1=this.one,t2=this.two
    this.shapes.forEach(s=>{for(let k=0;k<s.n;k++)hot[a.shapeIndex[s.o+k]]=1})
    for(const p of this.pairs)hot[p[0]]=hot[p[1]]=1
    for(const p of this.meet)hot[p[0]]=1
    for(const l of this.lids)hot[l.v]=1
    for(let v=0;v<N;v++)if(a.part[v]===3)hot[v]=1
    // La tension d'un sommet dépend des quads voisins : un anneau de plus.
    const seed=hot.slice(0,N)
    for(let q=0;q<a.quads.length;q+=4)if(seed[a.quads[q]]||seed[a.quads[q+1]]||seed[a.quads[q+2]]||seed[a.quads[q+3]])for(let k=0;k<4;k++)hot[a.quads[q+k]]=1
    const reach=t=>{
      const touched=new Uint8Array(t.count),faces=[],edges=[],Q=t.quads
      for(let i=0;i<t.F;i++){const q=i*4;if(hot[Q[q]]||hot[Q[q+1]]||hot[Q[q+2]]||hot[Q[q+3]]){hot[t.count+i]=1;for(let k=0;k<4;k++)touched[Q[q+k]]=1}}
      for(let i=0;i<t.F;i++){const q=i*4;if(touched[Q[q]]||touched[Q[q+1]]||touched[Q[q+2]]||touched[Q[q+3]])faces.push(i)}
      for(let e=0;e<t.E;e++)if(touched[t.a[e]]||touched[t.b[e]]){edges.push(e);hot[t.count+t.F+e]=1}
      const verts=t.verts.filter(v=>touched[v]);for(let v=0;v<t.count;v++)if(touched[v])hot[v]=1
      // Les bords ouverts (dents, sac buccal) ne sont pas lissés, mais ils bougent : à recopier aussi.
      return {faces:Uint32Array.from(faces),edges:Uint32Array.from(edges),verts,open:range(t.count).filter(v=>touched[v]&&t.fixed[v])}
    }
    this.m1=reach(t1);reach(t2)
    for(const v of this.folds.v)hot[v]=1
    for(const s of [2,3])for(const v of this.orbit[s])hot[v]=1
    const Q=this.quads,n=Q.length/4,mark=new Uint8Array(this.total),faces=[]
    for(let f=0;f<n;f++){const q=f*4;if(hot[Q[q]]||hot[Q[q+1]]||hot[Q[q+2]]||hot[Q[q+3]])for(let k=0;k<4;k++)mark[Q[q+k]]=1}
    for(let f=0;f<n;f++){const q=f*4;if(mark[Q[q]]||mark[Q[q+1]]||mark[Q[q+2]]||mark[Q[q+3]])faces.push(f)}
    this.mFaces=Uint32Array.from(faces);this.mVerts=this.allVerts.filter(v=>mark[v])
  }
  /** Plis en vraie géométrie : tracés en mm autour du globe ou du visage, plus fins que la cage GNM. */
  setupFolds(){
    const lines=[],d=this.data,E=this.joints
    // [côté, tracé, profil(distance signée en mm), pilote]
    for(const s of [1,-1]){
      const j=E[s>0?2:3],o=([x,y])=>[(j[0]*s*1e3+x)*s,j[1]*1e3+y]
      // Pli palpébral : creux net, tissu préaponévrotique qui surplombe.
      lines.push([s,[[-9.2,4],[-6.5,5.6],[-1.5,7.4],[4,7.5],[9.5,5],[14.5,.2]].map(o),t=>-.52*Math.exp(-((t/.95)**2))+(t>0?0:.08*Math.exp(-(((t+1.6)/1.1)**2))),s>0?0:1],[s,[[-9.2,4],[-6.5,5.6],[-1.5,7.4],[4,7.5],[9.5,5],[14.5,.2]].map(o),t=>t>0?.62*Math.exp(-(((t-2.3)/2)**2)):0,s>0?5:6])
      // Sillon palpébro-malaire et poche infra-orbitaire.
      lines.push([s,[[-12,-5],[-7,-9],[0,-11.3],[7,-10.6],[12.5,-7.5]].map(o),t=>-.30*Math.exp(-((t/1.5)**2))+.22*Math.exp(-(((t-2.8)/2)**2)),2])
      lines.push([s,[[18.5*s,262],[24.5*s,252],[30*s,241],[33*s,230]],t=>-.80*Math.exp(-((t/2.7)**2))+.45*Math.exp(-(((t-4.2)/3)**2)),s>0?3:4])
    }
    const catmull=(P,n)=>{const out=[];for(let i=0;i<=n;i++){const u=i/n*(P.length-1),k=Math.min(P.length-2,Math.floor(u)),f=u-k,g=q=>P[Math.max(0,Math.min(P.length-1,q))];out.push([0,1].map(c=>{const a=g(k-1)[c],b=g(k)[c],e=g(k+1)[c],h=g(k+2)[c];return .5*(2*b+(e-a)*f+(2*a-5*b+4*e-h)*f*f+(3*b-a-3*e+h)*f**3)}))}return out}
    const V=[],A=[],N=[]
    for(const [s,pts,profile,driver] of lines){
      const c=catmull(pts,48)
      for(let v=0;v<this.total;v++){
        const x=d[v*4]*1e3,y=d[v*4+1]*1e3
        if(d[v*4+2]<.075||this.masks[v*16+4]>30||this.masks[v*16+13]>10||x*s<5||y<220||y>322)continue
        let best=99,at=0
        for(let i=0;i<c.length;i++){const e=(x-c[i][0])**2+(y-c[i][1])**2;if(e<best*best){best=Math.sqrt(e);at=i}}
        if(best>7)continue
        const a=c[Math.max(0,at-1)],b=c[Math.min(c.length-1,at+1)],tx=b[0]-a[0],ty=b[1]-a[1],l=Math.hypot(tx,ty)
        // Côté positif : au-dessus du pli, ou vers la joue pour le sillon nasogénien.
        let side=((x-c[at][0])*-ty+(y-c[at][1])*tx)/l*s;if(driver===3||driver===4)side=-side
        const fade=Math.sin(Math.PI*Math.min(1,Math.max(0,at/48*.94+.03)))**.55,k=profile(Math.sign(side)*best)*fade
        if(Math.abs(k)<.004)continue
        const e=this.normal[v],f=[Math.floor(e/4096)/4095*2-1,e%4096/4095*2-1],n=[f[0],f[1],1-Math.abs(f[0])-Math.abs(f[1])],m=Math.hypot(...n)
        V.push(v);A.push(k*1e-3,driver);N.push(n[0]/m,n[1]/m,n[2]/m)
      }
    }
    this.pinna(V,A,N)
    this.folds={v:Uint32Array.from(V),a:Float32Array.from(A),n:Float32Array.from(N),gain:new Float32Array(8)}
    const lid=i=>[0,1,5,6].includes(A[i*2+1]),all=V.map((_,i)=>i);this.folds.lid=all.filter(lid);this.folds.rest=all.filter(i=>!lid(i))
  }
  /** Relief du pavillon : anthélix et sa fourche, gouttière, tragus, antitragus, conque, lobe. Tracés en vue de côté, dixièmes de mm environ. */
  pinna(V,A,N){
    const d=this.data,c=[.076,(this.joints[2][1]+this.joints[3][1])/2-.030,(this.joints[2][2]+this.joints[3][2])/2-.078]
    const ridge=(pts,w,k,fade=.5)=>({pts,w,k,fade}),spot=(x,y,r,k)=>({pts:[[x,y]],w:r,k})
    const marks=[
      ridge([[452,196],[385,190],[330,232],[308,310],[312,400],[345,490],[395,555]],15,-1.7),   // gouttière scaphoïde
      ridge([[480,160],[385,146],[300,192],[264,290],[272,410],[318,520]],17,.75),               // bourrelet de l'hélix
      ridge([[448,512],[402,478],[368,425],[356,365],[366,318]],21,1.75,.35),                    // anthélix
      ridge([[366,330],[368,280],[392,232]],17,1.35),ridge([[366,330],[412,298],[474,284]],15,1.35), // sa fourche
      spot(424,254,26,-1.0),                                                                       // fossette triangulaire
      ridge([[512,318],[486,350],[440,376]],13,1.0),                                             // racine de l'hélix
      spot(462,425,46,-2.2),spot(470,318,20,-.9),                                                // conque
      spot(474,502,19,1.3),spot(512,498,13,-1.7),spot(552,418,24,2.0),spot(556,356,15,-.8),      // antitragus, incisure, tragus
      spot(500,585,52,1.0),ridge([[606,560],[606,625],[588,672]],14,-1.1)                        // lobe et sa jonction
    ]
    for(let v=0;v<this.total;v++){
      const ear=this.masks[v*16+10];if(ear<40)continue
      const s=d[v*4]>0?1:-1,x=450+((-(d[v*4]*s)+c[0])*.208+(d[v*4+2]-c[2])*.978)/.00011,y=400-(d[v*4+1]-c[1])/.00011
      const e=this.normal[v],f=[Math.floor(e/4096)/4095*2-1,e%4096/4095*2-1],n=[f[0],f[1],1-Math.abs(f[0])-Math.abs(f[1])]
      if(n[2]<0){const a=n[0];n[0]=(1-Math.abs(n[1]))*Math.sign(a||1);n[1]=(1-Math.abs(a))*Math.sign(n[1]||1)}
      const m=Math.hypot(...n),face=Math.max(0,Math.min(1,(n[0]*s/m+.05)/.45));if(!face)continue
      let k=0,hollow=0
      for(const {pts,w,k:h,fade} of marks){
        let best=1e9,at=0
        if(pts.length<2)best=Math.hypot(x-pts[0][0],y-pts[0][1])
        else for(let i=0;i<pts.length-1;i++){
          const [ax,ay]=pts[i],bx=pts[i+1][0]-ax,by=pts[i+1][1]-ay,u=Math.max(0,Math.min(1,((x-ax)*bx+(y-ay)*by)/(bx*bx+by*by))),r=Math.hypot(x-ax-bx*u,y-ay-by*u)
          if(r<best){best=r;at=(i+u)/(pts.length-1)}
        }
        const q=h*Math.exp(-((best/w)**2))*(fade?Math.sin(Math.PI*(at*.9+.05))**fade:1);k+=q;if(q<0)hollow-=q
      }
      k*=face*Math.min(1,(ear-40)/120);if(Math.abs(k)<.01)continue
      V.push(v);A.push(k*1e-3,7);N.push(n[0]/m,n[1]/m,n[2]/m)
      this.masks[v*16]*=1-.38*Math.min(1,hollow*face/1.6)
    }
  }
  /** Peau de l'orbite, au niveau fin, et bords à garder hors du globe. */
  setupWarp(){
    this.lid={2:{...lidDefaults},3:{...lidDefaults}}
    const d=this.data,mark=new Uint8Array(this.total);this.orbit={};this.dry={};this.below={};this.bent={};this.hidden={2:0,3:0};this.rims={};this.shapeOf={}
    for(const side of [2,3]){
      const j=this.joints[side],s=side===2?1:-1,list=[],rim=[]
      for(let v=0;v<this.total;v++){
        const o=v*4,u=(d[o]-j[0])*s*1e3,y=(d[o+1]-j[1])*1e3,z=(d[o+2]-j[2])*1e3
        if(this.masks[v*16+13]>10||z<(u>14?-14:-4)||u<-29||u>29||y<-18||y>21)continue
        list.push(v);mark[v]=1
        const l=Math.hypot(u,y,z);if(z>.5&&l>this.radius*1e3-.02&&l<this.radius*1e3+4&&Math.hypot(u,y)<19)rim.push(v)
      }
      // Peau (255) ou doublure muqueuse (0) : seule la peau suit la membrane jusque sous un repli.
      this.dry[side]=Uint8Array.from(list,v=>Math.max(0,Math.min(255,(70-this.masks[v*16+4])*6)))
      // Peau de la paupière basse, repérée œil ouvert : une fois fermé, les deux bords se confondent.
      const m=this.margins(side),L=m.x1-m.x0
      this.below[side]=Uint8Array.from(list,v=>{
        const u=(d[v*4]-j[0])*s*1e3,t=Math.max(0,Math.min(1,(u-m.x0)/L)),f=Math.acos(1-2*t)/Math.PI*23,i=Math.min(22,f|0),h=f-i,T=m.table
        const mid=((T[i*2]+T[i*2+1])*(1-h)+(T[i*2+2]+T[i*2+3])*h)/2;return (d[v*4+1]-j[1])*1e3<mid?255:0})
      this.orbit[side]=Uint32Array.from(list);this.bent[side]=new Float32Array(list.length*3);this.rims[side]=Uint32Array.from(rim)
    }
    // Les normales de toute l'orbite suivent la déformation, même en mise à jour partielle.
    const faces=new Set(this.nFaces),verts=new Uint8Array(this.total);for(const v of this.nVerts)verts[v]=1
    const Q=this.quads,n=Q.length/4
    for(let f=0;f<n;f++)if([0,1,2,3].some(k=>mark[Q[f*4+k]]))for(let k=0;k<4;k++)verts[Q[f*4+k]]=1
    for(let f=0;f<n;f++)if([0,1,2,3].some(k=>verts[Q[f*4+k]]))faces.add(f)
    this.nFaces=Uint32Array.from(faces).sort();this.nVerts=this.allVerts.filter(v=>verts[v])
  }
  warp(gaze){
    if(!this.orbit)return
    const d=this.data,R=this.radius
    for(const side of [2,3]){
      const j=this.joints[side],s=side===2?1:-1
      const D=design(this.margins(side),this.lid[side])
      apply(d,this.orbit[side],j,s,R*1e3,D);this.hidden[side]=drape(d,this.orbit[side],j,s,R*1e3,D,this.lid[side].full,this.dry[side],this.bent[side])
      slide(d,this.orbit[side],j,s,D,(this.shut?.[side]??0)*(this.corner??1),this.below[side])
    }
    this.creases()
    for(const side of [2,3]){
      const j=this.joints[side],g=gaze?.[side]??[0,0,1]
      // La cornée dépasse du globe de 1,3 mm : toute la paupière qui la recouvre se bombe et la bosse suit le regard.
      const over=this.orbit[side],gain=(this.corneaBump??1.3)*.00125
      if(gain)for(let i=0;i<over.length;i++){
        const o=over[i]*4,z=d[o+2]-j[2];if(z<0)continue
        const x=d[o]-j[0],y=d[o+1]-j[1],l=Math.sqrt(x*x+y*y+z*z),c=(x*g[0]+y*g[1]+z*g[2])/l
        if(c<.6||l>R+.0084)continue
        const e=(l-eyeRadius(R,c))*1e3;if(e<.15||e>7)continue // le bord libre reste au contact, la peau épaisse amortit
        const a=Math.min(1,(e-.15)/1.1),t=Math.max(0,Math.min(1,(e-2)/5)),k=1+gain*this.free(side,x*1e3)*Math.exp(-(1-c)/.075)*a*a*(3-2*a)*(1-t*t*(3-2*t))/l
        d[o]=j[0]+x*k;d[o+1]=j[1]+y*k;d[o+2]=j[2]+z*k
      }
      // Dernière passe de contact : la cornée soulève la paupière qui la recouvre.
      const list=this.rims[side]
      for(let i=0;i<list.length;i++){
        const o=list[i]*4,x=d[o]-j[0],y=d[o+1]-j[1],z=d[o+2]-j[2],l=Math.sqrt(x*x+y*y+z*z)
        if(z<=0||l>R+.0035)continue
        const min=eyeRadius(R,(x*g[0]+y*g[1]+z*g[2])/l)+.00010
        if(l<min&&z>0){const k=min/l;d[o]=j[0]+x*k;d[o+1]=j[1]+y*k;d[o+2]=j[2]+z*k}
      }
    }
  }
  /** Plis des paupières, posés après la membrane pour rester indépendants du bourrelet. */
  creases(){const {folds:f,data:d}=this,g=f.gain;for(const i of f.lid){const o=f.v[i]*4,k=f.a[i*2]*g[f.a[i*2+1]],n=i*3;d[o]+=f.n[n]*k;d[o+1]+=f.n[n+1]*k;d[o+2]+=f.n[n+2]*k}}
  furrow=[0,0,0,0]
  applyFolds(w){
    const {folds:f,index:x,data:d}=this;if(!f)return
    const [lid,bag,naso]=this.foldAmount
    const g=f.gain,W=(n,s)=>Math.max(0,w[x[n+s]]||0)
    ;['l','r'].forEach((s,i)=>{
      g[i]=lid*Math.max(.12,1-.85*Math.min(1,W('eyes_closed_',s))-.55*W('eyes_look_down_',s)+.25*W('upper_lid_raiser_',s))
      g[5+i]=g[i]*Math.min(1,this.lid?.[2+i].full??1)
      g[3+i]=naso*Math.min(1.3,.16+1.5*W('lip_corner_puller_',s)+.9*W('nose_wrinkler_',s)+.6*W('upper_lip_raiser_',s)+.5*W('cheek_raiser_',s))
    })
    // Muscles qui creusent le front (relevés) et la glabelle (froncés), à gauche puis à droite.
    ;['l','r'].forEach((s,i)=>{this.furrow[i]=Math.min(1.1,.65*W('inner_brow_raiser_',s)+.55*W('outer_brow_raiser_',s));this.furrow[2+i]=Math.min(1.1,W('brow_lowerer_',s)+.35*W('nose_wrinkler_',s))})
    g[7]=this.earRelief??1
    g[2]=bag*(.7+.5*(W('cheek_raiser_','l')+W('cheek_raiser_','r')))
    for(const i of f.rest){const o=f.v[i]*4,k=f.a[i*2]*g[f.a[i*2+1]],n=i*3;d[o]+=f.n[n]*k;d[o+1]+=f.n[n+1]*k;d[o+2]+=f.n[n+2]*k}
  }
  setIdentity(identity,coeffs,sculpt){
    this.fresh=false
    const n=this.neutral;n.set(this.pack.arrays.position)
    this.joints=this.pack.joints.map(j=>[...j]);this.radius=this.pack.eye.sclera
    identity?.comps.forEach((c,i)=>{
      const w=coeffs[i]||0
      if(!w)return
      if(c.mesh){const b=identity.arrays['c'+i],s=c.s*w;for(let k=0;k<n.length;k++)n[k]+=b[k]*s}
      c.joints.forEach((j,k)=>{for(let q=0;q<3;q++)this.joints[k][q]+=j[q]*w})
      this.radius+=c.radius*w
    })
    // Les réglages par zone s'ajoutent à l'identité, dans le même neutre.
    if(sculpt)this.radius*=(this.sculpt??=sculptor(this.pack))(sculpt,n,this.joints)
    if(this.cornerFix){for(let k=0;k<n.length;k++)n[k]+=this.cornerFix[k];this.blendCorners(n)}
    if(this.crowns)this.crown(sculpt?.teethGap??0,sculpt?.teethLong??0)
    this.restArea=null
  }
  /** gaze : direction de chaque globe {2:[x,y,z],3:[…]}. Rend 'full' ou 'eyes'. */
  pose(weights,gaze,full=false){
    const {cage,neutral,N,data,pack:{arrays:a}}=this
    // Toutes les expressions actives sont réappliquées : la cage est peu coûteuse.
    for(let v=0,o=0,i=0;v<N;v++,o+=4,i+=3){cage[o]=neutral[i];cage[o+1]=neutral[i+1];cage[o+2]=neutral[i+2]}
    this.shapes.forEach((s,i)=>{
        const w=weights[i]
        if(Math.abs(w)<.0005)return
        const k=w*s.s
        for(let j=s.o,e=s.o+s.n;j<e;j++){const v=a.shapeIndex[j]*4,d=j*3;cage[v]+=a.shapeDelta[d]*k;cage[v+1]+=a.shapeDelta[d+1]*k;cage[v+2]+=a.shapeDelta[d+2]*k}
    })
    this.shut={2:Math.max(0,Math.min(1,weights[this.index.eyes_closed_l]/1.1)),3:Math.max(0,Math.min(1,weights[this.index.eyes_closed_r]/1.1))}
    this.stick(weights);this.lick(weights)
    if(gaze)this.collide(gaze)
    this.strain()
    // Le neutre a changé : tout. Sinon une expression ne recalcule que ce qu'elle peut déplacer.
    const whole=full&&!this.fresh,part=full?this.m1:this.p1
    if(whole){
      data.set(cage)
      evaluate(this.one,data)
      this.mid.set(data.subarray(0,this.mid.length))
      evaluate(this.two,data)
    }else{
      // Reprendre la cage pour toutes les entrées lues, puis restaurer le niveau 1.
      const {one}=this,mid=this.mid,tmp=this.tmp??=new Float32Array(one.total*4)
      tmp.set(cage)
      evaluate(one,tmp,part)
      const put=v=>{const o=v*4;mid[o]=tmp[o];mid[o+1]=tmp[o+1];mid[o+2]=tmp[o+2];mid[o+3]=tmp[o+3]}
      for(const v of part.verts)put(v)
      if(part.open)for(const v of part.open)put(v)
      for(const f of part.faces)put(one.count+f)
      for(const e of part.edges)put(one.count+one.F+e)
      data.set(mid)
      evaluate(this.two,data,this.two.all)
    }
    this.applyFolds(weights);this.warp(gaze)
    if(whole)this.normals(this.allFaces,this.allVerts)
    else if(full)this.normals(this.mFaces,this.mVerts)
    else this.normals(this.nFaces,this.nVerts)
    if(whole&&this.m1)this.fresh=true
  }
  /** Part de peau libre : le canthus interne est tenu à l'os par son tendon, la cornée ne le soulève pas. */
  free(side,x){
    if(!this.anchor){
      // Le sommet de la cage le plus proche du canthus, au repos : il suit la morphologie, jamais le regard.
      this.anchor={};for(const e of [2,3]){const s=e===2?1:-1,j=this.pack.joints[e];let best=1e9;for(const {v,side:q} of this.lids)if(q===e){const u=(this.pack.arrays.position[v*3]-j[0])*s*1e3;if(u<best){best=u;this.anchor[e]=v}}}
    }
    const s=side===2?1:-1,c=(this.neutral[this.anchor[side]*3]-this.joints[side][0])*s*1e3,t=Math.max(0,Math.min(1,(x*s-c-ANCHOR[0])/ANCHOR[1]));return t*t*(3-2*t)
  }
  collide(gaze){
    const {cage,radius,joints}=this
    for(let i=0;i<this.lids.length;i++){
      const {v,side,gap}=this.lids[i],j=joints[side],g=gaze[side],o=v*4
      const x=cage[o]-j[0],y=cage[o+1]-j[1],z=cage[o+2]-j[2],d=Math.hypot(x,y,z)
      if(d>radius+.0042)continue
      const f=this.free(side,x*1e3),min=radius+(eyeRadius(radius,(x*g[0]+y*g[1]+z*g[2])/d)-radius)*f+gap*(.25+.75*f)
      if(d<min){const s=min/d;cage[o]=j[0]+x*s;cage[o+1]=j[1]+y*s;cage[o+2]=j[2]+z*s}
    }
  }
  /** Rapport d'aire entre la peau courante et la peau au repos : <0 comprimée, >0 étirée. */
  strain(){
    const {cage,N,pack:{arrays:{quads}}}=this,F=this.pack.faces[0]
    const area=this.area??=new Float32Array(N);area.fill(0)
    const measure=(p,s)=>{
      for(let f=0;f<F;f++){
        const q=f*4,A=quads[q]*s,B=quads[q+1]*s,C=quads[q+2]*s,D=quads[q+3]*s
        const ax=p[C]-p[A],ay=p[C+1]-p[A+1],az=p[C+2]-p[A+2],bx=p[D]-p[B],by=p[D+1]-p[B+1],bz=p[D+2]-p[B+2]
        const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,S=Math.sqrt(x*x+y*y+z*z)
        area[quads[q]]+=S;area[quads[q+1]]+=S;area[quads[q+2]]+=S;area[quads[q+3]]+=S
      }
    }
    if(!this.restArea){measure(this.neutral,3);this.restArea=Float32Array.from(area);area.fill(0)}
    measure(cage,4)
    for(let v=0;v<N;v++){const r=this.restArea[v];cage[v*4+3]=r>0?Math.max(-1,Math.min(1,area[v]/r-1)):0}
  }
  normals(faces,verts){
    const {data:p,quads,nacc,normal}=this
    for(let i=0;i<verts.length;i++){const o=verts[i]*3;nacc[o]=nacc[o+1]=nacc[o+2]=0}
    for(let i=0;i<faces.length;i++){
      const q=faces[i]*4,a=quads[q],b=quads[q+1],c=quads[q+2],d=quads[q+3],A=a*4,B=b*4,C=c*4,D=d*4
      const ax=p[C]-p[A],ay=p[C+1]-p[A+1],az=p[C+2]-p[A+2],bx=p[D]-p[B],by=p[D+1]-p[B+1],bz=p[D+2]-p[B+2]
      const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
      nacc[a*3]+=x;nacc[a*3+1]+=y;nacc[a*3+2]+=z;nacc[b*3]+=x;nacc[b*3+1]+=y;nacc[b*3+2]+=z
      nacc[c*3]+=x;nacc[c*3+1]+=y;nacc[c*3+2]+=z;nacc[d*3]+=x;nacc[d*3+1]+=y;nacc[d*3+2]+=z
    }
    // Repli aplati : la pente de la membrane remplace celle des faces retournées.
    if(this.orbit)for(const side of [2,3]){
      const list=this.orbit[side],b=this.bent[side]
      for(let n=0;n<list.length;n++){const k=b[n*3+2];if(!k)continue
        const o=list[n]*3,l=Math.sqrt(nacc[o]**2+nacc[o+1]**2+nacc[o+2]**2)||1e-20,x=b[n*3],y=b[n*3+1],e=l*Math.min(1,k*1.4)/Math.sqrt(x*x+y*y+1),q=1-Math.min(1,k*1.4)
        nacc[o]=nacc[o]*q+x*e;nacc[o+1]=nacc[o+1]*q+y*e;nacc[o+2]=nacc[o+2]*q+e}
    }
    for(let i=0;i<verts.length;i++){
      const v=verts[i],o=v*3,x=nacc[o],y=nacc[o+1],z=nacc[o+2],s=1/(Math.abs(x)+Math.abs(y)+Math.abs(z)+1e-20)
      let u=x*s,w=y*s
      if(z<0){const t=u;u=(1-Math.abs(w))*(t<0?-1:1);w=(1-Math.abs(t))*(w<0?-1:1)}
      normal[v]=((u*2047.5+2048)|0)*4096+((w*2047.5+2048)|0)
    }
  }
  /** Bords libres en millimètres autour du centre du globe, 24 abscisses resserrées aux coins. */
  /** Surplomb du pli devant le bord supérieur, en mm : les cils s'inclinent pour en sortir. */
  overhang(side){
    const m=this.margins(side),j=this.joints[side],d=this.data,s=side===2?1:-1,mid=(m.x0+m.x1)/2,edge=[],skin=[]
    for(const v of this.orbit[side]){
      const o=v*4,u=(d[o]-j[0])*s*1e3;if(Math.abs(u-mid)>7)continue
      const z=(d[o+2]-j[2])*1e3;if(z<6)continue
      let i=0;while(i<22&&m.x0+(m.x1-m.x0)*spread[i+1]<u)i++
      const h=(d[o+1]-j[1])*1e3-m.table[i*2];if(Math.abs(h)<.7)edge.push(z);else if(h>.7&&h<4)skin.push(z)
    }
    if(!edge.length||!skin.length)return 0
    const top=a=>a.sort((x,y)=>x-y)[Math.floor(a.length*.95)]
    return top(skin)-top(edge)+7*this.hidden[side]
  }
  margins(side){
    const ring=this.rings[side===2?'L':'R'],j=this.joints[side],d=this.data,n=ring.length
    const p=ring.map(v=>{const o=v*4;return [(d[o]-j[0])*1e3,(d[o+1]-j[1])*1e3]})
    let inner=0,outer=0
    const s=side===2?1:-1
    p.forEach((q,i)=>{if(q[0]*s<p[inner][0]*s)inner=i;if(q[0]*s>p[outer][0]*s)outer=i})
    const walk=dir=>{const r=[];for(let i=inner;;i=(i+dir+n)%n){r.push(p[i]);if(i===outer)break}return r}
    let A=walk(1),B=walk(-1)
    const mean=l=>l.reduce((t,q)=>t+q[1],0)/l.length
    if(mean(A)<mean(B))[A,B]=[B,A]
    const x0=p[inner][0]*s,x1=p[outer][0]*s,out=new Float32Array(48)
    const at=(l,x)=>{for(let i=1;i<l.length;i++){const a=l[i-1][0]*s,b=l[i][0]*s;if(x<=b||i===l.length-1){const t=b===a?0:Math.max(0,Math.min(1,(x-a)/(b-a)));return l[i-1][1]+(l[i][1]-l[i-1][1])*t}}}
    for(let i=0;i<24;i++){const x=x0+(x1-x0)*spread[i];out[i*2]=at(A,x);out[i*2+1]=at(B,x)}
    return {table:out,x0,x1,corner:p[inner][1]}
  }
}
const ANCHOR=[3,9] // mm : début et longueur de la zone où la paupière redevient libre
const concat=(a,b)=>{const r=new a.constructor(a.length+b.length);r.set(a);r.set(b,a.length);return r}
