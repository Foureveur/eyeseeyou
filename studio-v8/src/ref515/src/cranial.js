// Stage 1. Small registered fields are shared with the volume solver.
// Full meshes are loaded only in the 3D viewer or when skin is removed.
import female from '../assets/skull/field.js'
import male from '../assets/skull/male-field.js'
import neanderthal from '../assets/skull/neanderthal-field.js'
import erectus from '../assets/skull/erectus-field.js'
import {distances} from './distances.js'

export const baseKeys=['baseId','donorId','boneBlend','boneZone']
const items=new Map()
function register(id,name,kind,field,jaw=true){
  items.set(id,{id,name,kind,jaw,distance:distances[id],field:new Int16Array(Uint8Array.from(atob(field),c=>c.charCodeAt(0)).buffer)})
}
register('female','Sapiens · femme','Scanner · Visible Human Female',female)
register('male','Sapiens · homme','Scanner · Visible Human Male',male)
register('neanderthal','Néandertal','La Ferrassie 1 · moulage numérisé',neanderthal,false)
register('erectus','Homo erectus','Reconstitution en céramique',erectus,false)

export const catalogue=()=>Array.from(items.values())
export const hasBase=id=>items.has(id)
export function base(id='female'){
  const model=items.get(id)
  if(!model)throw Error('Base absente de cet appareil. Importe le maillage dans Crâne 3D.')
  return model
}
export function options(select,selected){
  select.replaceChildren()
  for(const entry of catalogue())select.add(new Option(entry.name,entry.id))
  select.value=selected
}
export const stamp=c=>[c.baseId,c.donorId,c.boneBlend,c.boneZone].join(':')
export const calibratedPatch=id=>({baseId:id,distance:base(id).distance,boneBlend:0})
export function resetMissing(c){
  let missing=false
  if(!hasBase(c.baseId)){c.baseId='female';missing=true}
  if(!hasBase(c.donorId)){c.donorId='male';missing=true}
  if(missing)c.boneBlend=0
  return missing
}

// IndexedDB keeps user geometry out of profile JSON, URLs and messages.
// An import exists on this origin only, under a non-identifying key.
const cache=new Map()
let database
function db(){
  return database??=new Promise((resolve,reject)=>{
    const task=indexedDB.open('partiqle.eye5.anatomy',1)
    task.onupgradeneeded=()=>{
      task.result.createObjectStore('records')
      task.result.createObjectStore('meshes')
    }
    task.onsuccess=()=>resolve(task.result)
    task.onerror=()=>reject(task.error)
    task.onblocked=()=>reject(Error('Bibliothèque verrouillée.'))
  })
}
async function request(store,method,...args){
  const database=await db()
  return new Promise((resolve,reject)=>{
    const task=database.transaction(store).objectStore(store)[method](...args)
    task.onsuccess=()=>resolve(task.result)
    task.onerror=()=>reject(task.error)
  })
}
export async function restoreBases(){
  try{
    if(!globalThis.indexedDB)return false
    const rows=await request('records','getAll')
    const previous=new Set([...items.keys()].filter(id=>id.startsWith('local-')))
    let changed=false
    for(const entry of rows)if(entry.id?.startsWith('local-')&&entry.field instanceof Int16Array&&
       entry.field.length===137*81*2&&entry.distance>=10&&entry.distance<=160){
      if(!previous.delete(entry.id)){items.set(entry.id,entry);changed=true}
    }
    for(const id of previous){items.delete(id);cache.delete(id)}
    return changed||previous.size>0
  }catch{ /* Browsers may disable private storage. The built-ins still work. */ }
}
async function write(id,entry,mesh){
  const database=await db()
  await new Promise((resolve,reject)=>{
    const t=database.transaction(['records','meshes'],'readwrite')
    for(const [key,value] of [['records',entry],['meshes',mesh]]){
      const store=t.objectStore(key)
      if(entry)store.put(value,id)
      else store.delete(id)
    }
    t.oncomplete=resolve
    t.onabort=t.onerror=()=>reject(Error('Stockage local indisponible ou plein.'))
  })
}
export async function addBase(name,distance,field,mesh,centreY=0){
  const id='local-'+crypto.randomUUID()
  const entry={id,distance,field,centreY,name:name.trim().slice(0,54)||'Mon crâne',kind:'Import local · calage manuel',jaw:mesh.jawStart<mesh.indices.length}
  await write(id,entry,mesh)
  items.set(id,entry)
  cache.clear();cache.set(id,mesh)
  return id
}
export async function forgetBase(id){
  if(!id.startsWith('local-'))return
  await write(id)
  cache.delete(id)
  items.delete(id)
  if(typeof BroadcastChannel==='function'){
    const library=new BroadcastChannel('partiqle.eye5.library')
    library.postMessage('refresh')
    library.close()
  }
}
export async function userMesh(id){
  if(!cache.has(id)){
    const mesh=await request('meshes','get',id)
    if(!mesh)throw Error('Maillage absent. Importe de nouveau le fichier.')
    cache.clear();cache.set(id,mesh)
  }
  return cache.get(id)
}
