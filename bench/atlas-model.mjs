import encoded from '../assets/skull/mesh.js'
import {atlasX,atlasY,warpColumn} from '../src/render/atlas.js'
function unpack(encoded){
const binary=atob(encoded),bytes=new Uint8Array(binary.length)
for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
const [count,n,jawStart,jawVertex]=new Uint32Array(bytes.buffer,0,4)
const raw=new Int16Array(bytes.buffer,16,4*count)
const source=new Float32Array(count*3),ao=new Float32Array(count)
for(let i=0;i<count;i++){
  for(let k=0;k<3;k++)source[3*i+k]=raw[i*4+k]/128
  ao[i]=raw[i*4+3]/32767
}
const triangles=new Uint32Array(bytes.buffer,16+8*count,n)
return {positions:source,indices:triangles,ao,jawStart,jawVertex}
}
import {userMesh} from '../src/cranial.js'
const loaded=new Map([['female',unpack(encoded)]])
const pending=new Map()
export function available(id){return loaded.has(id)}
export function releaseMesh(id){if(id.startsWith('local-'))loaded.delete(id)}
export async function prepareMesh(id='female'){
  if(loaded.has(id))return
  if(pending.has(id))return pending.get(id)
  const loading=(async()=>{
    const source=id==='male'?await import('../assets/skull/male-mesh.js'):
      id==='neanderthal'?await import('../assets/skull/neanderthal-mesh.js'):
      id==='erectus'?await import('../assets/skull/erectus-mesh.js'):null
    loaded.set(id,source?unpack(source.default):await userMesh(id))
  })()
  pending.set(id,loading)
  try{await loading}finally{pending.delete(id)}
}
export function geometry(params=null,id=params?.baseId??'female'){
  const mesh=loaded.get(id)
  if(!mesh)throw Error('Modèle en cours de chargement')
  const {positions:source,indices:triangles,ao,jawStart,jawVertex}=mesh
  const p=params?new Float32Array(source.length):source
  if(params)for(let i=0;i<p.length;i+=3){
    const x=source[i],y=source[i+1],z=source[i+2]
    const h=atlasY(x,y,params)
    const jaw=i>=jawVertex*3
    // Keep the condyles seated. Taper the mandibular controls away from
    // the chin and angle, without changing the labels or topology.
    const u=jaw?Math.min(1,Math.max(0,(-y-32)/52)):0
    const weight=u*u*(3-2*u)
    const chin=weight*Math.exp(-((x/35)**2)-((z-5)/48)**2)
    p[i]=atlasX(x,params)*(1+(params.jawWidth-1)*weight)
    p[i+1]=h-params.chinHeight*chin
    p[i+2]=warpColumn(x,params)(h,z)+params.chinDepth*chin
  }
  return [p,triangles,ao,jawStart]
}
