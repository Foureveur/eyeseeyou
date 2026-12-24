// Visage depuis une photo. Tout se passe dans la page : la photo est lue, mesurée, puis oubliée.
// 1. MediaPipe pose 468 repères. 2. On cherche la caméra, la morphologie (espace GNM + réglages de
// l'atelier) et l'expression qui expliquent le mieux ces repères. 3. L'expression est jetée, le visage reste.
import {hairStyles} from './hair.js'
import {sculptor,sculptKeys,boneKeys} from './sculpt.js'
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),url=p=>new URL(p,import.meta.url).href
const files={bundle:'../assets/vision/vision_bundle.js',loader:'../assets/vision/wasm/vision_wasm_internal.js',wasm:'../assets/vision/wasm/vision_wasm_internal.wasm',model:'../assets/vision/face_landmarker.bin',hair:'../assets/vision/hair_segmenter.bin'}

/** Le détecteur, ouvert le temps d'une photo. */
export async function reader(){
  try{return await launch(url('./tracking/worker.js'))}
  catch(e){
    // Certains cadres refusent un worker chargé par adresse : le même fichier, passé en mémoire.
    console.warn('Photo, second essai',e);const own=URL.createObjectURL(new Blob([await (await fetch(url('./tracking/worker.js'))).text()],{type:'text/javascript'}))
    try{return await launch(own)}finally{URL.revokeObjectURL(own)}
  }
}
async function launch(address){
  const w=new Worker(address);let wait=null
  const ask=(m,t=[])=>new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('L’analyse met trop de temps. Réessaie.')),60000);wait={ok:v=>{clearTimeout(timer);ok(v)},no:e=>{clearTimeout(timer);no(e)}};w.postMessage(m,t)
  })
  w.onerror=()=>wait?.no(Error('L’analyse n’a pas pu se charger.'));w.onmessage=({data})=>{if(data.error){console.warn('Photo',data.error);wait?.no(Error('L’analyse de la photo a échoué.'))}else wait?.ok(data)}
  try{await ask({mode:'IMAGE',files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,url(v)]))})}catch(e){w.terminate();throw e}
  const face=async source=>{
    const frame=await createImageBitmap(source),{result}=await ask({frame},[frame]),all=result.faceLandmarks??[],size=m=>Math.max(...m.map(p=>p.y))-Math.min(...m.map(p=>p.y))
    let k=0;all.forEach((m,i)=>{if(size(m)>size(all[k]))k=i})
    return all.length?{marks:all[k],scores:Object.fromEntries((result.faceBlendshapes?.[k]?.categories??[]).map(q=>[q.categoryName,q.score])),count:all.length}:null
  }
  const hair=async source=>{const frame=await createImageBitmap(source);return (await ask({frame,want:'hair'},[frame])).mask}
  return {face,hair,close:()=>w.terminate()}
}
/** Cherche le visage partout dans l'image, même petit ou plein cadre, puis recadre toujours de la même façon. */
export async function frame(source,read){
  const W=source.naturalWidth||source.videoWidth||source.width,H=source.naturalHeight||source.videoHeight||source.height
  const cut=(x,y,s,n)=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#777';g.fillRect(0,0,n,n);g.imageSmoothingQuality='high';g.drawImage(source,(-x)*n/s,(-y)*n/s,W*n/s,H*n/s);return c}
  const L=Math.max(W,H),tries=[[(W-L)/2,(H-L)/2,L],[(W-L*1.6)/2,(H-L*1.6)/2,L*1.6]]
  for(const k of [.5,.3]){const s=L*k;for(let y=0;y<=H-s*.5;y+=s*.6)for(let x=0;x<=W-s*.5;x+=s*.6)tries.push([x,y,s])}
  for(const [x,y,s] of tries){
    const got=await read.face(cut(x,y,s,512));if(!got)continue
    const p=got.marks.slice(0,468),xs=p.map(q=>x+q.x*s),ys=p.map(q=>y+q.y*s),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),S=Math.max(x1-x0,y1-y0)*2.3
    const c=cut((x0+x1)/2-S/2,(y0+y1)/2-S*.54,S,1024),fine=await read.face(c)
    const X=v=>(v-(x0+x1)/2+S/2)*1024/S,Y=v=>(v-(y0+y1)/2+S*.54)*1024/S
    if(fine)return {canvas:c,box:[X(0),Y(0),X(W),Y(H)],...fine,pixels:(y1-y0)}
  }
  return null
}

const brows={r:[[107,55],[66,65],[105,52],[63,53],[70,46]],l:[[336,285],[296,295],[334,282],[293,283],[300,276]]}
const oval=new Set([288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,361,132,323,93,435,215,401,366,137,177,433,213])
// Bord du visage, d'une oreille à l'autre en passant par le menton.
const ring=[323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93]
/** Cherche le bord réel de la mâchoire dans l'image, le long des normales d'un contour prédit (px). Rend l'écart en mm et sa fiabilité.
 *  Le chemin retenu est continu : un pli ou une mèche isolée ne le détourne pas. */
export function rim(ctx,line,mm,mask,box){
  const W=ctx.canvas.width,H=ctx.canvas.height,img=ctx.getImageData(0,0,W,H).data,n=line.length,R=13,q=.5,K=2*R/q+1,cost=[],raw=[],norms=[]
  const px=(x,y)=>{x=clamp(Math.round(x),0,W-1);y=clamp(Math.round(y),0,H-1);const o=(y*W+x)*4,r=img[o],g=img[o+1],b=img[o+2],l=Math.log(14+r*.3+g*.59+b*.11);return [l,Math.log((r+14)/(g+14))*1.3,Math.log((g+14)/(b+14))*.9]}
  const [mx,my]=[line.reduce((a,p)=>a+p[0],0)/n,Math.min(...line.map(p=>p[1]))]
  // Contour densifié : trois rayons par repère.
  const dense=[];for(let i=0;i<n-1;i++)for(let k=0;k<3;k++)dense.push([0,1].map(e=>line[i][e]+(line[i+1][e]-line[i][e])*k/3));dense.push(line[n-1])
  dense.forEach((p,i)=>{
    const a=dense[Math.max(0,i-3)],b=dense[Math.min(dense.length-1,i+3)];let nx=b[1]-a[1],ny=a[0]-b[0];const l=Math.hypot(nx,ny)||1;nx/=l;ny/=l;if(nx*(p[0]-mx)+ny*(p[1]-my)<0){nx=-nx;ny=-ny}norms.push([nx,ny])
    const strip=[];for(let k=-6;k<K+6;k++){const d=(k*q-R)*mm,c=[0,0,0];for(let t=-2;t<=2;t++){const v=px(p[0]+nx*d-ny*t*mm*.8,p[1]+ny*d+nx*t*mm*.8);for(let e=0;e<3;e++)c[e]+=v[e]/5}strip.push(c)}
    const g=[];for(let k=0;k<K;k++){let v=0;for(let e=0;e<3;e++){let u=0,o=0;for(let j=1;j<=4;j++){u+=strip[k+6-j][e];o+=strip[k+6+j][e]}v+=((o-u)/4)**2}g.push(Math.sqrt(v))}
    const top=Math.max(...g,.10);raw.push(g);cost.push(g.map((v,k)=>-v/top+.0035*(k*q-R)**2/4))
  })
  const M=dense.length,best=[cost[0]],from=[];for(let i=1;i<M;i++){const c=[],w=[];for(let k=0;k<K;k++){let m=1e9,a=0;for(let j=Math.max(0,k-3);j<=Math.min(K-1,k+3);j++){const v=best[i-1][j]+.10*(k-j)**2;if(v<m){m=v;a=j}}c.push(m+cost[i][k]);w.push(a)}best.push(c);from.push(w)}
  let k=best[M-1].indexOf(Math.min(...best[M-1]));const path=Array(M);for(let i=M-1;i>=0;i--){path[i]=k;if(i)k=from[i-1][k]}
  return line.map((p,i)=>{
    const j=i*3,near=[-1,0,1].map(e=>clamp(j+e,0,M-1)),d=near.reduce((a,e)=>a+path[e]*q-R,0)/3,g=near.reduce((a,e)=>a+raw[e][path[e]],0)/3,[nx,ny]=norms[j];let hair=0
    if(mask)for(const o of [3,6,9]){const x=p[0]+nx*(d+o)*mm,y=p[1]+ny*(d+o)*mm;if(x>=0&&y>=0&&x<W&&y<H&&mask.data[Math.floor(y*mask.height/H)*mask.width+Math.floor(x*mask.width/W)]>0)hair+=1/3}
    const X=p[0]+nx*(d+4)*mm,Y=p[1]+ny*(d+4)*mm,cut=box&&(X<box[0]||Y<box[1]||X>box[2]||Y>box[3])
    return {d,sure:cut?0:clamp((g-.05)/.22)*(Math.abs(d)>R-1?.2:1),hair,n:[nx,ny]}
  })
}
const browIds=new Set(Object.values(brows).flat(2)),irisIds=468
// Expressions cherchées en même temps que la morphologie : sans elles, un sourire élargirait le visage.
const moves=[['jaw_drop','jawOpen',1.2],...[['Left','r'],['Right','l']].flatMap(([a,s])=>[['lip_corner_puller_'+s,'mouthSmile'+a,.95],['lip_corner_depressor_'+s,'mouthFrown'+a,.9],['upper_lip_raiser_'+s,'mouthUpperUp'+a,.9],['lower_lip_depressor_'+s,'mouthLowerDown'+a,.9],['cheek_raiser_'+s,'cheekSquint'+a,.6],['lip_stretcher_'+s,'mouthStretch'+a,.7],['lip_pucker_'+s,'mouthPucker',.8],['lip_pressor_'+s,'mouthPress'+a,.6],['eyes_closed_'+s,'eyeBlink'+a,.6],['upper_lid_raiser_'+s,'eyeWide'+a,.6]])]
const loose={orbitSide:0,skullWidth:0,gender:0,asym:0,eyeSize:.35,weight:.45,browY:0,browRidge:.2,noseSplit:0,skullBack:0,neck:0,earSize:0,earOut:0,earY:0,earLobe:0,earTip:0,mouthTwist:.35,noseTwist:.35,noseHook:.2,chinCleft:0,lipSplit:0,lipEdge:0,philtrum:0}

/** Base linéaire : effet de chaque réglage sur chaque repère, en millimètres. */
function basis(face,identity,table){
  const pts=table.points,P=pts.length,n0=face.pack.arrays.position,rows=[],N3=n0.length
  const at=(get)=>{const o=new Float64Array(P*3);pts.forEach((p,i)=>{if(p)for(let c=0;c<4;c++)for(let k=0;k<3;k++)o[i*3+k]+=p[4+c]*get(p[c]*3+k)*1e3});return o}
  identity.comps.forEach((c,i)=>{if(!c.mesh)return;const b=identity.arrays['c'+i];rows.push({kind:'person',key:i,sigma:.85,lo:-2.6,hi:2.6,d:at(j=>b[j]*c.s)})})
  const carve=sculptor(face.pack),zero=Object.fromEntries(sculptKeys.map(k=>[k,0]))
  for(const k of sculptKeys){
    const sigma=loose[k]??.42;if(!sigma)continue
    const t=Float32Array.from(n0);carve({...zero,[k]:1},t,face.pack.joints.map(j=>[...j]))
    rows.push({kind:'sculpt',key:k,sigma,lo:k==='weight'||k==='noseHook'?0:-1.6,hi:1.6,d:at(j=>t[j]-n0[j])})
  }
  const a=face.pack.arrays
  for(const [name,score,gain] of moves){
    const s=face.shapes[face.index[name]];if(!s)continue
    const t=new Float32Array(N3);for(let q=0;q<s.n;q++){const v=a.shapeIndex[s.o+q]*3;for(let k=0;k<3;k++)t[v+k]=a.shapeDelta[(s.o+q)*3+k]*s.s}
    rows.push({kind:'move',key:name,score,gain,sigma:.22,lo:-.1,hi:1.4,d:at(j=>t[j])})
  }
  return rows
}
/** Résout A x = b, symétrique définie positive (Cholesky). */
function solve(A,b){
  const n=b.length,L=A
  for(let j=0;j<n;j++){
    for(let k=0;k<j;k++){const v=L[j*n+k];if(v)for(let i=j;i<n;i++)L[i*n+j]-=L[i*n+k]*v}
    const d=Math.sqrt(Math.max(1e-12,L[j*n+j]));for(let i=j;i<n;i++)L[i*n+j]/=d
  }
  const x=Float64Array.from(b)
  for(let i=0;i<n;i++){for(let k=0;k<i;k++)x[i]-=L[i*n+k]*x[k];x[i]/=L[i*n+i]}
  for(let i=n-1;i>=0;i--){for(let k=i+1;k<n;k++)x[i]-=L[k*n+i]*x[k];x[i]/=L[i*n+i]}
  return x
}
const turn=([a,b,c])=>{ // lacet, tangage, roulis
  const cy=Math.cos(a),sy=Math.sin(a),cx=Math.cos(b),sx=Math.sin(b),cz=Math.cos(c),sz=Math.sin(c)
  return [cy*cz+sy*sx*sz,-cy*sz+sy*sx*cz,sy*cx, cx*sz,cx*cz,-sx, -sy*cz+cy*sx*sz,sy*sz+cy*sx*cz,cy*cx]
}

// contour : au-delà de .5 l’écart mesuré par le détecteur baisse encore, mais la mâchoire s’éloigne de la vraie (visages connus).
// depth : la profondeur rendue par le détecteur est celle d’un visage moyen, elle éloigne du vrai (visages connus) ; on s’en passe.
export function fit(found,aspect,face,identity,table,{hold=1,depth=0,trust=1.5,bias=null,contour=.5,relief=1,edge=null}={}){
  const pts=table.points,P=pts.length,rows=basis(face,identity,table),M=rows.length,x=new Float64Array(M),mean=rows.map(r=>r.kind==='move'?clamp((found.scores[r.score]??0)*r.gain-.03):0)
  rows.forEach((r,i)=>{x[i]=mean[i]})
  // Bouche en mouvement sur la photo : ce qui la déforme est de l'expression, pas de l'anatomie.
  const sc=found.scores,q=k=>((sc[k+'Left']??0)+(sc[k+'Right']??0))/2,act=clamp(Math.max(q('mouthSmile'),q('mouthFrown'),q('mouthUpperUp'),sc.mouthPucker??0,sc.jawOpen??0)*1.25-.1)
  for(const r of rows){if(/^(mouthWidth|mouthCorner|mouthY|lip|cupid|cheeks|cheekY)/.test(r.key))r.sigma*=1-.8*act;if(r.kind==='move'){r.sigma=.12+.38*act;r.hi=1.7}else if(r.kind==='person')r.sigma*=1-.35*act}
  const origin=[0,270,95],base=new Float64Array(P*3);pts.forEach((p,i)=>{if(p)for(let k=0;k<3;k++)base[i*3+k]=p[8+k]-origin[k]})
  // Image en unités de hauteur, y vers le haut.
  let obs=found.marks.slice(0,P).map(m=>[m.x*aspect,-m.y,-m.z*aspect]),shape=new Float64Array(P*3)
  const mold=()=>{shape.set(base);rows.forEach((r,j)=>{const v=x[j];if(v)for(let i=0;i<P*3;i++)shape[i]+=r.d[i]*v})};mold()
  const cx=obs.reduce((s,o)=>s+o[0],0)/P,cy=obs.reduce((s,o)=>s+o[1],0)/P,size=Math.sqrt(obs.reduce((s,o)=>s+(o[0]-cx)**2+(o[1]-cy)**2,0)/P)
  let rms=0;for(let i=0;i<P;i++)rms+=(base[i*3]**2+base[i*3+1]**2)/P
  // Caméra : trois angles, position, échelle, inverse de la distance (mm⁻¹).
  const cam=[0,0,0,cx,cy,Math.log(size/Math.sqrt(rms)),1/650]
  const project=(q,i,R,c)=>{const X=q[i*3],Y=q[i*3+1],Z=q[i*3+2],x=R[0]*X+R[1]*Y+R[2]*Z,y=R[3]*X+R[4]*Y+R[5]*Z,z=R[6]*X+R[7]*Y+R[8]*Z,s=Math.exp(c[5]),w=1/(1-c[6]*z);return [c[3]+s*x*w,c[4]+s*y*w,z,s*w]}
  // Confiance mesurée sur des visages connus : contour, yeux et bouche sont bien lus ; pour le nez, MediaPipe rend un nez moyen.
  const trusted=(p,i)=>browIds.has(i)?.12:oval.has(i)?1.8:Math.abs(p[8])<22&&p[9]>250&&p[9]<292?(bias?.5:.12):p[9]>250&&p[9]<292&&Math.abs(p[8])<62?.5:p[9]>335?.35:1
  const weigh=pts.map((p,i)=>p?trusted(p,i)/Math.hypot(1.1,Math.min(3,p[11])):0),soft=new Float64Array(P).fill(1)
  const pose=()=>{
    const e=[1e-4,1e-4,1e-4,1e-5,1e-5,1e-4,1e-6],A=new Float64Array(49),b=new Float64Array(7),R=turn(cam),s=Math.exp(cam[5]),alt=e.map((h,k)=>{const c=[...cam];c[k]+=h;return [c,turn(c)]})
    for(let i=0;i<P;i++){
      const w=weigh[i]*soft[i]/s;if(!w)continue
      const p=project(shape,i,R,cam),g=alt.map(([c,r],k)=>{const q=project(shape,i,r,c);return [(q[0]-p[0])/e[k]*w,(q[1]-p[1])/e[k]*w]}),d=[(obs[i][0]-p[0])*w,(obs[i][1]-p[1])*w]
      for(let j=0;j<7;j++){b[j]+=g[j][0]*d[0]+g[j][1]*d[1];for(let k=0;k<7;k++)A[j*7+k]+=g[j][0]*g[k][0]+g[j][1]*g[k][1]}
    }
    // Une photo se prend entre 35 cm et 3 m : sans indice, on suppose un bras tendu.
    const q=1/(6e-4)**2;A[48]+=q;b[6]+=(1/650-cam[6])*q;for(let j=0;j<7;j++)A[j*8]*=1.0001
    const d=solve(A,b);for(let j=0;j<7;j++)cam[j]+=d[j];cam[6]=clamp(cam[6],1/3000,1/330)
  }
  const residual=()=>{
    const R=turn(cam),r=[];for(let i=0;i<P;i++){const p=project(shape,i,R,cam);r.push([(obs[i][0]-p[0])/p[3],(obs[i][1]-p[1])/p[3],p])}
    return {R,r}
  }
  const mould=()=>{
    const {R,r}=residual(),A=new Float64Array(M*M),b=new Float64Array(M),s=Math.exp(cam[5]),J=new Float64Array(M)
    let shift=0,ws=0;for(let i=0;i<P;i++){const w=weigh[i];shift+=w*(obs[i][2]/s+(pts[i]?.[12]??0)-r[i][2][2]);ws+=w}shift/=ws
    const put=(a,b0,c,d,w)=>{ // une équation : a·δx + b0·δy + c·δz (repère du visage) = d
      const v=w*w;for(let j=0;j<M;j++)J[j]=0
      return i=>{for(let j=0;j<M;j++){const q=rows[j].d;J[j]=a*q[i*3]+b0*q[i*3+1]+c*q[i*3+2]}
        for(let j=0;j<M;j++){const g=J[j]*v;if(!g)continue;b[j]+=g*d;for(let k=0;k<=j;k++)A[j*M+k]+=g*J[k]}}
    }
    for(let i=0;i<P;i++){
      const w=weigh[i]*soft[i];if(!w)continue
      const [dx,dy,p]=r[i],kx=cam[6]*(p[0]-cam[3])/s,ky=cam[6]*(p[1]-cam[4])/s
      put(R[0]+kx*R[6],R[1]+kx*R[7],R[2]+kx*R[8],dx,w)(i);put(R[3]+ky*R[6],R[4]+ky*R[7],R[5]+ky*R[8],dy,w)(i)
      put(R[6],R[7],R[8],obs[i][2]/s+pts[i][12]-p[2]-shift,w*depth)(i)
    }
    for(let j=0;j<M;j++){const q=hold/(rows[j].sigma*(rows[j].kind==='person'?trust:1))**2;A[j*M+j]+=q;b[j]+=q*(mean[j]-x[j]);for(let k=0;k<j;k++)A[k*M+j]=A[j*M+k]}
    const d=solve(A,b);for(let j=0;j<M;j++)x[j]=clamp(x[j]+d[j],rows[j].lo,rows[j].hi)
    mold()
  }
  for(let i=0;i<8;i++)pose()
  // Erreur du détecteur relevée sur notre propre rendu de ce visage : elle est la même sur la photo, on la retire.
  if(bias){const s=Math.exp(cam[5]);obs=obs.map((o,i)=>{const k=oval.has(i)?contour:1;return [o[0]-bias[i][0]*s*k,o[1]-bias[i][1]*s*k,o[2]-bias[i][2]*s*relief]});for(let i=0;i<4;i++)pose()}
  if(edge)for(const {i,at,w} of edge){for(let k=0;k<2;k++)obs[i][k]+=(at[k]-obs[i][k])*w}
  for(let i=0;i<7;i++){mould();for(let k=0;k<3;k++)pose();const {r}=residual();r.forEach(([a,b],i)=>{const e=Math.hypot(a,b);soft[i]=e<2.5?1:Math.sqrt(2.5/e)})}
  const {R,r}=residual(),err=r.filter((_,i)=>!browIds.has(i)).map(q=>Math.hypot(q[0],q[1])).sort((a,b)=>a-b)
  // Sourcils : ce que la peau n'explique pas devient le tracé, nœud par nœud.
  const path=Array(20).fill(0),c=Math.cos(cam[2]),s0=Math.sin(cam[2]);let thick=0
  for(const side of ['l','r'])brows[side].forEach(([u,d],k)=>{
    const o=(side==='l'?0:10)+k*2,ax=(r[u][0]+r[d][0])/2,ay=(r[u][1]+r[d][1])/2
    path[o]=clamp((c*ax+s0*ay)*(side==='l'?1:-1)*(k?.7:1),-8,8);path[o+1]=clamp(-s0*ax+c*ay,-9,9);if(k<4)thick+=(r[u][1]-r[d][1])/8
  })
  const person=Array(identity.comps.length).fill(0),sculpt=Object.fromEntries([...sculptKeys,...boneKeys].map(k=>[k,0])),move={}
  rows.forEach((q,j)=>{if(q.kind==='person')person[q.key]=x[j];else if(q.kind==='sculpt')sculpt[q.key]=x[j];else move[q.key]=x[j]})
  /** Lit le rendu de ce visage, avec l'expression de la photo : ce que le détecteur voit, moins ce qui y est vraiment (mm). */
  // Contour prédit par le visage courant sous une caméra donnée, en unités de hauteur d'image.
  const outline=c=>{const R=turn(c);return ring.map(i=>{const p=project(shape,i,R,c);return [p[0],-p[1],p[3]]})}
  const edges=(ctx,c,mask,box)=>{const H=ctx.canvas.height,o=outline(c);return {o,rim:rim(ctx,o.map(p=>[p[0]*H,p[1]*H]),Math.exp(c[5])*H,mask,box)}}
  const gauge=(marks,ratio,shot)=>{
    const keep=[obs,[...cam],Float64Array.from(x),Float64Array.from(soft)];mold();soft.fill(1)
    obs=marks.slice(0,P).map(m=>[m.x*ratio,-m.y,-m.z*ratio]);const mx=obs.reduce((s,o)=>s+o[0],0)/P,my=obs.reduce((s,o)=>s+o[1],0)/P,sz=Math.sqrt(obs.reduce((s,o)=>s+(o[0]-mx)**2+(o[1]-my)**2,0)/P)
    cam.splice(0,7,keep[1][0],keep[1][1],keep[1][2],mx,my,Math.log(sz/Math.sqrt(rms)),1/760);for(let i=0;i<10;i++)pose()
    const s=Math.exp(cam[5]),rr=residual().r,dz=rr.map((q,i)=>obs[i][2]/s+(pts[i]?.[12]??0)-q[2][2]),mz=dz.reduce((a,b)=>a+b,0)/P,out=rr.map((q,i)=>[clamp(q[0],-12,12),clamp(q[1],-12,12),clamp(dz[i]-mz,-9,9)]),seen=[...cam]
    // Le tracé des sourcils déjà appliqué n'est pas une erreur du détecteur.
    for(const side of ['l','r'])brows[side].forEach((pair,k)=>{const o=(side==='l'?0:10)+k*2,X=path[o]*(side==='l'?1:-1),Y=path[o+1];for(const i of pair){out[i][0]-=c*X-s0*Y;out[i][1]-=s0*X+c*Y}})
    const own=shot&&edges(shot,seen).rim;obs=keep[0];cam.splice(0,7,...keep[1]);x.set(keep[2]);soft.set(keep[3]);mold();return {out,seen,own}
  }
  return {gauge,edges:(ctx,mask,box)=>edges(ctx,cam,mask,box),person,sculpt,move,browPath:path,browThick:thick,error:err[err.length>>1],worst:err[Math.floor(err.length*.95)],pose:{yaw:cam[0],pitch:-cam[1],roll:cam[2],distance:1/cam[6]}}
}
let table;export const landmarks=async()=>table??=await (await fetch(url('../assets/landmarks.json'))).json()

// Couleurs, en lumière linéaire. Le blanc de l'œil sert d'étalon : la lumière de la photo s'annule en bonne partie.
const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4},lum=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722
const middle=l=>{const s=[...l].sort((a,b)=>lum(a)-lum(b)),a=s.slice(Math.floor(s.length*.3),Math.ceil(s.length*.7)+1);return [0,1,2].map(k=>a.reduce((t,c)=>t+c[k],0)/Math.max(1,a.length))}
const eyesRing={r:{iris:468,ring:[469,470,471,472],lid:[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7]},l:{iris:473,ring:[474,475,476,477],lid:[362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382]}}
const within=(x,y,p)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c}
export function look(ctx,marks){
  const {width:W,height:H}=ctx.canvas,at=i=>[marks[i].x*W,marks[i].y*H],img=ctx.getImageData(0,0,W,H).data
  const px=(x,y)=>{x=clamp(Math.round(x),0,W-1);y=clamp(Math.round(y),0,H-1);const o=(y*W+x)*4;return [linear(img[o]),linear(img[o+1]),linear(img[o+2])]}
  const face=Math.hypot(at(10)[0]-at(152)[0],at(10)[1]-at(152)[1]),disc=(i,r=.018)=>{const [x,y]=at(i),q=Math.max(1,face*r),o=[];for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)o.push(px(x+a*q/3,y+b*q/3));return o}
  const area=(ids,keep=()=>true)=>{const p=ids.map(at),xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),o=[],s=Math.max(1,(Math.max(...xs)-Math.min(...xs))/40);for(let y=Math.min(...ys);y<=Math.max(...ys);y+=s)for(let x=Math.min(...xs);x<=Math.max(...xs);x+=s)if(within(x,y,p)&&keep(x,y))o.push(px(x,y));return o}
  const cheeks=[50,280,101,330,205,425,36,266].map(i=>middle(disc(i))),skin=middle(cheeks),fore=middle([151,108,337].map(i=>middle(disc(i))))
  const eyes=Object.values(eyesRing).map(e=>{
    const c=at(e.iris),rad=e.ring.reduce((s,i)=>s+Math.hypot(at(i)[0]-c[0],at(i)[1]-c[1]),0)/4,far=(x,y)=>Math.hypot(x-c[0],y-c[1])/rad
    const white=area(e.lid,(x,y)=>far(x,y)>1.25).sort((a,b)=>lum(b)-lum(a)),open=Math.hypot(at(e.lid[4])[0]-at(e.lid[12])[0],at(e.lid[4])[1]-at(e.lid[12])[1])/rad/2
    // Anneau de l'iris, sans la pupille, le limbe ni le reflet.
    const ring=area(e.lid,(x,y)=>{const d=far(x,y);return d>.48&&d<.82&&y>c[1]-rad*.45}).sort((a,b)=>lum(a)-lum(b));return {rad,open,white:white.slice(Math.floor(white.length*.05),Math.ceil(white.length*.4)),iris:ring.slice(Math.floor(ring.length*.15),Math.ceil(ring.length*.75))}
  })
  const whites=eyes.flatMap(e=>e.white),white=whites.length>12?middle(whites):skin.map(()=>lum(skin)*1.4),ref=white.map(v=>Math.max(.02,v)),norm=c=>c.map((v,k)=>v/ref[k])
  const lips=middle([...area([61,185,40,39,37,0,267,269,270,409,291,308,415,310,311,312,13,82,81,80,191,78]),...area([61,146,91,181,84,17,314,405,321,375,291,308,324,318,402,317,14,87,178,88,95,78])])
  const brow=[[70,63,105,66,107,55,65,52,53,46],[300,293,334,296,336,285,295,282,283,276]].flatMap(l=>area(l)).sort((a,b)=>lum(a)-lum(b)),dark=middle(brow.slice(0,Math.ceil(brow.length*.35)))
  const chin=middle([199,200,18,175,32,262].flatMap(i=>disc(i))),lipUp=middle([92,322,165,391].flatMap(i=>disc(i,.01)))
  const irisAll=eyes.filter(e=>e.open>.35&&e.rad>2.5).flatMap(e=>e.iris)
  return {skin:norm(skin),fore:norm(fore),lips:norm(lips),brow:norm(dark),chin:norm(chin),above:norm(lipUp),iris:irisAll.length>12?norm(middle(irisAll)):null,irisPx:eyes[0].rad,white,open:(eyes[0].open+eyes[1].open)/2}
}

/** Pilosité par zone : les poils assombrissent la peau et lui ajoutent du grain ; sur poil blanc, la peau perd sa couleur. */
export function whiskers(ctx,marks){
  const N=ctx.canvas.width,img=ctx.getImageData(0,0,N,N).data,F=Math.hypot((marks[10].x-marks[152].x)*N,(marks[10].y-marks[152].y)*N),mid=(a,b,t)=>[marks[a].x*N*(1-t)+marks[b].x*N*t,marks[a].y*N*(1-t)+marks[b].y*N*t]
  const patch=list=>{const cols=[];let e=0,n=0;for(const [cx,cy] of list){const R=Math.max(3,F*.022);for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++){const X=Math.round(cx+x),Y=Math.round(cy+y);if(X<1||Y<1||X>N-3||Y>N-3)continue;const o=(Y*N+X)*4,g=q=>Math.log(16+img[q]*.3+img[q+1]*.59+img[q+2]*.11);cols.push([linear(img[o]),linear(img[o+1]),linear(img[o+2])]);const h=g(o+4)-g(o-4),v=g(o+N*4)-g(o-N*4);e+=h*h+v*v;n++}}const c=middle(cols);return {c,L:lum(c),sat:c[0]/Math.max(c[2],.004),e:e/n}}
  const cheek=patch([[50,1],[280,1]].map(([i])=>[marks[i].x*N,marks[i].y*N])),zone={must:patch([mid(0,2,.42),mid(39,165,.5),mid(269,391,.5)]),chin:patch([mid(152,17,.35),mid(148,17,.4),mid(377,17,.4)]),soul:patch([mid(17,18,.8)]),jaw:patch([mid(172,57,.18),mid(397,287,.18),mid(58,57,.2),mid(288,287,.2)])}
  const hairy=z=>{const dark=clamp((.74-z.L/cheek.L)*2.6),rough=clamp((z.e/Math.max(cheek.e,4e-5)-2)/7)*clamp(z.e*260),pale=clamp((cheek.sat/z.sat-1.35)*1.6);const shade=clamp((1.38-z.sat/cheek.sat)*4) // une ombre sature la peau, une barbe la ternit
    return {v:shade*clamp(Math.max(dark*(.15+.85*rough),rough*clamp((.92-z.L/cheek.L)*3),pale*rough*clamp((z.e*1e3-8)/6))*1.15),pale:pale*(z.L/cheek.L>.22&&z.e>.008?1:0)}}
  const out=Object.fromEntries(Object.entries(zone).map(([k,z])=>[k,hairy(z)]));out.raw=Object.fromEntries(Object.entries({...zone,cheek}).map(([k,z])=>[k,[+(z.L/cheek.L).toFixed(2),+(z.sat/cheek.sat).toFixed(2),+(z.e*1e3).toFixed(2)]]));return out
}
export function shaveBack(w,grey=0){
  const top=Math.max(w.must.v,w.chin.v,w.jaw.v),bristle=Math.max(w.raw.must[2],w.raw.chin[2]);if(top<.30||bristle<4||w.chin.v<.2&&w.must.v<.35)return {beardStyle:'rase'}
  const pale=Math.max(w.must.pale,w.chin.pale),v={beardStyle:'courte',beard:clamp(.35+top*.65),beardMous:clamp(w.must.v/top*1.2),beardChin:clamp(w.chin.v/top*1.1),beardSoul:clamp(w.soul.v/top*1.1),beardCheek:w.jaw.v/top<.35?0:clamp(w.jaw.v/top),beardLength:Math.max(pale,grey)>.35?.17:lookup((w.raw.chin[0]+(w.jaw.v/top<.35?w.raw.must[0]:w.raw.jaw[0]))/2,[.45,.28,.15,.04],[.05,.075,.15,.28]),beardGrey:clamp(Math.max(w.must.pale,w.chin.pale))}
  v.beardBurn=v.beardCheek;if(v.beardCheek<.1)v.beardNeck=.1;return v
}

/** La coupe, lue dans le masque des cheveux. Longueurs en hauteurs de visage (front → menton). */
export function mane(ctx,marks,mask){
  const N=ctx.canvas.width,img=ctx.getImageData(0,0,N,N).data,P=i=>[marks[i].x*N,marks[i].y*N],top=P(10),chin=P(152),F=Math.hypot(top[0]-chin[0],top[1]-chin[1]),up=[(top[0]-chin[0])/F,(top[1]-chin[1])/F],right=[-up[1],up[0]]
  // Repère du visage : u vers la droite, v vers le haut, origine au menton.
  const pos=(u,v)=>[chin[0]+(right[0]*u+up[0]*v)*F,chin[1]+(right[1]*u+up[1]*v)*F],hair=(u,v)=>{const [x,y]=pos(u,v);return x>=0&&y>=0&&x<N&&y<N&&mask.data[Math.floor(y*mask.height/N)*mask.width+Math.floor(x*mask.width/N)]>0}
  const half=i=>{const [x,y]=P(i);return Math.abs((x-chin[0])*right[0]+(y-chin[1])*right[1])/F},wide=(half(234)+half(454))/2
  let crown=0,area=0;for(let v=.7;v<2;v+=.01){let n=0;for(let u=-.35;u<=.35;u+=.05)n+=hair(u,v);area+=n;if(n>3)crown=v}
  const sides=[-1,1].map(s=>{let low=2,thick=0,rows=0;for(let v=1;v>-.9;v-=.02){let n=0;for(let u=wide*.72;u<1.3;u+=.02)n+=hair(s*u,v);if(n>2)low=v;if(v<.85&&v>.6){thick+=n*.02;rows++}}return {low,thick:thick/rows}})
  // Lisière : hauteur où commencent les cheveux, de gauche à droite du front.
  // Rapportée à la racine du nez : le « haut du front » du détecteur flotte d'un visage à l'autre.
  const root=P(168),brow=((root[0]-chin[0])*up[0]+(root[1]-chin[1])*up[1])/F/.66,edge=[];for(let u=-.24;u<.25;u+=.03){let v=.74;while(v<1.45&&!(hair(u,v)&&hair(u,v+.02)&&hair(u,v+.04)))v+=.01;edge.push(v>=1.45?null:v/brow)}
  let fr=0,ft=0;for(let v=.80;v<.96;v+=.02)for(let u=-.24;u<=.24;u+=.04){ft++;fr+=hair(u,v)}
  // Couleur médiane et désordre des mèches : cohérence des orientations dans de petites fenêtres.
  const cols=[];let co=0,cn=0,energy=0;const g=(x,y)=>{const o=(y*N+x)*4;return Math.log(12+img[o]*.3+img[o+1]*.59+img[o+2]*.11)},R=Math.max(3,Math.round(F*.02))
  for(let v=-.6;v<1.8;v+=.035)for(let u=-1.1;u<=1.1;u+=.035){
    if(!hair(u,v)||!hair(u+.04,v)||!hair(u-.04,v)||!hair(u,v+.04)||!hair(u,v-.04))continue
    const [x,y]=pos(u,v).map(Math.round);if(x<R+2||y<R+2||x>N-R-3||y>N-R-3)continue
    const o=(y*N+x)*4;cols.push([linear(img[o]),linear(img[o+1]),linear(img[o+2])]);let xx=0,yy=0,xy=0
    for(let b=-R;b<=R;b+=1)for(let a=-R;a<=R;a+=1){const gx=g(x+a+1,y+b)-g(x+a-1,y+b),gy=g(x+a,y+b+1)-g(x+a,y+b-1);xx+=gx*gx;yy+=gy*gy;xy+=gx*gy}
    const e=xx+yy;if(e>1e-3){co+=Math.hypot(xx-yy,2*xy)/e;cn++;energy+=e/(2*R+1)**2}
  }
  return {crown:Math.max(0,crown-1),low:Math.min(sides[0].low,sides[1].low),lows:sides.map(s=>s.low),side:(sides[0].thick+sides[1].thick)/2,fringe:fr/ft,edge,color:cols.length>20?middle(cols):null,order:cn?co/cn:1,energy:cn?energy/cn:0,area,wide}
}

// Tables relevées sur nos propres rendus : même mesure, réglage connu.
const lookup=(x,xs,ys)=>{const up=xs[0]<xs.at(-1);if(up?x<=xs[0]:x>=xs[0])return ys[0];for(let i=1;i<xs.length;i++)if(up?x<=xs[i]:x>=xs[i])return ys[i-1]+(ys[i]-ys[i-1])*(x-xs[i-1])/(xs[i]-xs[i-1]);return ys.at(-1)}
/** Couleurs lues telles que la photo les montre : le blanc de l'œil, trop petit et souvent à l'ombre, ne sert plus de référence. */
export function colours(l){
  const real=c=>c.map((v,k)=>v*l.white[k]),q=real(l.skin),Lq=lum(q),melanin=.65*lookup(q[1]/q[0],[.76,.68,.62,.52,.43,.32],[0,.15,.35,.55,.68,.92])+.35*lookup(Lq,[.70,.60,.45,.30,.15],[0,.15,.5,.8,1])
  const v={melanin:+melanin.toFixed(3),lipColor:lookup(l.lips[1]/l.skin[1],[.80,.70,.48,.40],[.1,.4,.9,1.5]),paint:0,hairDye:0,hairGrey:0,hairRed:.05}
  if(l.iris){const [r,g,b]=real(l.iris),rel=lum([r,g,b])/Lq;v.iris=b/r>1.1?1:g>r*.96&&g>b*1.12?3:b/r>.6&&rel>.12?2:rel<.05?5:rel<.12?4:0}
  v.opening=clamp(.55+(l.open-.83)*1.1,.3,.8);return v
}
const metres=m=>clamp((m/.5)**(1/1.35),.04,1)
/** Mesures de la chevelure → coupe la plus proche de l'atelier, puis ses curseurs. */
export function haircut(z){
  const v={},[a,b]=z.lows,apart=Math.abs(a-b)>.45,tucked=apart&&Math.min(a,b)<.1,low=apart&&!tucked?Math.max(a,b):Math.min(a,b)
  if(z.area<70||z.crown<.12)return {hairStyle:'rase',scalp:z.area<25?.1:.8}
  const curly=clamp((.50-z.order)*3)*clamp((z.energy-.02)*40),pick=n=>Object.assign(v,hairStyles[n].v,{hairStyle:n})
  if(low>.55){
    if(curly>.5&&z.side<.08&&z.crown>.49){pick('carree');v.hairLength=clamp(.11+(z.crown-.34)*.5,.10,.35)}
    else if(curly>.5){pick('afro');v.hairSides=z.side>.10?.9:.22;v.hairLength=clamp(.10+(z.crown-.34)*.55,.06,.45)}
    else{pick(z.crown>.47?'brosse':'court');v.hairLength=clamp(.10+(z.crown-.34)*.5,.06,.24)}
  }else{
    const n=curly>.45?'boucle':z.order<.58?'ondule':low>.3?(z.fringe>.15?'frange':'carre'):'long';pick(n);v.hairLength=metres((1.16-low)*(low>.3?.14:.19));v.hairVolume=clamp(.25+(z.side-.10)*2,.2,1)
  }
  if(tucked)v.hairTuck=.8
  if(z.fringe>.15)v.hairFringe=Math.max(v.hairFringe??0,clamp(z.fringe*2.2,.4,.85))
  if(z.color){
    const [r,g,b]=z.color,L=Math.log(Math.max(.004,lum(z.color)));v.hairTone=lookup(L,[.50,.31,.124,.05,.02,.007].map(Math.log),[0,.2,.42,.68,.93,1])
    v.hairRed=clamp((r/Math.max(g,.002)-1.8)*.6);if(L>Math.log(.10)&&r/Math.max(b,.002)<1.45){v.hairGrey=lookup(L,[.10,.22,.42].map(Math.log),[.42,.66,.88]);v.hairTone=.7}
  }
  return v
}

const mean_=l=>{const q=l.filter(x=>x!==null);return q.length>1?q.reduce((t,x)=>t+x,0)/q.length:null}
/** Lisière du front : hauteur au centre, sur les côtés, et pente d'une tempe à l'autre (la raie penche du côté où elle culmine). */
const brink=e=>{const mid=mean_(e.slice(6,11)),l=mean_(e.slice(0,5)),r=mean_(e.slice(-5));return mid&&l&&r?{mid,side:(l+r)/2-mid,tilt:r-l}:null}

/** Photo → réglages de l'atelier. */
export async function read(source,face,identity,shoot,rounds=3){
  const reading=await reader()
  try{
    const [found,table]=await Promise.all([frame(source,reading),landmarks()]);if(!found)return null
    const g=found.canvas.getContext('2d',{willReadFrequently:true}),seen=look(g,found.marks),beard=whiskers(g,found.marks),mask=await reading.hair(found.canvas),hair=mane(g,found.marks,mask)
    // Tête penchée en avant : le sommet paraît plus haut qu'il n'est.
    const first=fit(found,1,face,identity,table,{trust:3}),lean=first.pose.pitch,cutHair=haircut({...hair,crown:hair.crown-.75*Math.max(0,lean)})
    const hues={...colours(seen),...cutHair,...shaveBack(beard,cutHair.hairGrey),...(hair.color?{beardGrey:cutHair.hairGrey??0}:{}),gender:0},values=f=>({...hues,browThick:clamp(1.2+f.browThick*.3,.5,1.8),person:f.person,...f.sculpt,browPath:f.browPath,photoMove:f.move})
    hues.brows=lookup(lum(seen.brow)/lum(seen.skin),[.12,.35,.75],[1,.85,.45])
    let f=first,bias=null,trail=[],rims=[]
    // Aller-retour : on dessine le visage trouvé, on le fait lire par le même détecteur, on corrige l'écart avec la photo.
    for(let k=0;shoot&&k<rounds;k++){
      const shot=await shoot(values(f),f.pose),again=await reading.face(shot);if(!again)break
      const now=look(shot.getContext('2d'),again.marks),w=(l,c)=>c.map((v,i)=>v*l.white[i]),a=w(seen,seen.skin),b=w(now,now.skin)
      // Mêmes mesures sur la photo et sur le rendu : la différence corrige directement les réglages.
      // La teinte résiste mieux que la clarté à une photo sombre ou surexposée : elle décide aux deux tiers.
      const plain=lookup(a[1]/a[0],[.30,.40,.50,.60,.72],[.22,.34,.44,.52,.64]),goal=lum(a)**.35*plain**.65
      // Une photo est en moyenne un peu plus claire que notre studio (.35 en logarithme) : on vise l'écart, pas l'exposition.
      const rg=c=>Math.log(c[0]/Math.max(.004,c[1])),rb=c=>Math.log(c[0]/Math.max(.004,c[2])),q=clamp(rb(a)/Math.max(.05,rb(b)),.6,1.6)
      hues.melanin=clamp(hues.melanin+.38*(Math.log(lum(b)/goal)+.35));hues.skinTint=clamp((hues.skinTint??0)+(rg(b)*q-rg(a))*3.2,-1,1);hues.skinSat=clamp((hues.skinSat??1)*(1+(q-1)*.8),.7,1.8)
      if(seen.iris&&now.iris)hues.irisMelanin=clamp((hues.irisMelanin??.12)+.38*Math.log(lum(w(now,now.iris))/lum(w(seen,seen.iris))),0,1.3)
      hues.opening=clamp(hues.opening+(seen.open-now.open)*.95,.1,1)
      hues.browTone=clamp((hues.browTone??0)+.45*Math.log((lum(now.brow)/lum(now.skin))/(lum(seen.brow)/lum(seen.skin))),-1,1)
      hues.lipColor=clamp(hues.lipColor+(now.lips[1]/now.skin[1]-seen.lips[1]/seen.skin[1])*2.2,0,1.7)
      const {out,seen:eye,own}=f.gauge(again.marks,shot.width/shot.height,shot.getContext('2d'));bias=bias?bias.map((b,i)=>b.map((v,k)=>v*.35+out[i][k]*.65)):out
      // Mâchoire : le détecteur rend un contour moyen. On compare le bord vu sur la photo à celui vu sur notre rendu.
      const seenRim=f.edges(g,mask,found.box),edge=ring.map((i,k)=>{const a=seenRim.rim[k],b=own[k],p=seenRim.o[k],d=clamp(a.d-b.d,-10,10),w=Math.min(a.sure,.4+b.sure)*(d<-3?1-.75*a.hair:1)*(Math.abs(k-9)>4?clamp(1-(d-2.5)/3,.05,1):1) // plus large sur les côtés : souvent le cou ou le col
        return {i,at:[p[0]+a.n[0]*d*p[2],-(p[1]+a.n[1]*d*p[2])],w,d}})
      f=fit(found,1,face,identity,table,{trust:3,bias,edge});rims.push(edge);trail.push([+hues.melanin.toFixed(2),+hues.opening.toFixed(2),+seen.open.toFixed(2),+now.open.toFixed(2),+(b[1]/b[0]).toFixed(2),+(a[1]/a[0]).toFixed(2),+lum(b).toFixed(2),+lum(a).toFixed(2),+f.error.toFixed(2),+f.worst.toFixed(2),+(eye[0]-f.pose.yaw).toFixed(3),+(eye[1]+f.pose.pitch).toFixed(3)])
    }
    // Implantation : on coiffe le visage trouvé, on relit sa lisière comme celle de la photo, on déplace l'écart.
    const goal=brink(hair.edge);
    if(shoot&&rounds&&goal&&hair.fringe<.15&&hues.hairStyle!=='rase'){
      const short=/^(court|brosse|arriere|afro|carree)$/.test(hues.hairStyle),split=!/^(afro|carree|boucle)$/.test(hues.hairStyle)
      hues.hairLine=hues.hairTemple=0
      for(let k=0;k<3;k++){
        const shot=await shoot(values(f),f.pose,true),again=await reading.face(shot);if(!again)break
        const now=brink(mane(shot.getContext('2d'),again.marks,await reading.hair(shot)).edge);if(!now)break
        // Le premier pas est franc, les suivants affinent.
        const step=k?.7:1
        if(split)hues.hairPart=clamp((hues.hairPart??0)+(goal.tilt-now.tilt)*(short?8:5)*step,-.9,.9)
        if(k<2){hues.hairLine=clamp(hues.hairLine+(goal.mid-now.mid-.01)*6*step,0,short?.7:.5);if(short)hues.hairTemple=clamp(hues.hairTemple+(goal.side-now.side-.02)*9*step,0,.8)}
        trail.push(['lisière',now.mid,goal.mid,now.side,goal.side,now.tilt,goal.tilt].map(x=>x.toFixed?.(3)??x))
      }
    }
    return {...f,trail,rims,look:seen,hair,beard,count:found.count,pixels:found.pixels,values:values(f)}
  }finally{reading.close()}
}
