import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const site=process.argv[2]||'http://127.0.0.1:5197/'
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
await mkdir('dist/start',{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1180,height:740}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.setDefaultTimeout(15000)
  await page.addInitScript(()=>{
    const decode=HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode=async function(){
      const p=decode.call(this)
      await new Promise(resolve=>setTimeout(resolve,1300))
      return p
    }
    const f=window.framesSeen={waiting:0,wrong:0,earlyDraws:0,first:null}
    function sample(){
      const c=document.querySelector('#scene')
      const a=window.lab?.closeup
      if(a?.pending){
        f.waiting++
        if(lab.count>0)f.earlyDraws++
      }
      if(c&&getComputedStyle(c).visibility==='visible'){
        f.first??=a?.active?'reference':'other'
        if(!a?.active)f.wrong++
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.goto(site)
  await page.waitForFunction(()=>window.lab?.closeup?.pending)
  await page.screenshot({path:'dist/start/attente.jpg'})
  await page.waitForFunction(()=>window.lab?.closeup?.active)
  await page.waitForTimeout(200)
  await page.screenshot({path:'dist/start/premiere.jpg'})
  const result=await page.evaluate(()=>window.framesSeen)
  console.log(result,errors)
  assert.deepEqual(errors,[])
  assert.ok(result.waiting>=1)
  assert.equal(result.first,'reference')
  assert.equal(result.wrong,0)
  assert.equal(result.earlyDraws,0)
}finally{await browser.close()}
