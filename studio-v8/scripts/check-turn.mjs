// Exercise the real OrbitControls on the local build, including touch capture.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const root='http://127.0.0.1/'
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1080,height:675},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),path=url.pathname.slice(1)||'index.html'
    if(url.origin!==new URL(root).origin||!/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/.test(path))
      return route.abort()
    return route.fulfill({path:fileURLToPath(new URL('../'+path,import.meta.url))})
  })
  await page.goto(root+'?frame=eye&profile=Naturel&peau=F')
  const ready=id=>page.waitForFunction(id=>window.lab?.quickViews?.current===id&&!lab.quickViews.moving,id)
  await ready('eye')
  const turn=page.locator('#turnEye')
  const select=async id=>{await page.click('[data-frame="'+id+'"]');await ready(id)}
  const camera=()=>page.evaluate(()=>{
    const {object,target,enabled,maxDistance,panSpeed}=lab.controls
    const {side,scale,dx,dy,turn}=lab.closeup
    return {view:[...object.matrixWorld.elements,...object.projectionMatrix.elements],
      target:target.toArray(),enabled,maxDistance,panSpeed,side,scale,dx,dy,turn}
  })
  const drag=async()=>{
    await page.mouse.move(490,320)
    await page.mouse.down()
    await page.mouse.move(620,364,{steps:4})
    await page.mouse.up()
  }
  await page.mouse.move(520,305)
  await page.mouse.wheel(0,-135)
  await page.waitForFunction(()=>lab.closeup.scale>1&&!lab.quickViews.moving)
  for(const id of ['eye','pair','close','head','neck']){
    if(id!=='eye')await select(id)
    const front=await camera()
    const check=await page.evaluateHandle(()=>{
      const {head,face,controls}=lab
      const geometry=face.geometry,xyz=geometry.attributes.position.array.slice()
      const state=()=>JSON.stringify([lab.c,lab.spot.settings,head.matrix.elements,
        head.parent.children.filter(o=>o.isLight).map(l=>[l.uuid,l.visible,l.intensity,
          l.angle,l.color.toArray(),l.position.toArray(),l.target?.position.toArray()])])
      const before=state()
      return ()=>lab.controls===controls&&lab.face.geometry===geometry&&before===state()&&
        xyz.every((v,i)=>geometry.attributes.position.array[i]===v)
    })
    await turn.click()
    assert.equal(await turn.textContent(),'De face')
    const start=await camera()
    assert.ok(start.enabled&&start.turn)
    assert.deepEqual(start.view,front.view,'Saut à l’activation '+id)
    await drag()
    const orbit=await camera()
    assert.notDeepEqual(orbit.view,front.view)
    assert.ok(orbit.target.every((v,i)=>Math.abs(v-start.target[i])<1e-8),'Pivot déplacé '+id)
    assert.ok(await check.evaluate(intact=>intact()),'Géométrie ou éclairage modifié '+id)
    await check.dispose()
    if(id==='pair'){
      await page.evaluate(()=>lab.sequence.seek(.54))
      assert.ok(await turn.isHidden())
      assert.equal((await camera()).enabled,false)
      await page.evaluate(()=>lab.sequence.stop())
      assert.deepEqual(await camera(),orbit)
    }
    if(id==='eye'||id==='head')await page.mouse.dblclick(510,330)
    else await turn.click()
    await ready(id)
    assert.deepEqual(await camera(),front,'Retour de face '+id)
  }
  await turn.click()
  await drag()
  await select('eye')
  assert.ok(await page.evaluate(()=>!lab.closeup.turn&&!lab.controls.enabled))
  await page.click('#sculpt')
  assert.ok(await turn.isHidden())
  await page.keyboard.press('Escape')
  await page.click('#pointerGaze')
  await page.mouse.move(620,320)
  await page.waitForFunction(()=>lab.quickViews.tracking)
  await turn.click()
  await drag()
  assert.equal(await page.evaluate(()=>lab.quickViews.tracking),false)
  await select('head')
  await page.setViewportSize({width:375,height:740})
  await page.waitForFunction(()=>lab.canvas.width===375)
  const mobile=await camera()
  await turn.tap()
  const client=await page.context().newCDPSession(page)
  const touch=(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:350}]:[]})
  await touch('touchStart',116)
  await touch('touchMove',196)
  await touch('touchMove',242)
  await touch('touchEnd')
  assert.notDeepEqual((await camera()).view,mobile.view)
  await turn.tap()
  await ready('head')
  assert.deepEqual(await camera(),mobile)
  await turn.tap()
  await page.tap('#exitFrame')
  await ready('')
  assert.ok(await turn.isHidden())
  assert.ok(await page.evaluate(()=>lab.controls.enabled&&!lab.closeup.turn&&!lab.mirror.active))
  assert.deepEqual(errors,[])
  console.log('Rotation vérifiée · 5 cadrages, souris et tactile, séquence, sculpture et atelier')
}finally{await browser.close()}
