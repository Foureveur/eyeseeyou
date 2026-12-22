import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {access,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const site='http://127.0.0.1/'
const local=path=>fileURLToPath(new URL('../'+path,import.meta.url))
await access(local('dist/app.js'))
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const capture=process.env.CAPTURE_SCULPT==='1'
if(capture)await mkdir('dist/sculpt',{recursive:true})
const failures=[]
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  // The headless browser gets the same local build at each reload. Keep
  // a stable origin for localStorage, without relying on a running server.
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1)||'index.html'
    const allowed=/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/
    if(url.origin!==new URL(site).origin||!allowed.test(file))return route.abort()
    return route.fulfill({path:local(file)})
  })
  const ready=()=>page.waitForFunction(()=>window.lab?.quickViews?.current==='eye'&&!lab.quickViews.moving)
  page.on('pageerror',e=>{failures.push(e.message);console.log(e.message)})
  page.on('console',m=>{if(m.type()==='error')failures.push(m.text())})
  const snap=async name=>{if(capture)await page.screenshot({path:'dist/sculpt/'+name+'.jpg',quality:94})}
  const move=async(selector,x,y)=>{
    const b=await page.locator(selector).first().boundingBox()
    assert.ok(b,selector)
    const cx=b.x+b.width/2,cy=b.y+b.height/2
    await page.mouse.move(cx,cy)
    await page.mouse.down()
    await page.mouse.move(cx+x,cy+y,{steps:5})
    await page.mouse.up()
  }
  const get=()=>page.evaluate(()=>lab.closeup.sculpture.values())
  const peak='#handles [data-eye="1"][data-point="7"]'
  await page.goto(site)
  await ready()
  assert.ok(await page.evaluate(()=>lab.c.originEye&&lab.c.mode==='skin'))
  const checkGaze=()=>page.evaluate(()=>lab.rig.eyes.every((eye,index)=>{
    const side=index?lab.frame.right:lab.frame.left
    const gaze=eye.mesh.material.uniforms.gaze.value
    return eye.mesh.visible&&eye.mesh.parent===lab.head&&gaze.x===side.x&&gaze.y===side.y
  }))
  await snap('start')
  await page.mouse.move(1040,360)
  await page.waitForFunction(()=>lab.frame.x>.27&&lab.frame.y>.11)
  assert.ok(await checkGaze())
  // EyeMech receives the common motor direction, without optical tremor.
  assert.ok(await page.evaluate(()=>{
    const {motor}=lab.engine,{output}=lab.frame
    return output.values.x===motor.commonX&&output.values.y===motor.commonY&&
      lab.frame.x===motor.commonX+motor.tremorX&&lab.frame.y===motor.commonY+motor.tremorY
  }))
  await page.click('#pointerGaze')
  await page.waitForFunction(()=>lab.frame.x===0)
  const start=await page.evaluate(()=>lab.frame.time)
  await page.click('#autoGaze')
  await page.waitForFunction(t=>lab.c.motion&&lab.frame.time>t+.2,start)
  assert.ok(await checkGaze())
  await page.click('#sculpt')
  await page.click(peak)
  await snap('brow')
  assert.ok(await page.evaluate(()=>lab.closeup.sculpture.active&&lab.frame.right.x===0&&lab.frame.blink===0))
  assert.ok(await checkGaze())
  const rest=await page.evaluateHandle(()=>({pixels:lab.canvas.toDataURL(),face:lab.face,head:lab.head}))
  const changedPixels=()=>rest.evaluate(s=>s.pixels!==lab.canvas.toDataURL())
  await move('#handles .tangent',-16,-39)
  const v=await get()
  assert.ok(await changedPixels(),'Le sourcil doit changer sur le visage, indépendamment du guide SVG')
  assert.ok(v.browPeakInR&&v.browPeakInR===v.browPeakIn&&v.browPeakInR===v.browPeakOutR)
  await snap('bent')
  await page.click('#resetPoint');assert.deepEqual(await get(),{})
  assert.equal(await changedPixels(),false,'La remise à zéro du point doit rétablir les pixels du visage')
  await page.click('#undoSculpt');assert.deepEqual(await get(),v)
  await page.click('#linkSculpt')
  await move('#handles [data-eye="1"][data-point="2"]',6,16)
  const changed=await get()
  assert.ok(changed.knot2YR&&!changed.knot2Y)
  assert.ok(await rest.evaluate(s=>lab.face===s.face&&lab.head===s.head&&lab.face.parent===s.head))
  await page.reload()
  await ready()
  assert.deepEqual(await get(),changed)
  await page.click('#sculpt')
  await page.click('#resetSculpt');assert.deepEqual(await get(),{})
  await page.click('#undoSculpt');assert.deepEqual(await get(),changed)
  await page.click('#resetSculpt')
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>lab.canvas.width===390&&lab.canvas.height===844)
  await page.click(peak)
  assert.equal(await page.locator(peak).getAttribute('aria-pressed'),'true')
  await snap('phone')
  await page.keyboard.press('Escape')
  assert.ok(await page.evaluate(()=>!lab.closeup.sculpture.active&&lab.quickViews.current==='eye'))
  await snap('phone-closed')
  await page.setViewportSize({width:1440,height:900})
  await page.goto(site+'?profile=Naturel&lab=relief&zone=ancrages')
  await page.click('#pinPeakR')
  await snap('3d')
  await move('#tanPeakOutR',9,-20)
  const angles=await page.evaluate(()=>[lab.c.browPeakAngleR,lab.c.browPeakAngleL])
  assert.ok(angles[0]&&angles[0]===angles[1])
  await page.click('#anchorReset')
  assert.equal(await page.evaluate(()=>lab.c.browPeakAngleR),0)
  assert.deepEqual(failures,[])
  console.log('Sculpture OK · regard rendu, tangentes liées, œil indépendant, annulation, stockage, portrait et ancrages 3D')
}finally{await browser.close()}
