import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {detectPortrait} from '../src/portrait-detect.js'

const workerSource=readFileSync(new URL('../src/mirror-worker.js',import.meta.url),'utf8')
const file=new Blob(['test'],{type:'image/jpeg'})
const face=Array.from({length:478},(_,i)=>({x:i/478,y:.6,z:-.05,visibility:0}))

// Execute the real worker protocol with a stub detector. No video or
// portrait is needed to verify the two MediaPipe entry points.
function setup(t){
  const state={faces:[face],workers:[],width:2016,height:4032}
  const expose=(name,value)=>{
    const previous=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name])
  }
  expose('location',new URL('http://127.0.0.1:5189/index.html'))
  expose('window',{})
  expose('document',{baseURI:location.href,createElement:()=>({
    getContext:()=>({drawImage:(...args)=>{state.draw=args.slice(1)}})
  })})
  expose('createImageBitmap',async(image,options)=>{
    if(state.invalid)throw Error('decode')
    const bitmap={close(){this.closed=true}}
    if(image===file){
      state.orientation=options.imageOrientation
      state.input=bitmap
      return Object.assign(bitmap,{width:state.width,height:state.height})
    }
    state.frame=bitmap
    return bitmap
  })
  expose('Worker',class{
    constructor(url){
      this.url=url
      state.workers.push(this)
      this.context={Blob,URL:{createObjectURL:()=>'blob:asset'},importScripts:path=>{state.bundle=path},
        postMessage:data=>queueMicrotask(()=>this.onmessage({data})),
        Vision:{FaceLandmarker:{createFromOptions:async(_,settings)=>{
          state.settings=settings
          return {
            detect:()=>({faceLandmarks:state.faces}),
            detectForVideo:(_,time)=>({time})
          }
        }}}
      }
      runInNewContext(workerSource,this.context)
    }
    postMessage(data){
      if(state.cancel){state.cancel();return}
      return this.context.onmessage({data})
    }
    terminate(){this.stopped=true}
  })
  return state
}

test('Portrait · orientation puis réduction avant détection locale, 478 points sans métadonnées',async t=>{
  const s=setup(t)
  const {canvas,points}=await detectPortrait(file)
  assert.equal(s.orientation,'from-image')
  assert.deepEqual(s.draw,[0,0,800,1600])
  assert.deepEqual([canvas.width,canvas.height],[800,1600])
  assert.equal(s.settings.runningMode,'IMAGE')
  assert.equal(s.settings.numFaces,2)
  assert.equal(s.workers[0].url,location.origin+'/src/mirror-worker.js')
  assert.equal(points.length,478)
  assert.deepEqual(points[0],{x:0,y:.6,z:-.05})
  assert.ok(s.input.closed&&s.frame.closed&&s.workers[0].stopped)
})

test('Portrait · fichier vide, trop lourd ou illisible et interruption avant détection',async t=>{
  const s=setup(t)
  await assert.rejects(detectPortrait(new Blob()),/illisible/)
  const heavy=new Blob([file])
  Object.defineProperty(heavy,'size',{value:26*1024*1024})
  await assert.rejects(detectPortrait(heavy),/25 Mio/)
  s.invalid=true
  await assert.rejects(detectPortrait(file),/illisible/)
  await assert.rejects(detectPortrait(file,AbortSignal.abort()),{name:'AbortError'})
  assert.equal(s.workers.length,0)
})

test('Portrait · aucun visage, plusieurs, repères invalides et annulation libèrent le worker',async t=>{
  const s=setup(t)
  for(const [faces,reason] of [[[],/Aucun visage/],[[face,face],/Plusieurs visages/],[[face.slice(2)],/incomplets/]]){
    s.faces=faces
    await assert.rejects(detectPortrait(file),reason)
  }
  const ctrl=new AbortController()
  s.cancel=()=>ctrl.abort()
  await assert.rejects(detectPortrait(file,ctrl.signal),{name:'AbortError'})
  assert.equal(s.workers.length,4)
  assert.ok(s.workers.every(w=>w.stopped)&&s.frame.closed)
})

test('Miroir · le protocole sans option reste vidéo, un visage, horodatage et aperçu',async t=>{
  const s=setup(t)
  const worker=new Worker('src/mirror-worker.js')
  const responses=[]
  worker.onmessage=({data})=>responses.push(data)
  await worker.postMessage({files:{bundle:'vision_bundle.js'}})
  const frame={close(){}}
  await worker.postMessage({frame,time:260,preview:true})
  assert.equal(s.settings.runningMode,'VIDEO')
  assert.equal(s.settings.numFaces,1)
  assert.ok(s.settings.outputFaceBlendshapes&&s.settings.outputFacialTransformationMatrixes)
  assert.equal(responses[1].result.time,260)
  assert.equal(responses[1].preview,frame)
})

test('Portrait · le fichier autonome décode ses ressources embarquées, sans agrandir la photo',async t=>{
  const s=setup(t)
  location.href='file:///EyeSeeYou.html'
  await assert.rejects(detectPortrait(file),/serveur local/)
  window.packed=new Proxy({},{get:()=>btoa('asset')})
  s.width=640
  s.height=480
  const {canvas}=await detectPortrait(file)
  assert.deepEqual([canvas.width,canvas.height],[640,480])
  assert.match(s.workers[0].url,/^blob:/)
  assert.equal(s.bundle,'blob:asset')
  assert.ok(s.workers[0].stopped)
})
