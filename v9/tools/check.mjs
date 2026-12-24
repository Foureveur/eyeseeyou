// node v9/tools/check.mjs : la mise à jour partielle (paupières) doit être identique au calcul complet.
import {readFile} from 'node:fs/promises'
import {Face,unpack} from '../src/mesh.js'
import {grow} from '../src/strands.js'
import {sculptKeys,boneKeys,sculptDefaults} from '../src/sculpt.js'
import {rotation} from '../src/render.js'
import {muscles,retarget} from '../src/camera.js'
import {Behaviour} from '../src/behaviour.js'
import {Pursuit} from '../src/pursuit.js'
import {SPAN,aim,binocular,distanceOf,gazeDefaults,locate} from '../src/gaze.js'
import {Presence} from '../../src/presence/index.js'
import {Hair,hairDefaults,hairStyles,POINTS} from '../src/hair.js'
globalThis.fetch=async u=>{const b=await readFile(u);return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}}
const at=n=>new URL('../assets/'+n,import.meta.url),fail=[]
const ok=(name,pass,info='')=>{console.log(pass?'ok  ':'KO  ',name,info);pass||fail.push(name)}
let t=performance.now();const face=new Face(await unpack(at('head.bin')))
ok('chargement',face.total>90000,`${face.total} sommets, ${(performance.now()-t).toFixed(0)} ms`)
const identity=await unpack(at('identity.bin'));let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647
const same=()=>{const d=face.data.slice(),n=face.normal.slice();face.pose(w,gaze,true);let e=0,k=0;for(let i=0;i<d.length;i++)e=Math.max(e,Math.abs(d[i]-face.data[i]));for(let i=0;i<n.length;i++)k+=n[i]!==face.normal[i];return [e,k]}
const w=new Float32Array(face.shapes.length),gaze={}
let worst=0,normals=0,inside=0,ms={full:0,eyes:0},runs=24
for(let r=0;r<runs;r++){
  if(r%6===0)face.setIdentity(identity,identity.comps.map(()=>r?(rnd()-.5)*3:0),r>6?Object.fromEntries(sculptKeys.map(k=>[k,k==='gender'?rnd()*2-1:(rnd()*2-1)*2.5])):null)
  for(let i=0;i<w.length;i++)w[i]=rnd()<.2?rnd()*.8:0
  const look=()=>{for(const s of [2,3]){const x=(rnd()-.5)*.9,y=(rnd()-.5)*.6,l=Math.hypot(x,y,1);gaze[s]=[x/l,y/l,1/l]}}
  look();t=performance.now();face.pose(w,gaze,true);ms.full+=performance.now()-t
  for(let i=0;i<w.length;i++)if(face.eyeShapes[i])w[i]=rnd()
  look();t=performance.now();face.pose(w,gaze);ms.eyes+=performance.now()-t
  const [e,k]=same();worst=Math.max(worst,e);normals+=k
  for(const l of face.lids){const j=face.joints[l.side],o=l.v*4;if(Math.hypot(face.cage[o]-j[0],face.cage[o+1]-j[1],face.cage[o+2]-j[2])<face.radius-1e-6)inside++}
}
ok('partiel = complet',worst===0&&normals===0,`écart ${worst} m, ${normals} normales`)
ok('paupières hors du globe',inside===0,`${inside} sommets`)
ok('valeurs finies',face.data.every(Number.isFinite)&&face.normal.every(Number.isFinite))
console.log(`     visage ${(ms.full/runs).toFixed(2)} ms, paupières ${(ms.eyes/runs).toFixed(2)} ms`)
face.setIdentity(null,[]);face.pose(w.fill(0),null,true);const hair=grow(face)
ok('poils finis',Object.values(hair).every(g=>{const a=g.data??g;return !ArrayBuffer.isView(a)||a.every(Number.isFinite)}),Object.keys(hair).join(' '))
const before=hair.brow.count,edited=hair.growBrow({browPath:Array(20).fill(3),browThick:2,browArch:2})
ok('sourcils retracés',edited.data.every(Number.isFinite)&&edited.count>before*.6&&edited.anchors.every(Boolean),`${before} → ${edited.count} poils`)
// Chevelure : chaque coiffure reste finie, hors de la peau, et dans le temps d'un geste.
const mane=new Hair(face);mane.survey();let bad=[],sunk=0,slowest=0
const combs=[...Object.values(hairStyles).map(s=>s.v),...Array.from({length:8},()=>({hairLength:rnd()*1.2,hairSides:rnd(),hairLayers:rnd(),hairVolume:rnd()*2,hairLift:rnd(),hairBack:rnd()*2-1,hairPart:rnd()*2-1,hairPartAmt:rnd(),hairFringe:rnd(),hairFace:rnd(),hairTuck:rnd(),hairCurl:rnd(),hairTie:Math.floor(rnd()*3),hairLine:rnd(),hairTemple:rnd(),hairCrown:rnd()}))]
combs.forEach((v,k)=>{const t=performance.now();mane.style({...hairDefaults,...v});slowest=Math.max(slowest,performance.now()-t);if(!mane.count||!mane.data.every(Number.isFinite))bad.push(k);for(let i=0;i<mane.count;i++)for(let j=1;j<POINTS-1;j++){const o=mane.offset(i)+j*4;if(mane.distance(mane.data[o],mane.data[o+1],mane.data[o+2])<-.002)sunk++}})
ok('coiffures finies',!bad.length,`${combs.length} essais, ${slowest.toFixed(0)} ms au pire`)
ok('cheveux hors de la peau',sunk/(combs.length*mane.roots.length*30)<.002,`${sunk} points à plus de 2 mm`)
// Miroir et présence : chaque muscle commandé existe, et une minute de vie reste finie et mesurée.
const lost=muscles.filter(n=>!(n in face.index));ok('muscles du miroir',!lost.length,lost.join(' ')||`${muscles.length} commandes`)
// Contact des lèvres : aucune mimique du miroir ne doit les croiser, et une bouche que la personne ferme doit être close.
{const rest={yaw:0,pitch:0,roll:0,browInnerL:0,browInnerR:0,browOuterL:0,browOuterR:0,browDownL:0,browDownR:0,sneerL:0,sneerR:0,puff:0},both=(k,v)=>({[k+'Left']:v,[k+'Right']:v}),q=new Float32Array(face.shapes.length)
const faces=[[{jawOpen:.3,mouthClose:.3},0],[{mouthRollLower:.7,mouthRollUpper:.6,...both('mouthPress',.5)}],[{...both('mouthFrown',.7),mouthShrugLower:.7,mouthShrugUpper:.4}],[{jawForward:.6,mouthShrugLower:.4}],[{jawOpen:.25},0],[{mouthPucker:1}],[{...both('mouthSmile',.9),jawOpen:.5}]]
let cross=0,slit=0;for(const [scores,gap] of faces){const m=retarget(scores,rest,{left:{x:0,y:0,blink:0},right:{x:0,y:0,blink:0}},{},gap);q.fill(0);for(const n in m)q[face.index[n]]=m[n];face.pose(q,gaze,true)
  const g=face.pairs.map(([u,l,,y])=>(face.cage[u*4+1]-face.cage[l*4+1]-y)*1e3);cross=Math.min(cross,...g);if(gap===0)slit=Math.max(slit,...g)}
ok('lèvres sans croisement',cross>-.8,`${cross.toFixed(2)} mm au pire`);ok('bouche fermée close',slit<.4,`jour ${slit.toFixed(2)} mm`);face.pose(w,gaze,true)}
// Poursuite : un geste franc est rejoint vite, un visage immobile et bruité ne tremble pas.
{const run=f=>{const p=new Pursuit();const o=[];for(let i=0;i<120;i++){const t=i*1000/60,c=Math.max(0,Math.floor((t-45)/40)*40);p.begin(c+1,t+1,1/60,.25);o.push(p.read('a',f(c)))}return o}
const step=run(t=>t<480?0:1),late=step.findIndex(v=>v>.9)*1000/60-480,noise=run(t=>.3+Math.sin(t*7.7)*.02);ok('poursuite du miroir',late<190&&Math.max(...step)<1.15&&Math.max(...noise.slice(60))-Math.min(...noise.slice(60))<.04,`geste rejoint en ${late.toFixed(0)} ms, bruit ${(Math.max(...noise.slice(60))-Math.min(...noise.slice(60))).toFixed(3)}`)}
{
  const E=new Presence({seed:7}),B=new Behaviour(face),c={mood:'neutre',intensity:1,life:1,react:1,posture:1,breathing:1,headFollow:.3,...gazeDefaults,opening:.55,asym:.7,echo:.7,mirrorGain:1,mirrorMouth:1,mirrorBrows:1,mirrorEyes:1,mirrorHead:1,mirrorSmooth:.25,mouthOpen:0,teethTop:0,teethLow:0,smile:0,lipStretch:0,pucker:0,funnel:0,lipPress:0}
  const e={x:.5,y:0,blink:0,wide:0,squint:0},sample={w:Object.fromEntries(muscles.map(n=>[n,.5])),head:{yaw:.4,pitch:.1,roll:.1,tx:5,ty:0,tz:0},eyes:{left:e,right:e}}
  let sane=true,turn=0,held=0;for(let i=0;i<3600;i++){
    const t=i/60,f=E.step(1/60,{target:t>4&&t<30?{kind:'face',x:.2,y:0,near:.4,confidence:1,revision:1}:null,light:.45},{personality:'curious'})
    B.step(1/60,f,c,{sample:t>40&&t<50?sample:null,echo:{smile:t>10&&t<14?1:0,brow:0,jaw:0}})
    if(!B.weights.every(Number.isFinite)||!Object.values(B.out).every(Number.isFinite))sane=false
    if(t<40)turn=Math.max(turn,Math.abs(B.out.yaw));if(i===49*60)held=B.out.yaw
  }
  ok('présence et miroir',sane&&turn<.25&&Math.abs(held-.4)<.02&&B.blend===0,`tête au repos ${(turn*57.3).toFixed(1)}° max, miroir ${(held*57.3).toFixed(1)}° pour 22,9°`)
}
// Regard : les deux axes visuels se croisent sur la cible, où qu'elle soit et quelle que soit la pose de la tête.
{
  let miss=0,near=0,far=0;const mid=[0,1,2].map(i=>(face.joints[2][i]+face.joints[3][i])/2)
  for(let k=0;k<400;k++){
    const h={yaw:(rnd()-.5)*.6,pitch:(rnd()-.5)*.4,roll:(rnd()-.5)*.4,x:(rnd()-.5)*.02,y:0,z:0},D=.18+rnd()*1.2,look=[(rnd()-.5)*.9,(rnd()-.5)*.6]
    const {out,point}=binocular(face.joints,h,look,D,{...gazeDefaults,kappa:0}),m=rotation(h.yaw,h.pitch,h.roll,face.joints[1],[h.x,h.y,h.z]).m4
    for(const s of [2,3]){
      const [y,p]=out[s],d=[Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)],tr=(v,w)=>[0,1,2].map(i=>m[i]*v[0]+m[4+i]*v[1]+m[8+i]*v[2]+w*m[12+i]),D3=tr(d,0),e=tr(face.joints[s],1),v=point.map((x,i)=>x-e[i]),t=v[0]*D3[0]+v[1]*D3[1]+v[2]*D3[2]
      miss=Math.max(miss,Math.hypot(...v.map((x,i)=>x-D3[i]*t)))
    }
  }
  const flat={yaw:0,pitch:0,roll:0,x:0,y:0,z:0},toe=D=>{const o=binocular(face.joints,flat,[0,0],D,gazeDefaults).out;return (o[3][0]-o[2][0])*57.3};near=toe(.15);far=toe(2)
  const a=aim([.1,.05,mid[2]+.5],mid),back=distanceOf(a.near),R=Math.hypot(.1-mid[0],.05-mid[1],.5)
  ok('convergence sur un point',miss<1e-6&&Math.abs(back-R)<1e-3,`écart ${(miss*1e3).toFixed(4)} mm · axes à 15 cm ${near.toFixed(1)}°, à 2 m ${far.toFixed(1)}°`)
  // Personne synthétique : 6 cm à droite, 3 cm plus bas que la webcam, à 60 cm.
  const M=[],put=(i,x,y,z=.6)=>M[i]={x:.5-x/z/1.2,y:.5-y/z/(1.2/(4/3)),z:0};put(33,.0155-.0+.089,-.03);put(263,.0155,-.03);put(168,.06,-.03);put(13,.06,-.1)
  const w=locate(M,null,4/3);ok('position de la personne',Math.hypot(w.x-.06,w.y+.03,w.z-.6)<.005,[w.x,w.y,w.z].map(v=>(v*100).toFixed(1)).join(' ')+' cm')
}
// Un mouvement régulier doit déplacer la peau régulièrement : un sommet qui saute fait vibrer les ombres.
{const f=new Face(await unpack(at('head.bin'))),v=new Float32Array(f.shapes.length);let a,b,jumps=0;f.setIdentity(null,[],{browRidge:.7,eyeZ:-.45,asym:.7})
for(let i=0;i<21;i++){for(const s of ['_l','_r']){v[f.index['brow_lowerer'+s]]=.2+i*.01;v[f.index['inner_brow_raiser'+s]]=.1+i*.0075}f.pose(v,{2:[0,0,1],3:[0,0,1]},true);const d=f.data.slice();if(a)for(let k=0;k<d.length;k+=4)if(Math.hypot(d[k]-2*b[k]+a[k],d[k+1]-2*b[k+1]+a[k+1],d[k+2]-2*b[k+2]+a[k+2])>3e-5)jumps++;a=b;b=d}
ok('peau stable en mouvement',jumps/19<60,`${(jumps/19).toFixed(0)} sommets sautent par image`)}
// Paupière haute : la ligne que l'on voit (l'arête la plus basse de son épaisseur) tourne toujours dans le même sens.
{const f=new Face(await unpack(at('head.bin'))),v=new Float32Array(f.shapes.length),R=f.radius*1e3;let low=9,high=-9
for(let r=0;r<6;r++){f.setIdentity(identity,identity.comps.map(()=>r?(rnd()-.5)*3:0),null);f.pose(v,{2:[0,0,1],3:[0,0,1]},true)
  const j=f.joints[2],skin=new Set(f.orbit[2]),p=i=>[0,1,2].map(k=>(f.data[i*4+k]-j[k])*1e3),ring=f.rings.L.map(p),xs=ring.map(q=>q[0]),a=Math.min(...xs)+3.5,b=Math.max(...xs)-2,E=[],P=[]
  // Aux deux pointes, la peau du bas est à moins de 1,2 mm : on s'arrête avant de la confondre avec celle du haut.
  // Bord haut de l'anneau, puis arêtes de peau proches de lui et devant le globe.
  const cut=(q,k,x)=>(q[0]-x)*(k[0]-x)<=0&&q[0]!==k[0]?(t=>q.map((c,i)=>c+(k[i]-c)*t))((x-q[0])/(k[0]-q[0])):null
  for(let q=0;q<f.quads.length;q+=4)for(let k=0;k<4;k++){const i=f.quads[q+k],l=f.quads[q+(k+1)%4];if(skin.has(i)&&skin.has(l))E.push([p(i),p(l)])}
  for(let x=a;x<b;x+=.5){const rim=Math.max(...ring.map((q,i)=>cut(q,ring[(i+1)%ring.length],x)?.[1]??-99));let y=99
    for(const [q,k] of E){const c=cut(q,k,x);if(c&&Math.abs(c[1]-rim)<1.2&&Math.hypot(...c)>R+.05&&c[2]>4)y=Math.min(y,c[1])}P.push(y)}
  for(let i=4;i<P.length-4;i++){const d=(P[i+4]-P[i-4])/4,k=-(P[i+4]-2*P[i]+P[i-4])/4/(1+d*d)**1.5;low=Math.min(low,k);high=Math.max(high,k)}}
ok('paupière haute sans rupture',low>.01&&high<.1,`courbure ${low.toFixed(3)} à ${high.toFixed(3)} par mm`)}
// Charpente : aux extrêmes, aucune facette de peau visible ne doit se retourner (hors commissure : les lèvres y sont en contact et blendCorners les lisse).
{
  const f=new Face(await unpack(at('head.bin'))),T=f.render.tri,I=f.render.ids,A=f.pack.arrays,K=A.masks.length/f.N,z=new Float32Array(f.shapes.length)
  const run=x=>{f.setIdentity(null,[],{...sculptDefaults,...x});f.pose(z,null,true);return Float32Array.from(f.data)}
  const no=(d,t)=>{const [a,b,c]=[0,1,2].map(k=>I[T[t+k]]*4),x=d[b]-d[a],y=d[b+1]-d[a+1],e=d[b+2]-d[a+2],u=d[c]-d[a],v=d[c+1]-d[a+1],q=d[c+2]-d[a+2];return [y*q-e*v,e*u-x*q,x*v-y*u]}
  const rest=run({}),see=[];for(let t=0;t<T.length;t+=3){const v=[0,1,2].map(k=>I[T[t+k]]);if(v.every(i=>i>=f.N||!A.part[i]&&A.masks[i*K+4]<128&&A.masks[i*K+3]<128)&&v.some(i=>i<f.N))see.push(t)}
  let most=0,where='';const cases=[{structure:2},...boneKeys.slice(1).flatMap(k=>[-2,2].map(v=>({structure:1,[k]:v}))),{structure:2,jawY:2,jawSize:2},{jawY:-2,jawSize:-2},{structure:1,jawShape:-2,jawZ:-2},{structure:2,weight:2},{structure:2,weight:-2,fatCheek:-2}]
  for(const c of cases){const d=run(c);let n=0;for(const t of see){const p=no(rest,t),q=no(d,t);if(Math.hypot(...p)>1e-12&&p[0]*q[0]+p[1]*q[1]+p[2]*q[2]<0)n++}if(n>most){most=n;where=JSON.stringify(c)}}
  ok('charpente sans repli',!most,`${cases.length} extrêmes, ${most} facettes au pire ${where}`)
}

process.exit(fail.length?1:0)
