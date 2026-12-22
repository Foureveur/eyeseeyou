// Visage depuis une photo. Tout se passe dans la page : la photo est lue, mesurée, puis oubliée.
// 1. MediaPipe pose 468 repères. 2. On cherche la caméra, la morphologie (espace GNM + réglages de
// l'atelier) et l'expression qui expliquent le mieux ces repères. 3. L'expression est jetée, le visage reste.
import {sculptor,sculptKeys} from './sculpt.js'
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),url=p=>new URL(p,import.meta.url).href
const files={bundle:'../assets/vision/vision_bundle.js',loader:'../assets/vision/wasm/vision_wasm_internal.js',wasm:'../assets/vision/wasm/vision_wasm_internal.wasm',model:'../assets/vision/face_landmarker.bin'}

/** Repères et mesures d'expression d'une image. Rend null s'il n'y a pas de visage. */
export function detect(source){
  return new Promise((ok,no)=>{
    const w=new Worker(url('./tracking/worker.js')),end=(f,v)=>{clearTimeout(timer);w.terminate();f(v)},timer=setTimeout(()=>end(no,Error('L’analyse met trop de temps. Réessaie.')),60000)
    w.onerror=()=>end(no,Error('L’analyse n’a pas pu se charger.'))
    w.onmessage=async({data})=>{
      if(data.error)return end(no,Error('L’analyse de la photo a échoué.'))
      if(data.ready){const frame=await createImageBitmap(source);w.postMessage({frame},[frame]);return}
      const all=data.result.faceLandmarks??[],size=m=>Math.max(...m.map(p=>p.y))-Math.min(...m.map(p=>p.y))
      let k=0;all.forEach((m,i)=>{if(size(m)>size(all[k]))k=i})
      end(ok,all.length?{marks:all[k],scores:Object.fromEntries((data.result.faceBlendshapes?.[k]?.categories??[]).map(q=>[q.categoryName,q.score])),count:all.length}:null)
    }
    w.postMessage({mode:'IMAGE',files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,url(v)]))})
  })
}

const brows={r:[[107,55],[66,65],[105,52],[63,53],[70,46]],l:[[336,285],[296,295],[334,282],[293,283],[300,276]]}
const oval=new Set([288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,361,132,323,93,435,215,401,366,137,177,433,213])
const browIds=new Set(Object.values(brows).flat(2)),irisIds=468
// Expressions cherchées en même temps que la morphologie : sans elles, un sourire élargirait le visage.
const moves=[['jaw_drop','jawOpen',1.2],...[['Left','r'],['Right','l']].flatMap(([a,s])=>[['lip_corner_puller_'+s,'mouthSmile'+a,.95],['lip_corner_depressor_'+s,'mouthFrown'+a,.9],['upper_lip_raiser_'+s,'mouthUpperUp'+a,.9],['lower_lip_depressor_'+s,'mouthLowerDown'+a,.9],['cheek_raiser_'+s,'cheekSquint'+a,.6],['lip_stretcher_'+s,'mouthStretch'+a,.7],['lip_pucker_'+s,'mouthPucker',.8],['lip_pressor_'+s,'mouthPress'+a,.6],['eyes_closed_'+s,'eyeBlink'+a,.6],['upper_lid_raiser_'+s,'eyeWide'+a,.6]])]
const loose={gender:0,asym:0,eyeSize:.35,weight:.45,browY:0,browRidge:.2,noseSplit:0,skullBack:0,neck:0,earSize:0,earOut:0,earY:0,earLobe:0,earTip:0,mouthTwist:.35,noseTwist:.35,noseHook:.2,chinCleft:0,lipSplit:0,lipEdge:0,philtrum:0}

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

export function fit(found,aspect,face,identity,table,{hold=1,depth=.22,trust=1.5}={}){
  const pts=table.points,P=pts.length,rows=basis(face,identity,table),M=rows.length,x=new Float64Array(M),mean=rows.map(r=>r.kind==='move'?clamp((found.scores[r.score]??0)*r.gain-.03):0)
  rows.forEach((r,i)=>{x[i]=mean[i]})
  // Bouche en mouvement sur la photo : ce qui la déforme est de l'expression, pas de l'anatomie.
  const sc=found.scores,q=k=>((sc[k+'Left']??0)+(sc[k+'Right']??0))/2,act=clamp(Math.max(q('mouthSmile'),q('mouthFrown'),q('mouthUpperUp'),sc.mouthPucker??0,sc.jawOpen??0)*1.25-.1)
  for(const r of rows){if(/^(mouthWidth|mouthCorner|mouthY|lip|cupid|cheeks|cheekY)/.test(r.key))r.sigma*=1-.8*act;if(r.kind==='move'){r.sigma=.12+.38*act;r.hi=1.7}else if(r.kind==='person')r.sigma*=1-.35*act}
  const origin=[0,270,95],base=new Float64Array(P*3);pts.forEach((p,i)=>{if(p)for(let k=0;k<3;k++)base[i*3+k]=p[8+k]-origin[k]})
  // Image en unités de hauteur, y vers le haut.
  const obs=found.marks.slice(0,P).map(m=>[m.x*aspect,-m.y,-m.z*aspect]),shape=new Float64Array(P*3)
  const mold=()=>{shape.set(base);rows.forEach((r,j)=>{const v=x[j];if(v)for(let i=0;i<P*3;i++)shape[i]+=r.d[i]*v})};mold()
  const cx=obs.reduce((s,o)=>s+o[0],0)/P,cy=obs.reduce((s,o)=>s+o[1],0)/P,size=Math.sqrt(obs.reduce((s,o)=>s+(o[0]-cx)**2+(o[1]-cy)**2,0)/P)
  let rms=0;for(let i=0;i<P;i++)rms+=(base[i*3]**2+base[i*3+1]**2)/P
  // Caméra : trois angles, position, échelle, inverse de la distance (mm⁻¹).
  const cam=[0,0,0,cx,cy,Math.log(size/Math.sqrt(rms)),1/650]
  const project=(q,i,R,c)=>{const X=q[i*3],Y=q[i*3+1],Z=q[i*3+2],x=R[0]*X+R[1]*Y+R[2]*Z,y=R[3]*X+R[4]*Y+R[5]*Z,z=R[6]*X+R[7]*Y+R[8]*Z,s=Math.exp(c[5]),w=1/(1-c[6]*z);return [c[3]+s*x*w,c[4]+s*y*w,z,s*w]}
  // Confiance mesurée sur des visages connus : contour, yeux et bouche sont bien lus ; pour le nez, MediaPipe rend un nez moyen.
  const trusted=(p,i)=>browIds.has(i)?.12:oval.has(i)?1.8:Math.abs(p[8])<22&&p[9]>250&&p[9]<292?.12:p[9]>250&&p[9]<292&&Math.abs(p[8])<62?.5:p[9]>335?.35:1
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
  for(let i=0;i<7;i++){mould();for(let k=0;k<3;k++)pose();const {r}=residual();r.forEach(([a,b],i)=>{const e=Math.hypot(a,b);soft[i]=e<2.5?1:Math.sqrt(2.5/e)})}
  const {R,r}=residual(),err=r.filter((_,i)=>!browIds.has(i)).map(q=>Math.hypot(q[0],q[1])).sort((a,b)=>a-b)
  // Sourcils : ce que la peau n'explique pas devient le tracé, nœud par nœud.
  const path=Array(20).fill(0),c=Math.cos(cam[2]),s=Math.sin(cam[2]);let thick=0
  for(const side of ['l','r'])brows[side].forEach(([u,d],k)=>{
    const o=(side==='l'?0:10)+k*2,ax=(r[u][0]+r[d][0])/2,ay=(r[u][1]+r[d][1])/2
    path[o]=clamp((c*ax+s*ay)*(side==='l'?1:-1)*(k?.7:1),-8,8);path[o+1]=clamp(-s*ax+c*ay,-9,9);if(k<4)thick+=(r[u][1]-r[d][1])/8
  })
  const person=Array(identity.comps.length).fill(0),sculpt=Object.fromEntries(sculptKeys.map(k=>[k,0])),move={}
  rows.forEach((q,j)=>{if(q.kind==='person')person[q.key]=x[j];else if(q.kind==='sculpt')sculpt[q.key]=x[j];else move[q.key]=x[j]})
  return {person,sculpt,move,browPath:path,browThick:thick,error:err[err.length>>1],worst:err[Math.floor(err.length*.95)],pose:{yaw:cam[0],pitch:cam[1],roll:cam[2],distance:1/cam[6]}}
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

// Tables relevées sur nos propres rendus : même mesure, réglage connu.
const lookup=(x,xs,ys)=>{const up=xs[0]<xs.at(-1);if(up?x<=xs[0]:x>=xs[0])return ys[0];for(let i=1;i<xs.length;i++)if(up?x<=xs[i]:x>=xs[i])return ys[i-1]+(ys[i]-ys[i-1])*(x-xs[i-1])/(xs[i]-xs[i-1]);return ys.at(-1)}
const irisTable=[[.77,.36,.62],[1.29,1.45,.60],[.98,.82,.60],[1.03,.45,.58],[.48,.22,.36],[.44,.26,.15]]
export function colours(l){
  const m=[0,.25,.5,.75,1],q=l.skin,melanin=.3*lookup(q[1],[1.41,1.28,1.03,.72,.36],m)+.4*lookup(q[1]/q[0],[.85,.81,.725,.59,.52],m)+.3*lookup(q[2]/q[0],[.74,.665,.52,.35,.33],m)
  const v={melanin:+melanin.toFixed(3),lipColor:lookup(l.lips[1]/q[1],[.80,.70,.48,.40],[.1,.4,.9,1.5]),paint:0,hairTone:clamp(1-1.7*lum(l.brow),.05,1),hairDye:0,hairGrey:0}
  const shade=Math.min(lum(l.chin),lum(l.above))/lum(q);v.beard=clamp((.72-shade)*2.2,0,1)
  if(l.iris){const [r,g,b]=l.iris,score=irisTable.map(([a,c,y])=>Math.hypot(Math.log(g/r/a),.6*Math.log(b/r/c),.3*Math.log(lum(l.iris)/y)));v.iris=score.indexOf(Math.min(...score))}
  v.opening=clamp(.55+(l.open-.83)*1.1,.3,.8);return v
}

/** Photo → réglages de l'atelier. */
export async function read(source,face,identity){
  const W=source.naturalWidth||source.videoWidth||source.width,H=source.naturalHeight||source.videoHeight||source.height,k=Math.min(1,1280/Math.max(W,H))
  const cv=document.createElement('canvas');cv.width=Math.round(W*k);cv.height=Math.round(H*k);cv.getContext('2d',{willReadFrequently:true}).drawImage(source,0,0,cv.width,cv.height)
  const [found,table]=await Promise.all([detect(cv),landmarks()]);if(!found)return null
  const f=fit(found,cv.width/cv.height,face,identity,table)
  const seen=look(cv.getContext('2d'),found.marks)
  return {...f,look:seen,count:found.count,values:{...colours(seen),browThick:clamp(1.2+f.browThick*.3,.5,1.8),gender:0,person:f.person,...f.sculpt,browPath:f.browPath}}
}
