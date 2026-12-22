// Sample the same time steps at 60 Hz. Measure browser cadence separately
// from the cost of updating the pose and submitting the WebGL commands.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {broadSmile,frankSmile,smileSpan} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
const crooked=process.argv.includes('--crooked')
const pose=crooked?{...frankSmile,...muscleLooks.crooked}:{...broadSmile,jawOpen:.32}
const builds=process.env.BASELINE?[['référence',process.env.BASELINE],['09','EyeSeeYou.html']]:[['09','EyeSeeYou.html']]
try{
  for(const [name,file] of builds){
    const page=await browser.newPage({viewport:{width:1250,height:910},offline:true,permissions:[]})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(pathToFileURL(resolve(file)).href+'?profile=Eliott&lab=smile')
    await page.waitForFunction(()=>window.lab)
    const result=await page.evaluate(async ({pose,period})=>{
      lab.refresh(pose)
      const tick=()=>new Promise(r=>requestAnimationFrame(r))
      for(let i=0;i<30;i++){await tick();lab.previewSmile(i/30)}
      const frame=[],submit=[]
      let t=await tick()
      for(let i=0;i<2*period;i++){
        const start=performance.now()
        lab.previewSmile((i%period)/period)
        submit.push(performance.now()-start)
        const now=await tick()
        frame.push(now-t)
        t=now
      }
      const q=(a,p)=>+a.sort((x,y)=>x-y)[Math.floor(p*a.length)].toFixed(2)
      const {calls,triangles}=lab.renderer.info.render
      return {viewport:[lab.canvas.width,lab.canvas.height],frames:frame.length,
        fps:+(1000*frame.length/frame.reduce((a,b)=>a+b)).toFixed(1),frameMs:[q(frame,.5),q(frame,.95)],
        submitMs:[q(submit,.5),q(submit,.95)],calls,triangles,gl:lab.renderer.getContext().getError()}
    },{pose,period:Math.round(smileSpan(pose)*.06)})
    assert.deepEqual(errors,[])
    assert.equal(result.gl,0)
    console.log(name,JSON.stringify(result))
    await page.close()
  }
}finally{await browser.close()}
