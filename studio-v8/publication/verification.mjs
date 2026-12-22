import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFile,writeFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const label=process.argv[2]||'local'
assert.ok(['local','preview','home'].includes(label))
const root='https://eyes.partiqle.studio/'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1152,height:720},permissions:[]})
  const watch=async p=>{
    if(label==='local')await p.context().route('**/*',r=>{
      const u=new URL(r.request().url())
      if(u.origin!==new URL(root).origin||!(u.pathname==='/'||u.pathname.startsWith('/v8-ui/')))return r.abort()
      const path=u.pathname==='/'?'index-home.html':u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'')
      return r.fulfill({path})
    })
    if(label==='preview')await p.context().route(/^https:\/\/eyes\.partiqle\.studio\/(?:\?.*)?$/,r=>r.fulfill({path:'index-home.html',contentType:'text/html; charset=utf-8'}))
    p.on('pageerror',err=>errors.push(String(err)))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    p.on('response',r=>{if(r.status()>=400||!r.url().startsWith(root)&&r.url().startsWith('http'))errors.push([r.status(),r.url()].join(' '))})
  }
  await watch(page)
  const ready=async(p,id)=>p.waitForFunction(id=>window.lab?.quickViews?.current===id&&!lab.quickViews.moving&&!document.body.classList.contains('preparing'),id,{timeout:35000})
  const snap=async name=>{
    const data=Buffer.from(await page.evaluate(()=>lab.canvas.toDataURL().split(',')[1]),'base64')
    assert(data.length>90000)
    if(label!=='local')assert.ok(data.equals(await readFile('local-'+name+'.png')),name+' différent du local')
    if(name!=='close')assert.ok(data.equals(await readFile(name==='eye'?'reference-relief.png':'reference-spot.png')),name+' différent de la V8 validée')
    await writeFile(label+'-'+name+'.png',data)
    console.log(name,createHash('sha256').update(data).digest('hex'))
  }
  await page.goto(root)
  await ready(page,'eye')
  assert.equal(await page.locator('#cameraToggle').getAttribute('data-camera'),'off')
  assert.equal(await page.locator('[data-skin=F]').getAttribute('aria-pressed'),'true')
  assert.equal(page.url(),root)
  assert.equal(await page.evaluate(()=>document.baseURI),root+'v8-ui/')
  await snap('spot')
  assert.deepEqual(await page.evaluate(()=>[lab.c.tearFold,lab.c.corneaRelief,lab.c.lashFollow,lab.spot.lamp.visible]),[1,1,1,true])
  await page.keyboard.press('e')
  await page.reload()
  await ready(page,'eye')
  assert.equal(await page.locator('[data-skin=E]').getAttribute('aria-pressed'),'true')
  await snap('eye')
  await page.keyboard.press('f')
  for(const [id,key] of [['pair','2'],['close','3'],['head','4'],['neck','5'],['eye','1']]){
    await page.keyboard.press(key)
    await ready(page,id)
    assert.equal(await page.locator('[data-skin=F]').getAttribute('aria-pressed'),'true')
  }
  console.log('5 cadrages F OK')
  await snap('spot')
  await page.goto(root+'?profile=Naturel&frame=close&peau=E')
  await ready(page,'close')
  assert.equal(await page.locator('[data-skin=E]').getAttribute('aria-pressed'),'true')
  await snap('close')
  await page.locator('#turnEye').click()
  await page.mouse.move(515,340)
  await page.mouse.down()
  await page.mouse.move(600,365,{steps:4})
  await page.mouse.up()
  assert(await page.evaluate(()=>lab.closeup.turn))
  await page.mouse.dblclick(560,320)
  await page.waitForFunction(()=>!lab.closeup.turn)
  console.log('rotation OK')
  await page.locator('#sequenceToggle').click()
  await page.waitForFunction(()=>lab.sequence.active)
  await page.keyboard.press('Escape')
  await page.waitForFunction(()=>!lab.sequence.active)
  console.log('plan séquence OK')
  const worker=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const task=new Worker('src/mirror-worker.js')
    const timer=setTimeout(()=>{task.terminate();reject(Error('worker timeout'))},45000)
    task.onmessage=({data})=>{clearTimeout(timer);task.terminate();resolve(data)}
    task.onerror=e=>{clearTimeout(timer);task.terminate();reject(Error(e.message))}
    const paths={bundle:'vision_bundle.js',loader:'wasm/vision_wasm_internal.js',wasm:'wasm/vision_wasm_internal.wasm',model:'face_landmarker.task'}
    task.postMessage({mode:'IMAGE',files:Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,new URL('assets/vision/'+v,document.baseURI).href]))})
  }))
  assert(worker.ready,JSON.stringify(worker))
  console.log('modèle du portrait prêt, caméra coupée')
  await page.goto(root+'v8-ui/')
  await ready(page,'eye')
  assert.ok(await page.evaluate(()=>lab.spot.lamp.visible))
  await page.close()
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2})
  await watch(phone)
  await phone.goto(root)
  await ready(phone,'eye')
  assert.ok(await phone.evaluate(()=>lab.spot.lamp.visible))
  await phone.locator('[data-frame=pair]').tap()
  await ready(phone,'pair')
  await phone.screenshot({path:label+'-mobile.png'})
  console.log('390x844 OK')
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.log(errors)
  await browser.close()

}
