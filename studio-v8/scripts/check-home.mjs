// Exercise the presentation without opening the system camera. Use a
// blank stream for permission handling and real local model initialization.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--use-fake-device-for-media-stream']})
const output='dist/accueil'
await mkdir(output,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  await page.addInitScript(()=>{
    window.requests=[]
    window.source='deny'
    navigator.mediaDevices.getUserMedia=async constraints=>{
      requests.push(constraints)
      if(source==='deny')throw new DOMException('Refus','NotAllowedError')
      if(source==='pending')await new Promise(resolve=>{window.allow=resolve})
      const feed=document.createElement('canvas')
      feed.width=320;feed.height=240
      const stream=feed.captureStream(12)
      const track=window.track=stream.getVideoTracks()[0]
      const timer=setInterval(()=>{
        if(track.readyState!=='live')return clearInterval(timer)
        feed.getContext('2d').fillRect(0,0,320,240)
      },85)
      return stream
    }
    const Detector=window.Worker
    window.Worker=class extends Detector{
      postMessage(data,transfer){
        if(data.frame&&window.inject){
          data.frame.close()
          const x=window.inject
          const a={x:x-.12,y:.42},b={x:x+.12,y:.42}
          setTimeout(()=>this.onmessage({data:{time:data.time,result:{
            faceLandmarks:[{33:a,263:b}]
          }}}),0)
          return
        }
        super.postMessage(data,transfer)
      }
    }
  })
  const local='http://127.0.0.1/'
  const url=process.argv[2]||local
  if(url===local)await page.context().route('**/*',route=>{
    const url=new URL(route.request().url()),path=url.pathname.slice(1)||'index.html'
    if(url.origin!==new URL(local).origin||!/^(index\.html|dist\/app\.js|src\/[\w.-]+\.(css|js)|assets\/[\w./-]+)$/.test(path))return route.abort()
    return route.fulfill({path:fileURLToPath(new URL('../'+path,import.meta.url))})
  })
  await page.goto(url)
  const ready=id=>page.waitForFunction(key=>window.lab?.quickViews?.current===key&&!lab.quickViews.moving,id)
  const click=id=>page.locator('#'+id).click()
  const check=async(id,on=true)=>assert.equal(await page.getAttribute('#'+id,'aria-pressed'),String(on),id)
  const snap=id=>page.screenshot({path:output+'/'+id+'.png'})
  const fits=async()=>{
    const missing=await page.evaluate(()=>[...document.querySelectorAll('#homeTop button,#homeBottom button,#spotPanel input')].filter(el=>{
      if(!el.getClientRects().length)return false
      const b=el.getBoundingClientRect()
      return b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight||
        !el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    }).map(el=>el.id||el.textContent))
    assert.deepEqual(missing,[],JSON.stringify(page.viewportSize()))
  }
  await ready('eye')
  await check('pointerGaze')
  await check('autoGaze',false)
  assert.equal(await page.evaluate(()=>lab.spot.lamp.visible),true)
  await fits()
  await snap('initial')
  const identity=()=>page.evaluate(()=>{const {irisTint,skinTone,masculine,noseWidth}=lab.c;return {irisTint,skinTone,masculine,noseWidth}})
  const original=await identity()
  await click('newHuman')
  const generated=await identity()
  for(const key in original)assert.notEqual(original[key],generated[key])
  await snap('oeil')
  await page.locator('[data-skin=E]').click()
  await page.locator('[data-frame=head]').click()
  await ready('head')
  assert.equal(await page.evaluate(()=>lab.spot.lamp.visible),false)
  await click('newHuman')
  assert.notDeepEqual(await identity(),generated)
  await snap('tete')
  await page.locator('[data-skin=F]').click()
  assert.equal(await page.evaluate(()=>lab.spot.lamp.visible),true)
  await click('autoGaze')
  await check('autoGaze')
  await check('pointerGaze',false)
  await page.waitForFunction(()=>lab.c.motion)
  await click('pointerGaze')
  await page.waitForFunction(()=>!lab.c.motion)
  await check('pointerGaze')
  await page.locator('[data-frame=eye]').click()
  await ready('eye')
  for(const [width,height] of [[320,568],[375,740],[390,844],[768,1024],[844,390],[1152,720]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(w=>lab.canvas.width===w,width)
    await fits()
    if(width===390||width===1152){
      await click('spotToggle')
      await fits()
      await snap('spot-'+width)
      await page.keyboard.press('Escape')
      await ready('eye')
    }
  }
  await click('originalHuman')
  assert.deepEqual(await identity(),original)
  console.log('Accueil, cadrages, génération, restauration, animation, spot, mobile OK')
  assert.equal(await page.evaluate(()=>requests.length),0)
  await click('followFace')
  await page.waitForFunction(()=>document.querySelector('#homeFeedback').textContent.includes('refusé'))
  await check('pointerGaze')
  assert.ok(await page.isVisible('#turnEye'))
  await page.evaluate(()=>window.source='pending')
  await click('homeMirror')
  await page.waitForFunction(()=>window.allow)
  await click('homeCameraStop')
  await page.evaluate(()=>allow())
  await page.waitForFunction(()=>window.track?.readyState==='ended')
  await page.evaluate(()=>window.source='live')
  await click('followFace')
  await page.waitForFunction(()=>document.querySelector('#homeFeedback').textContent.includes('Place ton visage'))
  await page.evaluate(()=>window.inject=.22)
  await page.waitForFunction(()=>lab.quickViews.tracking&&lab.frame.x>.15)
  await page.mouse.move(130,320)
  assert.ok(await page.evaluate(()=>lab.frame.x>.15))
  await page.evaluate(()=>window.inject=.78)
  await page.waitForFunction(()=>lab.frame.x<-.15)
  await page.evaluate(()=>window.inject=0)
  await page.waitForFunction(()=>!lab.quickViews.tracking)
  await click('homeMirror')
  await check('homeMirror')
  await check('followFace',false)
  await page.waitForFunction(()=>lab.mirror.drive)
  await page.locator('[data-frame=pair]').click()
  await ready('pair')
  await check('homeMirror')
  assert.ok(await page.evaluate(()=>requests.length===3&&requests.every(q=>q.audio===false)&&track.readyState==='live'))
  await click('autoGaze')
  await page.waitForFunction(()=>!lab.mirror.active&&lab.c.motion&&track.readyState==='ended')
  await click('followFace')
  await page.waitForFunction(()=>!lab.c.motion&&track.readyState==='live')
  await click('exitFrame')
  await page.waitForFunction(()=>!lab.quickViews.current&&!lab.mirror.active&&track.readyState==='ended')
  console.log('Caméra simulée, refus, annulation, détection locale, suivi, miroir, arrêt OK')
  await page.setViewportSize({width:1250,height:840})
  await click('cyclops')
  assert.ok(await page.evaluate(()=>lab.c.subject==='cyclops'&&lab.solo.mesh.visible&&!lab.face.visible))
  await snap('cyclope')
  await click('cyclops')
  assert.ok(await page.evaluate(()=>lab.c.subject==='face'&&!lab.solo.mesh.visible&&lab.face.visible))
  assert.deepEqual(errors,[])
  console.log('Cyclope et retour au visage complet OK')
}finally{await browser.close()}
