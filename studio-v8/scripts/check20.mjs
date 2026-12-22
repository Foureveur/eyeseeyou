import {chromium} from 'playwright'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const [dir]=process.argv.slice(2)
assert.ok(dir==='--live'||/^dist\/site-[a-zA-Z0-9]+$/.test(dir),'Préciser le dossier produit par public.mjs ou --live')
const root=dir==='--live'?null:dir,slug=root?'test':'live'
const url=root?'https://localhost/v6/':'https://eyes.partiqle.studio/v6/'
const chrome=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const issues=[],unexpected=[]
try{
for(const [width,height,query] of [[1320,800,'?lab=smile&pose=large&view=mouth'],[390,844,'?lab=smile&pose=eclat&view=mouth'],[1200,820,'']]){
 const p=await chrome.newPage({viewport:{width,height},isMobile:width===390,hasTouch:width===390})
 const seen=[]
 await p.context().route('**/*',r=>{
   const href=r.request().url()
   if(!href.startsWith(url)){unexpected.push(href.slice(0,100));return r.abort()}
   const name=href.slice(url.length).split('?')[0]||'index.html'
   seen.push(name)
   if(!root)return r.continue()
   assert.ok(!name.includes('..')&&!name.startsWith('/'))
   return r.fulfill({path:resolve(root,name)})
 })
 p.on('pageerror',e=>issues.push(e.message))
 p.on('console',e=>{if(e.type()==='error'||e.text().includes('Analyse locale'))console.log(e.text().slice(-300))})
 p.on('response',r=>{if(r.status()>=400)issues.push([r.status(),r.url()])})
 p.setDefaultTimeout(25000)
 await p.goto(url+query)
 await p.waitForFunction(()=>window.lab&&lab.renderer.info.render.calls>0)
 await p.waitForTimeout(300)
 await p.screenshot({path:'dist/'+slug+width+'.png'})
 const state=await p.evaluate(()=>[document.title,lab.c.smile,lab.c.smileClose,lab.c.jawOpen,lab.renderer.getContext().getError(),lab.renderer.info.render.calls,document.documentElement.scrollWidth])
 console.log(width,state)
 assert.equal(state[4],0)
 assert.equal(state[6],width)
 assert.ok(!seen.some(f=>f.includes('vision/')))
 if(query){
   assert.equal(state[1],1)
   assert.equal(state[2],+(width===390))
   assert.equal(state[3],0)
   await p.locator('#smilePlay').click()
   await p.waitForFunction(()=>lab.smilePhase>.05)
   await p.locator('#smilePlay').click()
   await p.locator('#smileManual').click()
   await p.locator('#num-lowerTaper').fill('1.6')
   await p.locator('#num-lowerTaper').press('Tab')
   assert.equal(await p.evaluate(()=>lab.c.lowerTaper),1.6)
 }else{
   await p.locator('#cameraToggle').click()
   try{await p.waitForFunction(()=>document.querySelector('#mirrorCal')?.disabled===false)}
   catch(e){console.log(await p.locator('#mirrorStatus').textContent(),seen);throw e}
   await p.waitForTimeout(1000)
   console.log('MediaPipe sur mire',await p.locator('#mirrorStatus').textContent(),seen.filter(n=>n.includes('vision')))
   await p.locator('#mirrorStart').click()
 }
 await p.close()
}
console.log({issues,unexpected})
assert.deepEqual(issues,[]);assert.deepEqual(unexpected,[])
}finally{await chrome.close()}
