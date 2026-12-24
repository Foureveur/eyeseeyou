import {readFile,writeFile} from 'node:fs/promises'
const R=process.env.R||new URL('../../',import.meta.url).pathname;globalThis.fetch=async u=>{const b=await readFile(u);return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}}
const {Face,unpack}=await import(R+'src/mesh.js'),{sculptDefaults}=await import(R+'src/sculpt.js'),src=await readFile(R+'src/main.js','utf8')
const face=new Face(await unpack(R+'assets/head.bin')),id=await unpack(R+'assets/identity.bin'),L=JSON.parse(await readFile(R+'assets/landmarks.json')).points,w=new Float32Array(face.shapes.length),ch=eval('('+src.match(/const character=(\{.*?\})/s)[1]+')')
const zero=id.comps.map(()=>0),T=face.render.tri,I=face.render.ids
const dump=async(n,s)=>{face.setIdentity(id,zero,s);face.pose(w.fill(0),null,true);await writeFile(`os/${n}.f32`,Buffer.from(Float32Array.from(face.data).buffer))
 const P=k=>{const q=L[k];let p=[0,0,0],t=0;for(let i=0;i<4;i++){t+=q[4+i];for(let c=0;c<3;c++)p[c]+=face.neutral[q[i]*3+c]*1e3*q[4+i]}return p.map(x=>+(x/t).toFixed(1))}
 await writeFile(`os/${n}.json`,JSON.stringify(Object.fromEntries(L.map((_,k)=>[k,P(k)]))))}
const off={...sculptDefaults,...ch};off.structure=0
await dump('moy',null);await dump('base',off);if(ch.structure)await dump('essai',{...sculptDefaults,...ch})
const tri=[];for(let t=0;t<T.length;t+=3){const a=[0,1,2].map(k=>I[T[t+k]]);if(a.some(v=>v<face.N&&face.pack.arrays.part[v]))continue;tri.push(...a)}
await writeFile('os/tri.u32',Buffer.from(Uint32Array.from(tri).buffer));const NN=face.data.length/4,m=new Uint8Array(NN);for(let v=0;v<NN;v++)m[v]=face.masks[v*16+10];await writeFile('os/ear.u8',m)
console.log(face.N,tri.length/3)
