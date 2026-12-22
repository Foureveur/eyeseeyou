// Run after npm run build (the --dev bundle also works). A disposable,
// headless Chrome context reads only the local bundle and its assets.
// No listening server, user profile, camera permission or external site.
import assert from 'node:assert/strict'
import {access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const site='http://127.0.0.1/'
const local=path=>fileURLToPath(new URL('../'+path,import.meta.url))
await access(local('dist/app.js'))
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const errors=[]
  const page=await browser.newPage({viewport:{width:960,height:600},hasTouch:true,deviceScaleFactor:1})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    const file=url.pathname.slice(1)||'index.html'
    if(url.origin!==new URL(site).origin||! /^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/.test(file))
      return route.abort()
    return route.fulfill({path:local(file)})
  })
  await page.addInitScript(()=>{
    window.mediaRequests=0
    if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{
      window.mediaRequests++
      throw Error('Accès caméra inattendu')
    }
  })
  await page.goto(site)
  await page.waitForFunction(()=>window.lab?.sequence&&lab.quickViews.current==='eye')
  await page.evaluate(()=>document.fonts.ready.then(()=>true))

  // Compare actual Three object references and render calls. The portrait
  // dialog and mirror own hidden 2D canvases, separate from the main view.
  const probe=await page.evaluateHandle(()=>{
    const {rig,head,face,renderer,canvas,controls}=lab
    const camera=controls.object,scene=head.parent,skin=face.material,geometry=face.geometry
    const eyes=rig.eyes.map(e=>e.mesh),materials=eyes.map(m=>m.material)
    const lights=()=>JSON.stringify(scene.children.filter(o=>o.isLight).map(o=>
      [o.uuid,o.intensity,...o.color.toArray(),...o.position.toArray()]))
    const light=lights(),config=JSON.stringify(lab.c)
    const render=renderer.render
    let calls=0
    renderer.render=function(world,view){
      if(world!==scene||view!==camera)throw Error('Changement de scène ou de caméra')
      if(lab.rig!==rig||lab.head!==head||head.parent!==scene||lab.face!==face||
        face.geometry!==geometry||face.material!==skin||face.parent!==head||!face.visible||
        eyes.some((m,i)=>m!==rig.eyes[i].mesh||m.material!==materials[i]||!m.visible||m.parent!==head))
        throw Error('Substitution du personnage ou de sa matière')
      if(canvas!==lab.canvas||canvas!==renderer.domElement||!canvas.isConnected||
        document.querySelectorAll('main > canvas').length!==1||getComputedStyle(canvas).maskImage!=='none')
        throw Error('Surface WebGL remplacée, dupliquée ou masquée')
      if(light!==lights()||JSON.stringify(lab.c)!==config||lab.mirror.active||window.mediaRequests)
        throw Error('Éclairage, réglages ou état du miroir modifiés')
      calls++
      return render.call(this,world,view)
    }
    function controlsState(){
      const {scale,dx,dy,side,turn}=lab.closeup
      return {id:lab.quickViews.current,scale,dx,dy,side,turn,
        orbit:[controls.enabled,controls.minDistance,controls.maxDistance,controls.panSpeed,controls.zoomToCursor],
        camera:[camera.zoom,camera.fov,camera.near,camera.far,...camera.position.toArray(),
          ...camera.quaternion.toArray(),...controls.target.toArray(),...camera.projectionMatrix.elements],
        follow:document.getElementById('pointerGaze').getAttribute('aria-pressed')}
    }
    const original=canvas.toDataURL()
    return {
      controlsState,
      calls:()=>calls,
      samePixels:()=>canvas.toDataURL()===original,
      sample(t){
        const prior=calls
        if(!lab.sequence.seek(t)||!lab.sequence.paused||calls<=prior)throw Error('Échantillon non rendu à '+t)
        return {t,identical:canvas.toDataURL()===original,blink:lab.frame.blink,
          yaw:head.rotation.y,smile:lab.sequence.pose.smile,x:lab.frame.x,
          height:2*camera.position.distanceTo(controls.target)/camera.projectionMatrix.elements[5]}
      }
    }
  })
  const controls=()=>probe.evaluate(p=>p.controlsState())
  const initial=await controls()
  const shots=[]
  for(const time of [0,.018,.035,.16,.275,.39,.47,.54,.645,.71,.79,.87,1])
    shots.push(await probe.evaluate((p,t)=>p.sample(t),time))
  assert.deepEqual(shots.filter(s=>s.identical).map(s=>s.t),[0,.035,1],'Retour au pixel initial')
  assert.equal(shots[1].blink,1)
  assert.equal(shots[0].height,shots[1].height)
  assert.ok(shots[7].yaw>.3&&shots[7].x<-.65&&shots[8].yaw<0&&shots[8].smile>.75)
  const heights=shots.slice(2,7).map(s=>s.height)
  assert.ok(heights.every((h,i)=>!i||heights[i-1]<h))
  assert.deepEqual(shots.slice(-4).map(s=>s.height),heights.slice(0,-1).reverse())
  await page.evaluate(()=>lab.sequence.stop())
  assert.deepEqual(await controls(),initial)

  // Actual RAF playback and semantic controls, including keyboard pause.
  const toggle=page.locator('#sequenceToggle'),pause=page.locator('#sequencePause')
  await page.getByRole('button',{name:'Plan-séquence',exact:true}).click()
  await page.waitForFunction(()=>lab.sequence.active&&lab.sequence.progress>.002)
  await pause.click()
  const frozen=await page.evaluate(()=>lab.sequence.progress)
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  assert.equal(await page.evaluate(()=>lab.sequence.paused&&lab.sequence.progress),frozen)
  await page.keyboard.press('Space')
  await page.waitForFunction(t=>!lab.sequence.paused&&lab.sequence.progress>t,frozen)
  await page.locator('#sequenceTime').press('Home')
  assert.equal(await page.evaluate(()=>lab.sequence.paused&&lab.sequence.progress),0)
  await page.locator('#sequenceTime').press('ArrowRight')
  assert.equal(await page.evaluate(()=>lab.sequence.progress),.001)
  await toggle.click()
  await page.waitForFunction(()=>!lab.sequence.active)
  assert.deepEqual(await controls(),initial)
  assert.ok(await probe.evaluate(p=>p.samePixels()))

  // A non-default orbit must be restored exactly, including its enabled
  // state and the lens crop. Keep pointer tracking off during this gesture.
  const pointer=page.locator('#pointerGaze')
  if(await pointer.getAttribute('aria-pressed')==='true')await pointer.click()
  await page.mouse.move(405,270)
  await page.mouse.wheel(0,-145)
  await page.waitForFunction(()=>lab.closeup.scale>1&&!lab.quickViews.moving)
  await page.click('#turnEye')
  await page.mouse.move(440,275)
  await page.mouse.down()
  await page.mouse.move(470,284,{steps:3})
  await page.mouse.up()
  const orbit=await controls()
  assert.ok(orbit.turn&&orbit.orbit[0])
  await page.evaluate(()=>lab.sequence.seek(.54))
  assert.equal(await page.evaluate(()=>lab.controls.enabled),false)
  await page.keyboard.press('Escape')
  await page.waitForFunction(()=>!lab.sequence.active)
  assert.deepEqual(await controls(),orbit)
  await page.click('[data-frame="pair"]')
  await page.waitForFunction(()=>lab.quickViews.current==='pair'&&!lab.quickViews.moving)

  // Resize while paused, then exercise the compact touch UI. Hit tests
  // catch buttons clipped by the bar as well as overlaid controls.
  await page.evaluate(()=>lab.sequence.seek(.16))
  await page.setViewportSize({width:360,height:740})
  await page.waitForFunction(()=>{
    const cam=lab.controls.object
    const span=2*cam.position.distanceTo(lab.controls.target)/cam.projectionMatrix.elements[0]
    return lab.canvas.width===360&&lab.canvas.height===740&&Math.abs(span-109)<.01
  })
  assert.equal(await page.evaluate(()=>lab.sequence.paused&&lab.sequence.progress),.16)
  async function checkBar(expected){
    const visible=await page.locator('#framingTray :is(button,input):visible').evaluateAll(elements=>elements.map(node=>{
      const r=node.getBoundingClientRect()
      if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||
        !node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
        throw Error('Commande inaccessible sur mobile '+(node.id||node.dataset.frame))
      return node.id||node.dataset.frame
    }))
    assert.deepEqual(visible,expected)
  }
  const compact=['sequenceTime','sequencePause','sequenceToggle']
  const full=['eye','pair','close','head','neck','sequenceToggle','exitFrame']
  await checkBar(compact)
  await toggle.tap()
  await page.waitForFunction(()=>!lab.sequence.active)
  await checkBar(full)
  const pair=await controls()
  await toggle.tap()
  await page.waitForFunction(()=>lab.sequence.progress>0)
  await pause.tap()
  await checkBar(compact)
  assert.equal(await page.evaluate(()=>lab.sequence.paused),true)
  await page.evaluate(()=>{lab.sequence.seek(.995);lab.sequence.resume()})
  await page.waitForFunction(()=>!lab.sequence.active)
  await checkBar(full)
  assert.deepEqual(await controls(),pair)
  assert.equal(await page.evaluate(()=>window.mediaRequests),0)
  assert.deepEqual(errors,[])
  console.log('Plan-séquence OK ·',shots.length,'instants,',await probe.evaluate(p=>p.calls()),
    'rendus, retour au pixel initial, lecture, pause, orbite et commandes tactiles 360 × 740')
}finally{
  await browser.close()
}
