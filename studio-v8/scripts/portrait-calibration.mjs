// Sample the image-space response of the rig on synthetic images only.
// Run against the local server with the current build.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {profiles} from '../src/panel.js'
const knobs={spacing:5,size:.52,opening:.55,eyeTiltL:9,temple:.76,jaw:.7,chin:.6,ala:.7,
  noseLength:.68,mouthWidth:.75,mouthY:4,upperLip:.7,lowerLip:.7,browHeight:4,browArc:3.5,browTiltL:9}
const origins=[{...profiles.Nova,size:.6,opening:.62},{...profiles.Eliott,size:.34,opening:.37}]
const url=new URL(process.argv[2]||'http://127.0.0.1:5189/')
if(!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Serveur local requis')
const dir='dist/etude18'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1180,height:840},permissions:[]})
  await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort())
  await page.goto(url.href+'?profile=Nova')
  await page.waitForFunction(()=>window.lab)
  const data=await page.evaluate(async({knobs,origins,profiles})=>{
    const {paths}=await import('/src/mirror.js')
    const {worker:src,...files}=paths([])
    const {canvas,controls}=lab
    async function detect(patch){
      lab.refresh({mode:'skin',motion:false,...patch})
      controls.object.position.set(0,0,750).add(controls.target)
      controls.update()
      lab.draw()
      const worker=new Worker(src)
      const ask=(message,transfer=[])=>new Promise((resolve,reject)=>{
        worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.result)
        worker.onerror=e=>reject(Error(e.message))
        worker.postMessage(message,transfer)
      })
      try{
        await ask({files})
        const frame=await createImageBitmap(canvas)
        const result=await ask({frame,time:1000},[frame])
        const p=result.faceLandmarks[0]
        if(!p)throw Error('Visage de synthèse hors cadre')
        return {width:canvas.width,height:canvas.height,points:p}
      }finally{worker.terminate()}
    }
    const bases=[],examples={}
    const patch=(base,changes={})=>({...base,browHeight:0,browArc:0,...changes,
      eyeTiltR:changes.eyeTiltL??0,browTiltR:changes.browTiltL??0})
    for(const origin of origins){
      const base=patch(origin),neutral=await detect(base),samples={}
      for(const [key,step] of Object.entries(knobs)){
        samples[key]=[]
        for(const sign of [-1,1]){
          const value=Math.max(key==='size'||key==='opening'?0:-Infinity,base[key]+step*sign)
          samples[key].push({value,...await detect(patch(origin,{[key]:value}))})
        }
      }
      bases.push({origin:base,neutral,samples})
    }
    for(const [name,base] of Object.entries(profiles))examples[name]=await detect(patch(base))
    return {knobs,bases,examples}
  },{knobs,origins,profiles})
  await writeFile(dir+'/calibration.json',JSON.stringify(data))
  console.log(data.bases.length,Object.keys(data.knobs).length)
}finally{await browser.close()}
