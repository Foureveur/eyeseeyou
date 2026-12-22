// node v9/tools/check.mjs : la mise à jour partielle (paupières) doit être identique au calcul complet.
import {readFile} from 'node:fs/promises'
import {Face,unpack} from '../src/mesh.js'
import {grow} from '../src/strands.js'
import {sculptKeys} from '../src/sculpt.js'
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
process.exit(fail.length?1:0)
