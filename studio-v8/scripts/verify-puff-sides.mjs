// npm run build && npm start
// node scripts/verify-puff-sides.mjs http://127.0.0.1:5189/ [--save]
// Synthetic round trip. No camera, no saved pixels, no human benchmark.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||'http://127.0.0.1:5189/')
assert.ok(['http:','https:'].includes(url.protocol)&&['127.0.0.1','localhost','[::1]'].includes(url.hostname))
url.search='?profile=Nova'
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream']})
try{
  const page=await browser.newPage({permissions:[],viewport:{width:1180,height:840}})
  await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.lab?.mirror)
  const report=await page.evaluate(async()=>{
    const {createMirrorMotion,composeMirror}=await import('/src/mirror-motion.js')
    const {pressures}=await import('/src/mimic.js')
    const motion=createMirrorMotion(),camera=lab.controls.object
    const params=Object.fromEntries(['puff','gain','smoothing','sustain'].map(key=>{
      const value=document.querySelector('#mirror-'+key)?.valueAsNumber
      if(!Number.isFinite(value))throw Error('Commande manquante · '+key)
      return [key,value]
    }))
    const worker=new Worker('/src/mirror-worker.js')
    const detect=(message,transfer=[])=>new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.result)
      worker.onerror=e=>reject(Error(e.message))
      worker.postMessage(message,transfer)
    })
    const asset=name=>new URL('assets/vision/'+name,document.baseURI).href
    const frames=[],stepMs=40
    let time=0
    camera.position.set(0,0,750).add(lab.controls.target)
    camera.lookAt(lab.controls.target)
    // The projected Nova is the unflipped video source. Do not swap
    // either channel here. Only the expected side in the test is reversed.
    async function run(phase,n,[puffL,puffR,smile]){
      lab.refresh({mode:'skin',motion:false,puffL,puffR,smile,mouthOpen:0,jawOpen:0})
      for(let i=0;i<n;i++){
        const frame=await createImageBitmap(lab.canvas)
        const result=await detect({frame,time:time+=stepMs},[frame])
        const live=motion.sample(result,time,{...params,aspect:camera.aspect})
        if(phase==='calibration')continue
        if(!live.tracking||live.progress!==1)throw Error('Perte de suivi · '+phase+' · '+time+' ms')
        const {pose}=composeMirror(live,'face',params)
        const [left,right]=pressures(pose)
        if(![live.head.puffL,live.head.puffR,left,right].every(Number.isFinite))
          throw Error('Canaux latéraux absents ou non finis à '+time+' ms')
        frames.push([time,phase,puffL,puffR,smile,live.head.puffL,live.head.puffR,left,right])
      }
    }
    try{
      await detect({files:{bundle:asset('vision_bundle.js'),model:asset('face_landmarker.task'),
        loader:asset('wasm/vision_wasm_internal.js'),wasm:asset('wasm/vision_wasm_internal.wasm')}})
      let last=[0,0,0]
      await run('calibration',26,last)
      for(const [phase,...next] of [
        ['gauche',1,0,0],['deux',1,1,0],['droite',0,1,0],['repos',0,0,0],['sourire',0,0,1]
      ]){
        // Keep history continuous through the transfers, including releases.
        for(let i=1;i<=5;i++){
          const t=.5-.5*Math.cos(Math.PI*i/5)
          await run('transition '+phase,1,next.map((x,j)=>last[j]+t*(x-last[j])))
        }
        await run(phase,25,next)
        last=next
      }
    }finally{worker.terminate()}
    return {source:'Nova · peau · face · poses synthétiques, sans caméra',canvas:[lab.canvas.width,lab.canvas.height],
      params,stepMs,columns:['ms','phase','inputL','inputR','smile','measuredL','measuredR','rigL','rigR'],frames}
  })
  const {stepMs,frames}=report
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
  const round=x=>Number(x.toFixed(4))
  report.metric='Canaux du rig après gain. Entrée gauche à l’écran attendue à droite dans le miroir et inversement. Paliers de 1 s après 200 ms de transition. Mesures sur les 800 dernières ms, hors temps de calcul.'
  report.summary=['gauche','deux','droite','repos','sourire'].map(phase=>{
    const hold=frames.filter(f=>f[1]===phase)
    const settled=hold.slice(5)
    const L=settled.map(f=>f[7]),R=settled.map(f=>f[8])
    return {phase,ms:hold.length*stepMs,inputL:hold[0][2],inputR:hold[0][3],
      rigL:round(mean(L)),rigR:round(mean(R)),minL:round(Math.min(...L)),minR:round(Math.min(...R)),
      endL:round(L.at(-1)),endR:round(R.at(-1)),peak:round(Math.max(...L,...R))}
  })
  console.log(report.metric)
  console.table(report.summary)
  if(process.argv.includes('--save')){
    const dir=new URL('../dist/etude18/',import.meta.url)
    await mkdir(dir,{recursive:true})
    report.frames=frames.map(f=>f.map(x=>typeof x==='number'?round(x):x))
    await writeFile(new URL('puff-sides.json',dir),JSON.stringify(report)+'\n')
  }
  const [left,both,right,rest,smile]=report.summary
  assert.ok(left.rigR>left.rigL+.10&&left.minR>.10,'Gauche source → droite du miroir absente ou instable')
  assert.ok(both.minL>.10&&both.minR>.10,'Une des joues se dégonfle au maintien bilatéral')
  assert.ok(right.rigL>right.rigR+.10&&right.minL>.10,'Droite source → gauche du miroir absente ou instable')
  assert.ok(rest.rigL<.10&&rest.rigR<.10&&Math.max(rest.endL,rest.endR)<.10,'Pression résiduelle au repos')
  assert.ok(smile.peak<.15,'Faux gonflement au sourire')
}finally{await browser.close()}
