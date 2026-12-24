// retournés sur le maillage de rendu, hors bord des lèvres, par rapport à la tête brute + temps
import {readFile} from 'node:fs/promises'
globalThis.fetch=async u=>{const b=await readFile(u);return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}}
const R=process.env.R||new URL('../../',import.meta.url).pathname,{Face,unpack}=await import(R+'src/mesh.js'),{sculptDefaults,sculptKeys:SK,boneKeys:BK}=await import(R+'src/sculpt.js'),src=await readFile(R+'src/main.js','utf8'),f=new Face(await unpack(R+'assets/head.bin')),id=await unpack(R+'assets/identity.bin'),ch={...sculptDefaults,...eval('('+src.match(/const character=(\{.*?\})/s)[1]+')')}
if(!process.env.V9)ch.structure=0
const sculptKeys=[...SK,...(BK??[])];const T=f.render.tri,I=f.render.ids,w=new Float32Array(f.shapes.length);let c0=id.comps.map(()=>0)
const run=x=>{f.setIdentity(id,c0,x);f.pose(w,null,true);return Float32Array.from(f.data)}
const no=(d,t)=>{const a=I[T[t]]*4,b=I[T[t+1]]*4,c=I[T[t+2]]*4,x=d[b]-d[a],y=d[b+1]-d[a+1],z=d[b+2]-d[a+2],u=d[c]-d[a],v=d[c+1]-d[a+1],q=d[c+2]-d[a+2];return [y*q-z*v,z*u-x*q,x*v-y*u]}
const AR=f.pack.arrays,K=AR.masks.length/f.N;const vis=[...Array(T.length/3).keys()].map(t=>{const p=[0,1,2].map(k=>{const v=I[T[t*3+k]];return v});return p.every(v=>v>=f.N||!AR.part[v]&&AR.masks[v*K+4]<128)&&p.some(v=>v<f.N)});const bad=(a,b)=>{let n=0;for(let t=0;t<T.length;t+=3){if(process.env.VIS&&!vis[t/3])continue;const p=no(a,t),q=no(b,t);if(Math.hypot(...p)>1e-12&&p[0]*q[0]+p[1]*q[1]+p[2]*q[2]<0)n++}return n}
const v9=run(ch),o=[]
const G={'charpente 1':{structure:1},'1.5':{structure:1.5},'2':{structure:2},'-1':{structure:-1},'2+tous os':{structure:2,boneJaw:1.5,muscleJaw:1.5,muscleNeck:1.5,boneTemple:1.5},'2 fermé':{structure:2,boneAngle:-2},'2 ouvert':{structure:2,boneAngle:2},'2 joue creuse':{structure:2,fatCheek:-2},'2 joue pleine':{structure:2,fatCheek:2},'2 + poids 2':{structure:2,weight:2},'2 maigre':{structure:2,weight:-2},'os bas grand':{structure:2,jawY:2,jawSize:2},'os haut petit':{jawY:-2,jawSize:-2},'os V':{structure:1,jawShape:-2,jawZ:-2},'os carré':{structure:2,jawShape:2,jawZ:2,jawRamus:2},'2 mâchoire large':{structure:2,jawWidth:2,jawAngle:2}}
if(!process.env.V9){for(const [k,x] of Object.entries(G)){const t0=performance.now(),d=run({...ch,...x});o.push(k+': '+bad(v9,d)+' ('+(performance.now()-t0).toFixed(0)+'ms)')}console.log(o.join('\n'))
let s=7;const rnd=()=>(s=s*16807%2147483647)/2147483647,g=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.2832*rnd()),r=[];for(let i=0;i<8;i++){c0=id.comps.map(()=>g());const b=run(ch);r.push([1,1.5,2].map(v=>bad(b,run({...ch,structure:v}))).join('/'))}console.log('8 têtes à 1/1.5/2 :',r.join('  '));c0=id.comps.map(()=>0)}
const l=[];for(const k of sculptKeys)for(const v of [-2,2]){const n=bad(v9,run({...ch,[k]:v}));if(n>9)l.push([k,v,n])}
console.log('curseurs ±2:',l.sort((a,b)=>b[2]-a[2]).map(x=>x.join(' ')).join(' | '),'total',l.reduce((a,x)=>a+x[2],0))
