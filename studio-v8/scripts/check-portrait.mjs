// node scripts/check-portrait.mjs [http://127.0.0.1:5189/]
// Exercise the local IMAGE worker, file picker and preview without a camera,
// recorded face, fixture download or persistent browser profile.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const base=new URL(process.argv[2]||'http://127.0.0.1:5189/')
assert.ok(['http:','https:'].includes(base.protocol)&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))
const target=new URL('?lab=portrait',base)
const browser=await chromium.launch({channel:'chrome'})
const dir='dist/etude18'
try{
  await mkdir(dir,{recursive:true})
  const context=await browser.newContext({viewport:{width:1180,height:840},permissions:[],serviceWorkers:'block'})
  const forbidden=[],errors=[],reads=new Set()
  let importing=false,media=0
  const files=new Set(['src/mirror-worker.js','assets/vision/vision_bundle.js','assets/vision/face_landmarker.task',
    'assets/vision/wasm/vision_wasm_internal.js','assets/vision/wasm/vision_wasm_internal.wasm']
    .map(path=>new URL(path,base).href))
  // While a file is selected, permit only the five worker/model resources.
  // Reject even same-origin uploads or image data embedded in query strings.
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.protocol==='data:'||url.protocol==='blob:')return route.continue()
    if(url.origin!==base.origin||req.method()!=='GET'||req.postDataBuffer()||
       (importing&&!files.has(url.href))){
      forbidden.push(req.method()+' '+url.pathname)
      return route.abort()
    }
    if(importing)reads.add(url.pathname)
    return route.continue()
  })
  await context.routeWebSocket('**/*',socket=>{
    forbidden.push('WebSocket')
    return socket.close()
  })
  await context.exposeBinding('unexpectedMedia',()=>{media++})
  await context.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      await window.unexpectedMedia()
      throw new Error('Caméra interdite pendant le contrôle photo')
    }
  })
  const page=await context.newPage()
  page.setDefaultTimeout(38000)
  page.on('pageerror',err=>errors.push(err.message))
  const ready=()=>page.waitForFunction(()=>window.lab?.canvas)
  const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const stored=()=>page.evaluate(()=>localStorage.getItem('eyeseeyou-v6.personnage.1'))
  const state=()=>page.evaluate(()=>({...lab.c}))
  const file=(name,png)=>({name,mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')})
  await page.goto(new URL('?profile=Eliott',base).href)
  await ready()
  const [photo,blank]=await page.evaluate(()=>{
    lab.refresh({mode:'skin',motion:false,blink:0})
    lab.controls.object.position.set(0,0,750).add(lab.controls.target)
    lab.controls.update()
    lab.draw()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=512
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#958576'
    ctx.fillRect(0,0,512,512)
    return [lab.canvas.toDataURL('image/png'),canvas.toDataURL('image/png')]
  })
  const source=file('Eliott.png',photo)
  assert.ok(source.buffer.length>10000)
  await page.setViewportSize({width:1440,height:940})
  const dialog=page.locator('#portraitDialog'),picker=page.locator('#portraitFile')
  const apply=page.locator('#portraitApply'),status=page.locator('#portraitStatus')
  const mix=page.locator('#portraitMix'),marks=page.locator('#portraitMarks')
  const hash=id=>page.locator(id).evaluate(async canvas=>{
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data.data)))
  })
  const cleared=()=>page.evaluate(()=>{
    const photo=document.getElementById('portraitPhoto')
    return photo.hidden&&photo.width===1&&photo.height===1&&!document.getElementById('portraitFile').files.length
  })
  const open=async()=>{
    await page.goto(target.href)
    await ready()
    await dialog.waitFor()
    await paint()
  }
  const load=async()=>{
    await picker.setInputFiles(source)
    await page.waitForFunction(()=>!document.querySelector('#portraitApply').disabled||
      document.querySelector('#portraitStatus').dataset.kind==='error')
    assert.ok(await apply.isEnabled(),await status.textContent())
    await paint()
    for(const id of ['portraitPhoto','portraitModel','portraitMix','portraitMarks','portraitBefore','portraitAfter']){
      assert.ok(await page.locator('#'+id).isVisible(),id)
    }
  }
  await page.goto(base.href)
  await ready()
  const initial=await state(),saved=await stored()
  await open()
  const preview=await state()
  importing=true
  await picker.setInputFiles(file('Uni.png',blank))
  await page.waitForFunction(()=>document.querySelector('#portraitStatus').dataset.kind==='error')
  assert.match(await status.textContent(),/aucun visage/i)
  assert.ok(await apply.isDisabled())
  assert.equal(await stored(),saved)
  await load()
  const full=await state(),model=await hash('#portraitModel'),photoWithMarks=await hash('#portraitPhoto')
  const transferred=Object.keys(full).filter(k=>Number.isFinite(preview[k])&&preview[k]!==full[k])
  assert.ok(transferred.length>0,'Les proportions du modèle sont inchangées')
  await marks.click()
  assert.equal(await marks.getAttribute('aria-pressed'),'false')
  assert.notDeepEqual(await hash('#portraitPhoto'),photoWithMarks)
  await marks.click()
  assert.deepEqual(await hash('#portraitPhoto'),photoWithMarks)
  await page.locator('#portraitBefore').click()
  await paint()
  assert.deepEqual(await state(),preview)
  assert.notDeepEqual(await hash('#portraitModel'),model)
  await page.locator('#portraitAfter').click()
  await paint()
  assert.deepEqual(await state(),full)
  await mix.fill('0')
  await paint()
  assert.ok(await apply.isDisabled())
  assert.deepEqual(await state(),preview)
  await mix.fill('65')
  await paint()
  const partial=await state()
  for(const k of transferred)assert.ok(Math.abs(partial[k]-preview[k]-.65*(full[k]-preview[k]))<1e-8,k)
  assert.equal(await stored(),saved)
  await page.locator('#portraitCancel').click()
  await dialog.waitFor({state:'hidden'})
  await paint()
  assert.ok(await cleared())
  assert.deepEqual(await state(),initial)
  assert.equal(await stored(),saved)
  importing=false
  await open()
  importing=true
  await load()
  await mix.fill('85')
  await paint()
  const selected=await state()
  await page.screenshot({path:dir+'/Portrait-18.png'})
  await apply.click()
  await dialog.waitFor({state:'hidden'})
  await paint()
  assert.ok(await cleared())
  importing=false
  const applied=await state(),cache=JSON.parse(await stored())
  assert.equal(cache.format,'EyeSeeYou-V6')
  const changed=Object.keys(cache.values).filter(k=>Number.isFinite(applied[k])&&applied[k]!==initial[k])
  assert.ok(changed.length>0,'Aucune valeur du portrait transférée')
  for(const key of transferred)assert.equal(applied[key],selected[key],key)
  assert.equal(applied.skinTone,initial.skinTone)
  assert.equal(applied.mode,initial.mode)
  for(const key of changed)assert.equal(cache.values[key],applied[key],key)
  assert.ok(!JSON.stringify(cache).includes('data:image/'))
  await page.goto(base.href)
  await ready()
  const recovered=await state()
  for(const key of changed)assert.equal(recovered[key],applied[key],key)
  assert.deepEqual(forbidden,[])
  assert.deepEqual(errors,[])
  assert.equal(media,0)
  assert.ok([...reads].some(path=>path.endsWith('face_landmarker.task')),'Modèle local non chargé')
  console.log('Portrait · fond uni rejeté, Eliott détecté deux fois, annulation intacte, paramètres persistants',changed)
  console.log('Import · aucune caméra, aucun envoi, seules lectures locales observées',Array.from(reads))
}finally{
  await browser.close()
}
