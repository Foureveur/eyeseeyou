// After npm run build and npm start:
// node scripts/verify-puff.mjs http://127.0.0.1:5186/ [--save]
// Synthetic round trip, not a human benchmark. No camera, no saved frames.
import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||'http://127.0.0.1:5186/')
assert.ok(['http:','https:'].includes(url.protocol)&&['127.0.0.1','localhost','[::1]'].includes(url.hostname))
url.search='?profile=Nova'
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream']})
try{
  const page=await browser.newPage({permissions:[],viewport:{width:1180,height:840}})
  await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.lab)
  const report=await page.evaluate(async()=>{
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
    const poses=[
      ['repos'],['quart',{puff:.25}],['demi',{puff:.5}],['trois quarts',{puff:.75}],['plein',{puff:1}],
      ['relâchement'],['sourire discret',{smile:.3}],['sourire',{smile:1}],
      ['ouverture',{jawOpen:.55,mouthOpen:.65}],['lèvres rentrées',{rollUpper:.65,rollLower:.65}],
      ['lacet +20°',{yaw:20}],['lacet −20°',{yaw:-20}],
      ['tangage +17°',{pitch:17}],['tangage −17°',{pitch:-17}],['roulis +15°',{roll:15}],
      ['lacet 7°',{yaw:7}],['lacet 12°',{yaw:12}],['lacet −12°',{yaw:-12}],
      ['tangage 5°',{pitch:5}],['tangage 10°',{pitch:10}],['tangage 15°',{pitch:15}],
      ['plein à 10°',{puff:1,yaw:10}],['plein à 20°',{puff:1,yaw:20}],['neutre'],
      ['froncement 25 %',{brow:.25}],['froncement 50 %',{brow:.5}],['froncement 75 %',{brow:.75}],
      ['froncement 100 %',{brow:1}],['clignement',{blink:1}],['regard bas',{down:-.7}],['retour au repos']
    ]
    const stepMs=40,rows=[],r=Math.PI/180
    let time=0,neutral
    for(const [name,{puff=0,brow=0,blink=0,down=0,smile=0,jawOpen=0,mouthOpen=0,rollUpper=0,rollLower=0,yaw=0,pitch=0,roll=0}={}] of poses){
      lab.refresh({mode:'skin',motion:false,smile,jawOpen,mouthOpen,rollUpper,rollLower,blink,y:down,mimic:{...rest,puff,browDownL:brow,browDownR:brow}})
      const target=lab.controls.target
      camera.position.set(Math.sin(yaw*r)*Math.cos(pitch*r),-Math.sin(pitch*r),Math.cos(yaw*r)*Math.cos(pitch*r))
        .multiplyScalar(750).add(target)
      camera.lookAt(target)
      camera.rotateZ(roll*r)
      lab.draw()
      const points=lab.face.geometry.attributes.position.array
      neutral??=points.slice()
      let peak=0
      for(let i=0;i<points.length;i+=3){
        peak=Math.max(peak,Math.hypot(points[i]-neutral[i],points[i+1]-neutral[i+1],points[i+2]-neutral[i+2]))
      }
      if((puff||smile||jawOpen||rollUpper)&&peak<.01)throw Error('Pose absente du maillage pour '+name)
      const samples=[]
      for(let j=0;j<(rows.length?15:25);j++){
        const frame=await createImageBitmap(lab.canvas)
        const result=await detect({frame,time:time+=stepMs},[frame])
        const live=motion.sample(result,time,{aspect:camera.aspect,smoothing:document.querySelector('#mirror-smoothing').valueAsNumber})
        if(!live.tracking||live.progress<1)continue
        const raw=result.faceBlendshapes[0].categories.find(x=>x.categoryName==='cheekPuff').score
        const mapped=composeMirror(live,'face',{puff:gain,frown:document.querySelector('#mirror-frown').valueAsNumber}).pose.mimic
        samples.push({raw,measured:live.head.puff,output:mapped.puff,
          frown:.5*(live.head.browDownL+live.head.browDownR),driven:.5*(mapped.browDownL+mapped.browDownR)})
      }
      if(samples.length<5)throw Error('Suivi perdu sur '+name)
      const settled=samples.slice(-5)
      const mean=(key,n=3)=>Number((settled.reduce((s,x)=>s+x[key],0)/settled.length).toFixed(n))
      rows.push({name,input:puff,peakMm:Number(peak.toFixed(2)),
        cheekPuff:mean('raw',6),measured:mean('measured'),output:mean('output'),brow,frown:mean('frown'),driven:mean('driven')})
    }
    worker.terminate()
    return {source:'Nova · peau · poses synthétiques, sans caméra',canvas:[lab.canvas.width,lab.canvas.height],
      gain,stepMs,metric:'Moyenne des cinq dernières mesures par pose après étalonnage au repos. peakMm = déplacement 3D maximal du maillage par rapport au repos, hors rotation.',rows}
  })
  console.table(report.rows)
  if(process.argv.includes('--save'))await writeFile(new URL('../docs/Gonflement-13.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
  const full=report.rows.find(row=>row.name==='plein')
  assert.ok(report.rows.find(r=>r.brow===1).driven>.55)
  assert.ok(full.measured>.18,'Le gonflement frontal est presque invisible au suivi')
  const worst=report.rows.filter(row=>!row.input).sort((a,b)=>b.output-a.output)[0]
  assert.ok(worst.output<.15,'Faux positif à examiner sur '+worst.name)
}finally{
  await browser.close()
}
