import {chromium} from 'playwright'
import {access,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const site='http://127.0.0.1/'
const local=path=>fileURLToPath(new URL('../'+path,import.meta.url))
await access(local('dist/app.js'))
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1264,height:790}})
  // The headless browser gets the same local build at each reload. Keep
  // a stable origin for localStorage, without relying on a running server.
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1)||'index.html'
    const allowed=/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/
    if(url.origin!==new URL(site).origin||!allowed.test(file))return route.abort()
    return route.fulfill({path:local(file)})
  })
  const ready=()=>page.waitForFunction(()=>window.lab?.quickViews?.current==='eye'&&!lab.quickViews.moving)
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(site)
  await ready()
  if(await page.locator('#pointerGaze').getAttribute('aria-pressed')==='true')await page.click('#pointerGaze')
  const get=()=>page.evaluate(()=>lab.closeup.sculpture.values())
  const scene=await page.evaluateHandle(()=>{
    const {head,face,rig,canvas,controls}=lab
    const camera=controls.object,original=canvas.toDataURL(),geometry=face.geometry
    return {
      intact:()=>lab.canvas===canvas&&lab.controls.object===camera&&lab.rig===rig&&lab.face===face&&
        face.geometry===geometry&&lab.head===head&&face.parent===head&&rig.eyes.every(e=>e.mesh.parent===head),
      samePixels:()=>original===canvas.toDataURL()
    }
  })
  const intact=()=>scene.evaluate(probe=>probe.intact())
  await page.click('#sculpt')
  const before=await page.evaluate(()=>lab.canvas.toDataURL())
  await page.locator('#handles [data-eye="1"][data-point="3"]').press('ArrowDown')
  const change=await get()
  assert.ok(change.knot3YR)
  assert.equal(change.knot3YR,change.knot3Y)
  assert.ok(await page.evaluate(image=>lab.canvas.toDataURL()!==image,before),'La flèche doit modifier le maillage rendu')
  await page.keyboard.press('Escape')
  await page.click('#exitFrame')
  await page.waitForFunction(()=>!lab.quickViews.current&&!lab.quickViews.moving)
  assert.ok(await intact())
  await page.click('#files')
  const next=page.waitForEvent('download')
  await page.click('#export')
  const download=await next
  const buffer=await readFile(await download.path())
  const file=JSON.parse(buffer)
  assert.deepEqual(file.sculpture515,change)
  await page.keyboard.press('Escape')
  await page.click('[data-style="Nova"]')
  await page.click('#reset')
  assert.deepEqual(await get(),{})
  assert.equal(await page.evaluate(()=>lab.c.originEye),true)
  await page.click('#files')
  await page.setInputFiles('#upload',{name:download.suggestedFilename(),mimeType:'application/json',buffer})
  await page.waitForFunction(()=>!document.getElementById('config').open)
  assert.deepEqual(await get(),change)
  await page.click('#reset')
  await page.evaluate(()=>{
    const {rig,controls,head}=lab
    const e=rig.eyes[1]
    controls.target.fromArray(e.center)
    controls.target.z+=e.radius*.92
    controls.target.applyMatrix4(head.matrixWorld)
    controls.object.position.copy(controls.target)
    controls.object.position.z+=55
    controls.update()
    lab.draw()
  })
  assert.ok(await intact())
  assert.ok(await page.evaluate(()=>{
    const {target,object}=lab.controls
    return !lab.quickViews.current&&lab.face.visible&&Math.abs(object.position.distanceTo(target)-55)<.0001
  }))
  await page.click('[data-view="34"]')
  assert.ok(await intact())
  assert.ok(await page.evaluate(()=>{
    const {target,object}=lab.controls
    const delta=object.position.clone().sub(target)
    return Math.abs(Math.atan2(delta.x,delta.z)*180/Math.PI-34)<.001
  }))
  await page.click('#framingEntry')
  await page.keyboard.press('1')
  await ready()
  assert.ok(await intact())
  assert.ok(await scene.evaluate(probe=>probe.samePixels()),'Le rendu après reset a changé')
  assert.deepEqual(errors,[])
  console.log('Fichier, retour au neutre, zoom libre, vue oblique et retour au pixel initial OK')
}finally{await browser.close()}
