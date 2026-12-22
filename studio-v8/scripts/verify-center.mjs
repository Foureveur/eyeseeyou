// npm run build, then node scripts/verify-center.mjs http://127.0.0.1:5189/ [--save]
// Render Nova, run the real local detector, retarget and measure the rig again.
// No live camera, external requests or saved frames. Simulated timestamps.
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
  const report=await page.evaluate(async()=>{
    const {createMirrorMotion,composeMirror}=await import('/src/mirror-motion.js')
    const {lipIds}=await import('/src/lip-pose.js')
    const camera=lab.controls.object,stepMs=40,rad=Math.PI/180
    const motion=createMirrorMotion(),neutral=motion.sample(null,0)
    const options={aspect:camera.aspect}
    for(const input of document.querySelectorAll('#mirrorSliders input[type=range]')){
      options[input.id.slice('mirror-'.length)]=input.valueAsNumber
    }
    const worker=new Worker('/src/mirror-worker.js')
    const detect=(message,transfer=[])=>new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.result)
      worker.onerror=e=>reject(Error(e.message))
      worker.postMessage(message,transfer)
    })
    const asset=name=>new URL('assets/vision/'+name,document.baseURI).href
    await detect({files:{bundle:asset('vision_bundle.js'),model:asset('face_landmarker.task'),
      loader:asset('wasm/vision_wasm_internal.js'),wasm:asset('wasm/vision_wasm_internal.wasm')}})
    const probes=[
      ['Repos',{}],['Menton ↑',{chinLift:1}],['Menton ↓',{chinLift:-1}],
      ['Lèvre Z',{lipUpperZ:2,lipAdvance:3.5}],['Lèvre Y',{lipUpperY:3}],
      ['Mâchoire',{jawOpen:.65,mouthOpen:.45}],
      ['Bisou',{lipUpperZ:1,lipAdvance:4.5,lipFunnel:1,cornerLX:3,cornerRX:-3}],
      ['Neutre',{}],['Lacet +10°',{yaw:10}],['Lacet −10°',{yaw:-10}],
      ['Tangage +5°',{pitch:5}],['Tangage −5°',{pitch:-5}],['Retour',{}],
      ['Sourire',{smile:.5,smileTracks:{left:{smile:.5,cheek:0},right:{smile:.5,cheek:0}}}],
      ['Petit écart',{mouthOpen:.18}],['Lèvre basse',{lipLowerY:-2}],
      ['Menton +½',{chinLift:.5}],['Menton −½',{chinLift:-.5}],
      ['Menton ↑ 8°',{chinLift:1,yaw:8}],['Menton ↓ 8°',{chinLift:-1,yaw:8}],
      ['Lèvre Z 8°',{lipUpperZ:2,lipAdvance:3.5,yaw:8}],['Repos 8°',{yaw:8}],['Retour final',{}]
    ]
    lab.setInputSource('mirror')
    lab.mirror={iris:true,brows:true}
    function apply(drive){
      lab.mirror.drive=drive
      lab.refresh({mode:'skin',motion:false})
      return lab.face.geometry.attributes.position
    }
    const rest=composeMirror(neutral,'face',options)
    const base=apply(rest).clone()
    // Probe the same material point, away from the contact line.
    let chin=0,best=Infinity
    for(let i=0;i<base.count;i++){
      const d=Math.hypot(base.getX(i),base.getY(i)+80,base.getZ(i)-24)
      if(d<best){best=d;chin=i}
    }
    const lip=lipIds.lipUpper
    const delta=p=>({chinY:p.getY(chin)-base.getY(chin),lipY:p.getY(lip)-base.getY(lip),
      lipZ:p.getZ(lip)-base.getZ(lip),gap:Math.max(0,p.getY(520)-p.getY(523))})
    // Positive Y upwards, Z towards the camera, in units of eye span.
    function observe(result){
      const p=result.faceLandmarks[0],m=result.facialTransformationMatrixes[0].data
      const diff=(i,j)=>[p[i].x-p[j].x,(p[j].y-p[i].y)/camera.aspect,p[j].z-p[i].z]
      const span=Math.hypot(...diff(33,263))
      const coord=(axis,i,j)=>{
        const col=[m[axis],m[axis+1],m[axis+2]]
        return diff(i,j).reduce((s,x,k)=>s+x*col[k],0)/(span*Math.hypot(...col))
      }
      const score=k=>result.faceBlendshapes[0].categories.find(x=>x.categoryName===k)?.score??0
      return {chinY:coord(4,200,2),padY:coord(4,200,152),
        chinNose:.64*coord(4,200,2)+.36*coord(4,199,2),chinFold:.5*(coord(4,17,61)+coord(4,17,291)),
        lipY:coord(4,0,2),
        lipZ:coord(8,0,2),lipArch:coord(8,0,61)*.5+coord(8,0,291)*.5,
        seamY:coord(4,13,2),seamZ:coord(8,13,2),shrug:score('mouthShrugLower'),
        pucker:score('mouthPucker'),funnel:score('mouthFunnel'),jaw:score('jawOpen')}
    }
    const rows=[]
    let time=0,origin
    const mean=xs=>Object.fromEntries(Object.keys(xs[0]).map(k=>[k,xs.reduce((s,x)=>s+x[k],0)/xs.length]))
    for(const [name,{yaw=0,pitch=0,...action}] of probes){
      const input=delta(apply({...rest,pose:{...rest.pose,...action}}))
      const target=lab.controls.target
      camera.position.set(Math.sin(yaw*rad)*Math.cos(pitch*rad),-Math.sin(pitch*rad),Math.cos(yaw*rad)*Math.cos(pitch*rad))
        .multiplyScalar(750).add(target)
      camera.lookAt(target)
      lab.draw()
      const samples=[]
      for(let j=0;j<(rows.length?15:27);j++){
        const frame=await createImageBitmap(lab.canvas)
        const result=await detect({frame,time:time+=stepMs},[frame])
        const live=motion.sample(result,time,options)
        if(!live.tracking||live.progress<1)continue
        samples.push({raw:observe(result),drive:composeMirror(live,'face',options)})
      }
      if(samples.length<5)throw Error('Perte de suivi sur '+name)
      const hold=samples.slice(-5)
      const raw=mean(hold.map(x=>x.raw))
      origin??={...raw}
      for(const k in raw)raw[k]-=origin[k]
      const command=mean(hold.map(({drive:{pose:p}})=>({
        chin:p.chinLift??0,lipY:p.lipUpperY,lipZ:p.lipUpperZ,advance:p.lipAdvance,jaw:p.jawOpen
      })))
      const output=mean(hold.map(({drive})=>delta(apply(drive))))
      rows.push({name,action:{...action,yaw,pitch},input,raw,command,output})
    }
    worker.terminate()
    return {source:'Nova · peau · poses synthétiques, sans caméra',canvas:[lab.canvas.width,lab.canvas.height],
      options,stepMs,vertices:{lip,chin},metric:'Moyenne des cinq dernières mesures par pose. Entrée et sortie en mm dans le repère du maillage, écart au repos sauf ouverture absolue. Repères du détecteur en unités de distance intercanthale externe et scores, écarts au repos. Commandes du menton et de la mâchoire normalisées, lèvres en mm.',rows}
  })
  const rounded=JSON.parse(JSON.stringify(report,(_,v)=>typeof v==='number'?Number(v.toFixed(5)):v))
  const {rows}=rounded
  console.table(rows.map(({name,input:i,output:o,command:c})=>({name,chinIn:i.chinY,chinOut:o.chinY,chin:c.chin,
    lipY:i.lipY,outY:o.lipY,lipZ:i.lipZ,outZ:o.lipZ,gap:i.gap,outGap:o.gap})))
  if(process.argv.includes('--save')){
    const dir=new URL('../dist/etude13/',import.meta.url)
    await mkdir(dir,{recursive:true})
    await writeFile(new URL('center.json',dir),JSON.stringify(rounded,null,2)+'\n')
  }
  assert.ok(rows[1].input.chinY>1&&rows[2].input.chinY<-1,'Reconstruire le moteur avec le menton mobile')
  assert.ok(rows[3].input.lipZ>3&&rows[4].input.lipY>1,'Pose de lèvre absente du rendu source')
  assert.ok(rows.every(r=>Object.values(r.output).every(Number.isFinite)))
}finally{
  await browser.close()
}
