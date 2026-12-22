import {paths as visionPaths} from './mirror.js'

// The selected file stays in this tab. The worker receives only the
// downsampled bitmap and loads the same local model as the live mirror.
const maxBytes=25*1024*1024
const maxEdge=1600
const unreadable='Image illisible. Essaie une photo JPEG, PNG ou WebP.'
const unavailable='Analyse du portrait indisponible. Vérifie les fichiers locaux du modèle.'
const cancelled=()=>new DOMException('Analyse du portrait annulée.','AbortError')
function check(signal){
  if(signal?.aborted)throw cancelled()
}

async function drawPhoto(file,canvas,signal){
  if(!(file instanceof Blob)||!file.size||file.type==='image/svg+xml'||(file.type&&!file.type.startsWith('image/')))
    throw Error(unreadable)
  if(file.size>maxBytes)throw Error('Image trop volumineuse. Taille maximale de 25 Mio.')
  let image
  try{
    // Orientation metadata is applied by the browser before measuring.
    image=await createImageBitmap(file,{imageOrientation:'from-image'})
    if(!image.width||!image.height)throw Error()
    check(signal)
    const scale=Math.min(1,maxEdge/Math.max(image.width,image.height))
    canvas.width=Math.max(1,Math.round(image.width*scale))
    canvas.height=Math.max(1,Math.round(image.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
  }catch{
    check(signal)
    throw Error(unreadable)
  }finally{image?.close()}
}

function analyze(frame,signal){
  const urls=[]
  return new Promise((resolve,reject)=>{
    let worker
    const finish=(error,result)=>{
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      worker?.terminate()
      for(const url of urls)URL.revokeObjectURL(url)
      if(error)reject(error)
      else resolve(result)
    }
    const fail=()=>finish(Error(unavailable))
    const abort=()=>finish(cancelled())
    const timer=setTimeout(()=>finish(Error('Analyse trop longue. Réessaie avec une photo plus légère.')),30000)
    signal?.addEventListener('abort',abort,{once:true})
    try{
      const {worker:path,...files}=visionPaths(urls)
      worker=new Worker(path)
      worker.onerror=worker.onmessageerror=fail
      worker.onmessage=({data})=>{
        if(data?.ready){
          try{worker.postMessage({frame},[frame])}catch{fail()}
        }else if(data?.result)finish(null,data.result.faceLandmarks)
        else fail()
      }
      worker.postMessage({files,mode:'IMAGE'})
    }catch{fail()}
  })
}

export async function detectPortrait(file,signal){
  check(signal)
  if(location.protocol==='file:'&&!window.packed)throw Error('Pour importer un portrait, ouvre l’atelier via son serveur local.')
  if(typeof createImageBitmap!=='function'||typeof Worker!=='function')
    throw Error('Ce navigateur ne prend pas en charge l’analyse locale des photos.')
  const canvas=document.createElement('canvas')
  let frame
  try{
    await drawPhoto(file,canvas,signal)
    check(signal)
    frame=await createImageBitmap(canvas).catch(()=>{throw Error(unreadable)})
    check(signal)
    const faces=await analyze(frame,signal)
    check(signal)
    if(!Array.isArray(faces))throw Error(unavailable)
    if(!faces.length)throw Error('Aucun visage détecté. Choisis une photo de face, bien éclairée.')
    if(faces.length>1)throw Error('Plusieurs visages détectés. Recadre la photo sur une seule personne.')
    const points=faces[0]
    if(points?.length!==478||!points.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)))
      throw Error('Repères du visage incomplets. Essaie une photo plus nette et de face.')
    return {canvas,points:points.map(({x,y,z})=>({x,y,z}))}
  }catch(error){
    canvas.width=canvas.height=1
    check(signal)
    throw error
  }finally{frame?.close()}
}
