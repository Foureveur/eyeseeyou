// After npm run build and npm start:
// node scripts/verify-hold.mjs http://127.0.0.1:5189/ [--save|--baseline]
// Synthetic round trip, not a human benchmark. No camera, no saved frames.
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
  await page.waitForFunction(()=>window.lab)
  const baseline=process.argv.includes('--baseline')
  const report=await page.evaluate(async baseline=>{
    const {createMirrorMotion,composeMirror}=await import('/src/mirror-motion.js')
    const motion=createMirrorMotion(),camera=lab.controls.object
    const rest=motion.sample(null,0).head
    const gain=document.querySelector('#mirror-puff')?.valueAsNumber
    if(!Number.isFinite(gain))throw Error('Reconstruire dist/app.js avec le miroir complet')
    const worker=new Worker('/src/mirror-worker.js')
    const detect=(message,transfer=[])=>new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.result)
      worker.onerror=e=>reject(Error(e.message))
      worker.postMessage(message,transfer)
    })
    const asset=name=>new URL('assets/vision/'+name,document.baseURI).href
    await detect({files:{bundle:asset('vision_bundle.js'),model:asset('face_landmarker.task'),
      loader:asset('wasm/vision_wasm_internal.js'),wasm:asset('wasm/vision_wasm_internal.wasm')}})

    const smoothing=document.querySelector('#mirror-smoothing').valueAsNumber
    const frames=[],stepMs=40,rad=Math.PI/180
    let time=0,last=''
    // Synthetic camera timestamps advance by 40 ms regardless of render speed.
    // The tracker sees all frames, including rest, ramps and releases, in order.
    async function run(phase,n,pose=()=>({})){
      for(let i=0;i<n;i++){
        const {puff=0,smile=0,open=0,yaw=0,pitch=0}=pose(i)
        const key=[puff,smile,open].join()
        if(key!==last){
          lab.refresh({mode:'skin',motion:false,smile,mouthOpen:.65*open,jawOpen:.55*open,mimic:{...rest,puff}})
          last=key
        }
        const target=lab.controls.target
        camera.position.set(Math.sin(yaw*rad)*Math.cos(pitch*rad),-Math.sin(pitch*rad),Math.cos(yaw*rad)*Math.cos(pitch*rad))
          .multiplyScalar(750).add(target)
        camera.lookAt(target)
        lab.draw()
        const frame=await createImageBitmap(lab.canvas)
        time+=stepMs
        const result=await detect({frame,time},[frame])
        const live=motion.sample(result,time,{aspect:camera.aspect,smoothing,sustain:baseline?0:1})
        if(phase==='calibration')continue
        if(!live.tracking||live.progress!==1)throw Error('Perte de suivi à '+time+' ms')
        const {puff:out}=composeMirror(live,'face',{puff:gain}).pose.mimic
        frames.push([time,phase,puff,yaw,pitch,smile,open,live.head.puff,out])
      }
    }
    const ramp=t=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,t)))
    // Hold each excursion for 320 ms to expose collapse under sustained tilt.
    const move=i=>({yaw:10*(ramp((i-10)/8)-ramp((i-26)/8)),
      pitch:5*(ramp((i-30)/8)-ramp((i-46)/8))})
    await run('calibration',26)
    await run('tête seule',60,move)
    await run('parole',32,i=>({open:Math.sin(Math.PI*i/8)**2,yaw:6*Math.sin(Math.PI*i/16)}))
    await run('sourire',32,i=>({smile:ramp(i/10)-ramp((i-20)/10)}))
    await run('repos',10)
    for(const [suffix,amplitude,release] of [['A',1,0],['B',.75,1]]){
      await run('montée '+suffix,5,i=>({puff:amplitude*ramp((i+1)/5)}))
      await run('maintien '+suffix,60,i=>({...move(i),puff:amplitude}))
      await run('relâchement '+suffix,20,i=>({open:release*(1-ramp((i-10)/6))}))
    }
    worker.terminate()
    return {source:'Nova · peau · poses synthétiques, sans caméra',canvas:[lab.canvas.width,lab.canvas.height],
      gain,smoothing,stepMs,columns:['ms','phase','input','yawDeg','pitchDeg','smile','open','measured','output'],frames}
  },baseline)
  const {stepMs,frames}=report
  const series=phase=>frames.filter(f=>f[1]===phase).map(f=>f.at(-1))
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
  const round=x=>Number(x.toFixed(4))
  const delay=(xs,predicate)=>{
    const i=xs.findIndex((x,i)=>predicate(x)&&predicate(xs[i+1])&&predicate(xs[i+2]))
    return i<0?null:i*stepMs
  }
  report.metric='Mesures sur la sortie après gain. Délai dès la première image de la consigne, seuil franchi sur trois images consécutives. Temps simulé, hors durée de calcul.'
  report.summary=['A','B'].map(suffix=>{
    const hold=series('maintien '+suffix),release=series('relâchement '+suffix)
    const front=mean(hold.slice(5,10)),avg=mean(hold)
    return {hold:suffix,release:suffix==='A'?'fermée':'ouverte',durationMs:hold.length*stepMs,
      front:round(front),yaw10:round(mean(hold.slice(18,26))),pitch5:round(mean(hold.slice(38,46))),
      min:round(Math.min(...hold)),avg:round(avg),max:round(Math.max(...hold)),sd:round(Math.sqrt(mean(hold.map(x=>(x-avg)**2)))),
      belowHalfFrontMs:stepMs*hold.filter(x=>x<front/2).length,
      riseAbove30Ms:delay([...series('montée '+suffix),...hold],x=>x>.3),
      fallBelow10Ms:delay(release,x=>x<.1),end:round(release.at(-1))}
  })
  report.controls=['tête seule','parole','sourire','repos'].map(phase=>{
    const xs=series(phase)
    return {phase,max:round(Math.max(...xs)),avg:round(mean(xs)),above10Ms:stepMs*xs.filter(x=>x>.1).length}
  })
  console.table(report.summary)
  console.table(report.controls)
  if(baseline||process.argv.includes('--save')){
    const dir=new URL('../dist/etude13/',import.meta.url)
    await mkdir(dir,{recursive:true})
    report.frames=frames.map(f=>f.map(x=>typeof x==='number'?round(x):x))
    await writeFile(new URL(baseline?'raw-hold.json':'hold1.json',dir),JSON.stringify(report)+'\n')
  }
  assert.ok(report.summary.every(row=>row.front>.1),'Pas de gonflement frontal mesurable')
  if(!baseline){
    assert.ok(report.summary.every(row=>row.belowHalfFrontMs===0&&row.end<.1),'Maintien ou relâchement à revoir')
    assert.ok(report.controls.every(row=>row.avg<.10),'Pression parasite au repos ou pendant un autre geste')
  }
}finally{
  await browser.close()
}
