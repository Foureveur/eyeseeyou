// node scripts/mesure-miroir.mjs [dist/etude13/akiyo.y4m] [http://127.0.0.1:5189/]
// Local, sequential replay. No camera, screenshots, traces, landmark or pose export.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const file=resolve(process.argv[2]||'dist/etude13/akiyo.y4m')
const url=new URL(process.argv[3]||'http://127.0.0.1:5189/')
assert.ok(['http:','https:'].includes(url.protocol)&&['127.0.0.1','localhost','[::1]'].includes(url.hostname))
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({permissions:[],serviceWorkers:'block'})
  // Fulfil in memory instead of copying a clip into the web root.
  const source=new URL('./__replay__.y4m',url).href
  await page.route('**/*',route=>{
    const path=route.request().url()
    if(new URL(path).origin!==url.origin)return route.abort()
    if(path===source)return route.fulfill({path:file,contentType:'application/octet-stream',headers:{'cache-control':'no-store'}})
    return route.continue()
  })
  await page.goto(new URL('?lab=rig&view=lips',url).href)
  await page.waitForFunction(()=>window.lab?.face.visible)
  const report=await page.evaluate(async source=>{
    const {createMirrorMotion,composeMirror,driveEyes}=await import('./src/mirror-motion.js')
    const {upperEdge,lowerEdge}=await import('./src/mouth.js')
    const bytes=new Uint8Array(await (await fetch(source)).arrayBuffer())
    let cursor=0
    const line=()=>{
      const end=bytes.indexOf(10,cursor)
      if(end<0||end-cursor>4096)throw Error('En-tête Y4M invalide')
      const s=new TextDecoder().decode(bytes.subarray(cursor,end)).trim()
      cursor=end+1
      return s
    }
    const header=line().split(/ +/)
    const field=key=>header.find(t=>t.startsWith(key))?.slice(1)
    const w=Number(field('W')),h=Number(field('H'))
    const [num,den]=(field('F')||'').split(':').map(Number)
    const fps=num/den,step=1000/fps,size=w*h
    if(header[0]!=='YUV4MPEG2'||!Number.isInteger(size)||w<=0||h<=0||w%2||h%2||
      !Number.isFinite(fps)||fps<=0||!/^420(jpeg|mpeg2|paldv)?$/.test(field('C')||'420'))
      throw Error('Séquence Y4M 4:2:0 8 bits avec cadence requise')
    const image=new ImageData(w,h)
    // BT.601 limited range, unscaled raster. No chroma interpolation.
    function readFrame(){
      if(!/^FRAME( |$)/.test(line())||cursor+size*1.5>bytes.length)throw Error('Trame Y4M tronquée')
      for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
        const c=cursor+size+(y>>1)*(w/2)+(x>>1)
        const Y=1.16438*(bytes[cursor+i]-16),U=bytes[c]-128,V=bytes[c+size/4]-128
        image.data[4*i]=Y+1.59603*V
        image.data[4*i+1]=Y-.39176*U-.81297*V
        image.data[4*i+2]=Y+2.01723*U
        image.data[4*i+3]=255
      }
      cursor+=size*1.5
    }
    const now=()=>performance.now()
    const worker=new Worker('./src/mirror-worker.js')
    const send=(data,transfer=[])=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Délai du worker dépassé')),30000)
      worker.onmessage=({data})=>{
        clearTimeout(timer)
        if(data.error)reject(Error(data.error))
        else resolve(data)
      }
      worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))}
      worker.postMessage(data,transfer)
    })
    const asset=path=>new URL('assets/vision/'+path,location.href).href
    const start=now()
    const {ready}=await send({files:{bundle:asset('vision_bundle.js'),loader:asset('wasm/vision_wasm_internal.js'),
      wasm:asset('wasm/vision_wasm_internal.wasm'),model:asset('face_landmarker.task')}})
    if(!ready)throw Error('Initialisation du worker impossible')
    const init=now()-start
    const retarget=createMirrorMotion()
    const {rig,c,engine}=lab
    const frame=engine.snapshot(c)
    const [left,right]=rig.cornerIds
    // Same solver and indexed face as the preview. Exclude UI, draw and GPU submission.
    function measure({pose,eyes}){
      const p=rig.pose({...c,...pose},driveEyes(frame,eyes)).positions
      const gap=p[3*upperEdge+1]-p[3*lowerEdge+1]
      const width=p[3*right]-p[3*left]
      if(!Number.isFinite(gap+width))throw Error('Maillage non fini')
      return {gap,width}
    }
    const neutral=measure({})
    const opts={aspect:w/h,smoothing:20,finesse:1,gain:1,puff:1.55,sustain:1,shift:.7,opening:1.1,frown:1.45,center:1.1,chin:1.15,nose:1.25,sad:1.2,emotion:1}
    const hold=Math.ceil(2*fps)
    const frozen=[],replay=[],calibration=[]
    let calibrated=0,miss=0,maxMiss=0,k=0
    const first=cursor
    readFrame()
    // Rewind the in-memory stream once after a two-second static hold.
    do{
      const moving=k>=hold
      const t0=now()
      if(k===hold)cursor=first
      if(moving)readFrame()
      const bitmap=await createImageBitmap(image)
      const t1=now(),time=1+k*step
      const {result,time:echo}=await send({frame:bitmap,time},[bitmap])
      const t2=now()
      if(echo!==time)throw Error('Horodatage perdu')
      const sample=retarget.sample(result,time,opts)
      const {progress,tracking}=sample
      const drive=composeMirror(sample,'face',opts),m=drive.pose.mimic,eye=drive.eyes
      const t3=now()
      const mesh=measure(drive)
      const t4=now()
      if(!calibrated&&progress===1)calibrated=k+1
      if(moving){miss=tracking?0:miss+1;maxMiss=Math.max(maxMiss,miss)}
      // Input aperture along the normal to the eye line. A model estimate,
      // not ground truth or proof of subpixel accuracy.
      let input=null
      if(tracking){
        const m=result.faceLandmarks[0]
        const dx=(m[263].x-m[33].x)*w,dy=(m[263].y-m[33].y)*h
        const norm=Math.hypot(dx,dy)
        input=((m[14].y-m[13].y)*h*dx-(m[14].x-m[13].x)*w*dy)/norm
        if(!Number.isFinite(input))throw Error('Ouverture non finie')
      }
      const bucket=moving?replay:calibrated&&k+1>calibrated?frozen:calibration
      const deg=180/Math.PI
      bucket.push({frown:.5*(m.browDownL+m.browDownR),yaw:m.yaw*deg,pitch:m.pitch*deg,roll:m.roll*deg,puff:m.puff,
        blinkL:eye.left.blink,blinkR:eye.right.blink,lookX:14*(eye.left.x+eye.right.x),lookY:10*(eye.left.y+eye.right.y),
        input,dy:mesh.gap-neutral.gap,dx:mesh.width-neutral.width,
        decode:t1-t0,worker:t2-t1,solve:t3-t2,mesh:t4-t3,total:t4-t0})
      k++
    }while(k<=hold||cursor<bytes.length)
    worker.terminate()
    if(!calibrated||calibrated>=hold)throw Error('Calibration absente sur la première image')
    const avg=a=>a.reduce((x,y)=>x+y,0)/a.length
    const stats=a=>{
      if(!a.length)return null
      a.sort((x,y)=>x-y)
      const mean=avg(a),q=p=>a[Math.round((a.length-1)*p)]
      return {min:a[0],mean,sd:Math.sqrt(avg(a.map(x=>(x-mean)**2))),p50:q(.5),p95:q(.95),max:q(1)}
    }
    const found=a=>a.filter(f=>f.input!==null)
    const ref=avg(found(calibration).map(f=>f.input))
    const summary=a=>({frames:a.length,detected:found(a).length,
      channels:Object.fromEntries(['yaw','pitch','roll','frown','puff','blinkL','blinkR','lookX','lookY'].map(k=>[k,stats(a.map(f=>f[k]))])),
      inputDeltaPx:stats(found(a).map(f=>f.input-ref)),
      meshDeltaGapMm:stats(a.map(f=>f.dy)),meshDeltaWidthMm:stats(a.map(f=>f.dx))})
    // Input vs central mesh displacement, considering only consecutive detections.
    const correlations=[]
    for(let lag=0;lag<=6;lag++){
      const pairs=replay.slice(lag).map((b,i)=>[replay[i].input,b.dy])
        .filter(([x],i)=>x!==null&&found(replay.slice(i,i+lag+1)).length===lag+1)
      const x=avg(pairs.map(p=>p[0])),y=avg(pairs.map(p=>p[1]))
      let xx=0,xy=0,yy=0
      for(const [a,b] of pairs){xx+=(a-x)**2;yy+=(b-y)**2;xy+=(a-x)*(b-y)}
      correlations.push(xx*yy?xy/Math.sqrt(xx*yy):null)
    }
    const bins=[[-Infinity,0],[0,.25],[.25,.5],[.5,1],[1,2],[2,4],[4,Infinity]].map(([lo,hi])=>{
      const a=found(replay).filter(f=>f.input-ref>=lo&&f.input-ref<hi)
      return {rangeDeltaPx:[Number.isFinite(lo)?lo:null,Number.isFinite(hi)?hi:null],frames:a.length,meshDeltaGapMm:stats(a.map(f=>f.dy))}
    })
    // Adjacent small changes can have a different sign after temporal smoothing.
    // These are estimates of agreement with MediaPipe, not with a human annotator.
    const steps=[]
    for(let i=1;i<replay.length;i++){
      const a=replay[i-1],b=replay[i]
      if(a.input!==null&&b.input!==null)steps.push({px:b.input-a.input,mm:b.dy-a.dy})
    }
    const changes=[[0,.1],[.1,.5],[.5,1],[1,Infinity]].map(([lo,hi])=>{
      const a=steps.filter(s=>Math.abs(s.px)>=lo&&Math.abs(s.px)<hi)
      return {absStepPx:[lo,Number.isFinite(hi)?hi:null],pairs:a.length,
        sameDirection:a.filter(s=>s.px*s.mm>0).length,absStepMm:stats(a.map(s=>Math.abs(s.mm)))}
    })
    const timing=Object.fromEntries(['decode','worker','solve','mesh','total'].map(key=>[key,stats(replay.map(f=>f[key]))]))
    const drop=composeMirror(retarget.sample(null,k*step+700,opts),'face',opts),released=measure(drop)
    assertRelease(drop)
    function assertRelease({pose,eyes}){
      if([...Object.values(pose.mimic),...Object.values(eyes.left),...Object.values(eyes.right)].some(v=>v!==0))throw Error('Canal resté actif')
    }
    return {raster:[w,h],fps,parameters:opts,initMs:init,calibrationFrames:calibrated,
      frozen:summary(frozen),replay:summary(replay),maxConsecutiveMisses:maxMiss,
      bins,changes,correlationsByLagFrames:correlations,timingMs:timing,
      residualAfter700Ms:Math.max(Math.abs(released.gap-neutral.gap),Math.abs(released.width-neutral.width))}
  },source)
  console.log(JSON.stringify(report,(_,x)=>typeof x==='number'?Number(x.toFixed(5)):x,2))
  assert.ok(report.replay.detected>0,'Aucune détection')
  assert.ok(report.residualAfter700Ms<.001,'Retour au repos incomplet')
}finally{await browser.close()}
