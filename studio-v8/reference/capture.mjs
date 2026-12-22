import { chromium } from 'playwright'
import { readFile,writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { input,output,hash,checkFiles } from './files.mjs'
import { strict as assert } from 'node:assert'

const verify=process.argv.includes('--verify')
// The diagnostic variant is derived in memory. It never writes to reference/.
const noFade=process.argv.includes('--sans-fondu')
assert.ok(process.argv.slice(2).every(arg=>arg==='--verify'||arg==='--sans-fondu')&&!(noFade&&verify),'node reference/capture.mjs [--verify | --sans-fondu]')
if(noFade)await checkFiles()
const baseline=verify?await checkFiles():null
const version='naturel-515'
const host='http://127.0.0.1:5216'
const viewport={width:1152,height:720}
const poses={open:{},pair:{pair:true},half:{blink:.5},closed:{blink:1}}
const errors=[]
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const archives={eye:'7c4f4f9ddba5bb4a024c957376ab985bf341a154188762ba5856bef7c8e3398b',pair:'224a4deb0cda92168b761912dd53eafb72efcfcba887bb275f8515cd1ac84f71'}
const manifest={browser:browser.version(),viewport,inputs:{},poses:{}}
try{
  const page=await browser.newPage({viewport,deviceScaleFactor:1,serviceWorkers:'block'})
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
  page.on('pageerror',e=>errors.push(String(e)))
  // Serve static dependencies in-process. No network request or server.
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()),p=url.pathname.slice(1)
    if(url.origin===host&&!p)return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>'})
    const type={'.js':'text/javascript','.glsl':'text/plain','.webp':'image/webp'}[extname(p)]
    if(url.origin!==host||!type||!/^((src|assets\/skull)\/[\w/-]+(\.[\w-]+)*\.(js|glsl)|assets\/(skin|iris)\.webp)$/.test(p)){
      errors.push('Blocked '+url);return r.abort()
    }
    const filename=input(p)
    try{
      const data=await readFile(filename)
      manifest.inputs[p]=hash(data)
      if(noFade&&p==='src/render/skin.glsl'){
        const src=data.toString(),line='float fade=socket(p,t,s);'
        assert.equal(src.split(line).length,2)
        return r.fulfill({body:src.replace(line,'float fade=1.;'),contentType:type})
      }
      return r.fulfill({body:data,contentType:type})
    }catch(error){errors.push(String(error));return r.abort()}
  })
  const run=verify?{...poses,eye1440:{archive:'eye'},pair1440:{pair:true,archive:'pair'}}:poses
  for(const [name,pose] of Object.entries(run)){
    const area=pose.archive?{width:1440,height:900}:viewport
    await page.setViewportSize(area)
    await page.goto(host)
    const result=await page.evaluate(async({pair=false,blink=0})=>{
      const [{defaults},{Presence},{frown},{deformBrow},{makeRenderer,viewport}]=await Promise.all([
        import('./src/config.js'),import('./src/presence/index.js'),import('./src/presence/mimic.js'),
        import('./src/render/brow-motion.js'),import('./src/render/renderer.js')
      ])
      const canvas=document.querySelector('canvas')
      const c={...defaults,...(pair?{focus:0,zoom:1,panX:0,panY:0}:{focus:1,zoom:109/39.5,panX:.7,panY:1.75})}
      const engine=new Presence({seed:431})
      const pose={x:0,y:0,near:0,blink,pupil:.385}
      const frame=frown(engine.snapshot(pose,c),c)
      const renderer=await makeRenderer(canvas,deformBrow)
      const stats=renderer.render(frame,c,1,null)
      const gl=canvas.getContext('webgl2')
      if(gl.getError()!==gl.NO_ERROR)throw new Error('WebGL error')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'Unknown'
      return {pose,frame,stats,gpu,viewport:viewport(canvas.width,canvas.height,c),
        camera:{focus:c.focus,zoom:c.zoom,panX:c.panX,panY:c.panY},
        png:canvas.toDataURL('image/png').split(',')[1]}
    },pose)
    assert.equal(result.stats.width,area.width)
    assert.equal(result.stats.height,area.height)
    assert.deepEqual(errors,[])
    const {png,...info}=result
    const data=Buffer.from(png,'base64')
    const file=version+'-'+name+'.png'
    if(pose.archive){
      const jpeg=await page.screenshot({type:'jpeg',quality:94})
      const match=hash(jpeg)===archives[pose.archive]
      console.log(pose.archive,'1440x900',hash(jpeg),match?'matches 5.15 archive':'differs from 5.15 archive')
      if(!match)process.exitCode=1
      continue
    }
    if(noFade){
      if(name!=='pair')await writeFile(output('../comparaison/sans-fondu-'+name+'.png'),data)
      continue
    }
    if(verify)assert.equal(hash(data),baseline.poses[name].sha256,file)
    else await writeFile(output(file),data)
    manifest.poses[name]={file,sha256:hash(data),...info}
    console.log(file,info.viewport,info.frame.right,info.gpu)
  }
  manifest.inputs=Object.fromEntries(Object.entries(manifest.inputs).sort())
  const target=output(version+'.json')
  if(verify)assert.deepEqual(manifest,baseline)
  else if(!noFade)await writeFile(target,JSON.stringify(manifest,null,2)+'\n')
}finally{
  await browser.close()
  if(errors.length)console.error(errors)
}
