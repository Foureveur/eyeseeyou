// Chrome reads only a supplied Y4M stream through a fake camera.
// node scripts/check-mirror.mjs path/to/akiyo.y4m http://127.0.0.1:5189/
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdir,access} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const path=resolve(process.argv[2]||'dist/etude13/akiyo.y4m')
await access(path)
const url=new URL(process.argv[3]||'http://127.0.0.1:5190/')
assert.ok(['http:','https:'].includes(url.protocol)&&['127.0.0.1','localhost','[::1]'].includes(url.hostname))
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+path]})
await mkdir('dist/etude13',{recursive:true})
// Test through the same buttons a visitor uses. The static poses should
// change vertices even when getUserMedia has never been called.
async function studyControls(page,target,snap,before){
  await page.goto(target.href+'?lab=mirror&pose=triste')
  await page.waitForFunction(()=>window.lab?.mirror?.pose)
  const pose=async id=>{
    const button=page.locator('#mirrorPoses [data-pose="'+id+'"]')
    await button.click()
    assert.equal(await button.getAttribute('aria-pressed'),'true')
    assert.equal(await page.evaluate(()=>calls.length),0)
    return snap()
  }
  assert.ok(await page.evaluate(()=>!lab.mirror.active&&lab.handles.source==='mirror'&&calls.length===0))
  assert.equal(await page.locator('[data-pose=triste]').getAttribute('aria-pressed'),'true')
  const sad=await snap(),emotion=page.locator('#mirror-emotion')
  assert.ok(sad.p[2]<before.p[2]-1&&sad.p[3]<before.p[3]-1)
  await emotion.fill('0')
  const softened=await snap()
  assert.ok(softened.p[2]>sad.p[2]+1&&softened.p[3]>sad.p[3]+1)
  assert.ok(await page.evaluate(()=>lab.mirror.pose.mimic.browInnerL===0))
  await emotion.fill('1')
  assert.deepEqual(await snap(),sad)
  await page.locator('#mirror-sad').fill('0')
  assert.ok((await snap()).p[2]>sad.p[2]+1)
  await page.locator('#mirror-sad').fill('1.2')
  await pose('nez')
  assert.ok(await page.evaluate(()=>lab.mirror.pose.mimic.noseLift>.5))
  await page.locator('#mirror-nose').fill('0')
  assert.ok(await page.evaluate(()=>lab.mirror.pose.mimic.noseLift===0))
  await page.locator('#mirror-nose').fill('1.25')
  assert.ok((await pose('haut')).lipY>before.lipY+1)
  assert.ok((await pose('avance')).lipZ>before.lipZ+3)
  const up=await pose('menton'),down=await pose('bas')
  assert.ok(up.chinY>before.chinY+2&&down.chinY<before.chinY-2)
  assert.ok([up,down].every(s=>s.p[0]-s.p[1]<.2))
  const tongue=await pose('langue')
  assert.ok(tongue.p[0]-tongue.p[1]>10&&tongue.tip>tongue.lipZ+8)
  assert.equal(tongue.config,before.config)
  assert.deepEqual(await pose(''),before)
  assert.ok(await page.evaluate(()=>!lab.mirror.drive&&lab.handles.source==='manual'))
  await pose('triste')
  await page.locator('#leaveMirror').click()
  assert.deepEqual(await snap(),before)
  await page.locator('#mirrorToggle').click()
  assert.ok(await page.evaluate(()=>!lab.mirror.active&&!lab.mirror.drive&&calls.length===0))
}

async function overlays(page,click){
  const net=page.locator('#mirrorNet'),center=page.locator('#mirrorCenter')
  const visible=el=>el.evaluate(node=>getComputedStyle(node).visibility==='visible'&&node.getBBox().width>0)
  const outline=page.locator('#mirrorFeed path').first()
  assert.ok(await visible(center)&&await visible(outline))
  const pathBefore=await outline.getAttribute('d')
  await click('mirrorOutline')
  assert.equal(await visible(center),false)
  assert.equal(await visible(outline),false)
  await click('mirrorOutline')
  assert.ok(await visible(center)&&await visible(outline))
  assert.equal(await outline.getAttribute('d'),pathBefore)
  assert.equal(await visible(net),false)
  await click('mirrorMesh')
  assert.ok(await visible(net))
  const path=await net.getAttribute('d')
  assert.equal(path.match(/M/g).length,62)
  assert.ok(!/NaN|Infinity/.test(path))
  await click('mirrorMesh')
  assert.equal(await visible(net),false)
  await click('mirrorMesh')
  assert.ok(await visible(net))
  assert.equal(await net.getAttribute('d'),path)
  await click('mirrorMesh')
}

try{
  const variants=[['web',url,1290,854],['offline',pathToFileURL(resolve('EyeSeeYou.html')),390,844]]
  for(const [name,target,width,height] of variants){
    const page=await browser.newPage({permissions:['camera'],viewport:{width,height},offline:name==='offline',hasTouch:name==='offline'})
    const errors=[]
    page.setDefaultTimeout(10500)
    page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,200))})
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
    page.on('request',req=>{
      const u=new URL(req.url())
      if(u.protocol.startsWith('http')&&u.origin!==url.origin)errors.push(u.origin)
    })
    await page.addInitScript(()=>{
      const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      window.calls=[]
      navigator.mediaDevices.getUserMedia=async c=>{
        calls.push(c);window.testStream=await gum(c)
        return testStream
      }
    })
    await page.goto(target.href+'?lab=mirror')
    await page.waitForFunction(()=>window.lab?.mirror)
    const click=k=>page.locator('#'+k).click()
    const snap=()=>page.evaluate(()=>{
      const a=lab.face.geometry.attributes.position
      const tongue=lab.oral.tongue.mesh.geometry.attributes.position
      let tip=-Infinity
      for(let i=0;i<tongue.count;i++)tip=Math.max(tip,tongue.getZ(i))
      return {p:[520,523,...lab.rig.cornerIds].map(i=>a.getY(i)),config:JSON.stringify(lab.c),
        lipY:a.getY(36629),lipZ:a.getZ(36629),chinY:a.getY(46008),tip}
    })
    const before=await snap()
    assert.equal(await page.evaluate(()=>calls.length),0)
    await page.screenshot({path:'dist/etude13/'+name+'-ready.png'})
    await studyControls(page,target,snap,before)
    await click('mirrorStart')
    try{
      await page.waitForFunction(()=>document.querySelector('#mirrorStatus').textContent.startsWith('Suivi actif'))
    }catch(error){
      console.log(await page.locator('#mirrorStatus').textContent())
      throw error
    }
    const stats=await page.evaluate(async()=>{
      const v=lab.face.geometry.attributes.position,start=performance.now(),gaps=[]
      let last=null
      while(performance.now()-start<2500){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        if(lab.mirror.pose!==last){
          last=lab.mirror.pose
          gaps.push(v.getY(520)-v.getY(523))
        }
      }
      return {calls,delta:Math.max(...gaps)-Math.min(...gaps),frames:gaps.length,source:lab.handles.source,
        hasContour:!!document.querySelector('#mirrorPreview path').getAttribute('d')}
    })
    console.log(name,JSON.stringify(stats))
    assert.ok(stats.calls.length===1&&stats.calls[0].audio===false&&stats.delta>.05&&stats.frames>5&&stats.source==='mirror'&&stats.hasContour)
    assert.equal((await snap()).config,before.config)
    if(process.argv.includes('--preview'))await page.screenshot({path:'dist/etude13/'+name+'-test.png'})
    await click('mirrorHold')
    assert.ok(await page.evaluate(()=>document.querySelector('#mirrorHold').getAttribute('aria-pressed')==='true'))
    const held=await page.evaluate(()=>JSON.stringify(lab.mirror.drive))
    assert.equal(await page.locator('#mirrorDemo').isVisible(),false)
    await overlays(page,click)
    for(const id of ['mirrorLip','mirrorChin','mirrorNose']){
      assert.match(await page.locator('#'+id).textContent(),/^[+–−-]?\d/)
    }
    assert.ok(JSON.parse(held).eyes)
    const checkClay=async(eyes,brows)=>{
      const state=await page.evaluate(()=>{
        const strands=lab.hairs.getObjectByName('Sourcils')
        return {eyes:lab.rig.eyes.map(e=>e.mesh.material===e.nova),
          visible:lab.hairs.visible&&strands.visible,brows:strands.material.vertexColors}
      })
      assert.deepEqual(state,{eyes:[eyes,eyes],visible:true,brows})
      for(const [id,on] of [['mirrorBrows',brows],['mirrorIris',eyes],['clayEyes',eyes],['clayBrows',brows]])
        assert.equal(await page.getAttribute('#'+id,'aria-pressed'),String(on))
    }
    await checkClay(false,false)
    await click('mirrorBrows')
    await checkClay(false,true)
    await click('mirrorIris')
    await checkClay(true,true)
    await click('clayBrows')
    await checkClay(true,false)
    await click('clayEyes')
    await checkClay(false,false)
    assert.equal(await page.evaluate(()=>JSON.stringify(lab.mirror.drive)),held)
    await click('mirrorHold')
    await click('mirrorMesh')
    await page.waitForFunction(()=>document.querySelector('#mirrorNet').getBBox().width>0)
    await click('mirrorMesh')
    assert.equal(await page.locator('#mirrorTongue').getAttribute('aria-pressed'),'false')
    await click('mirrorTongue')
    assert.ok(await page.locator('#mirrorTongueRow').isVisible())
    await page.evaluate(()=>{window.lastTonguePose=lab.mirror.pose})
    await page.waitForFunction(()=>lab.mirror.pose!==lastTonguePose&&Number.isFinite(lab.mirror.pose.tongueOut))
    await page.locator('[data-zone=eyes]').click()
    assert.ok(await page.evaluate(()=>lab.head.rotation.y===0&&lab.controls.target.y>0&&!!lab.mirror.drive.eyes))
    await page.locator('[data-zone=lips]').click()
    await page.waitForFunction(()=>document.querySelector('#mirrorFeed').style.transform.includes('scale'))
    assert.ok(await page.evaluate(()=>!lab.mirror.drive.eyes))
    assert.ok((await page.locator('#mirrorOut').textContent()).endsWith('%'))
    await click('mirrorTongue')
    assert.ok(await page.evaluate(()=>lab.mirror.pose.tongueOut===0&&document.querySelector('#mirrorTongueRow').hidden))
    for(const key of ['chin','center','sustain']){
      const slider=page.locator('#mirror-'+key),value=await slider.inputValue()
      await slider.fill('0')
      assert.equal(await slider.inputValue(),'0')
      await slider.fill(value)
    }
    await page.locator('#mirrorTests summary').click()
    await page.locator('#mirrorSequence').getByRole('button',{name:'Joues',exact:true}).click()
    assert.ok((await page.locator('#mirrorPrompt').textContent()).includes('gonfle'))
    await page.locator('#mirrorTests summary').click()
    await page.locator('[data-view="87"]').click()
    assert.ok(await page.evaluate(()=>Math.abs(lab.controls.object.position.x)>100&&lab.controls.target.y< -50))
    await click('mirrorZoom')
    assert.ok(await page.evaluate(()=>lab.controls.target.y> -40))
    await click('mirrorOutline')
    assert.equal(await page.locator('#mirrorCenter').getAttribute('visibility'),'hidden')
    await click('mirrorCal')
    await page.waitForFunction(()=>document.querySelector('#mirrorStatus').textContent.startsWith('Suivi actif'))
    assert.ok(await page.evaluate(()=>getComputedStyle(document.querySelector('#mirrorFeed path')).visibility==='hidden'))
    await click('mirrorStart')
    assert.deepEqual(await snap(),before)
    assert.ok(await page.evaluate(()=>!lab.mirror.drive&&lab.head.position.length()===0&&lab.head.quaternion.w===1&&!document.querySelector('#mirrorPreview path').hasAttribute('d')))
    assert.ok(await page.evaluate(()=>!lab.mirror.active&&lab.handles.source==='manual'&&testStream.getTracks().every(t=>t.readyState==='ended')))
    assert.ok(await page.evaluate(()=>!document.querySelector('#mirrorNet').hasAttribute('d')&&
      document.querySelector('#mirrorFeed canvas').width===1&&!document.querySelector('#mirrorDemo').hidden))
    await click('leaveMirror')
    await click('rigToggle')
    assert.ok(await page.evaluate(()=>lab.handles.active))
    await click('mirrorToggle')
    assert.ok(await page.evaluate(()=>!lab.handles.active&&!lab.mirror.active&&calls.length===1))
    await click('mirrorStart')
    await page.waitForFunction(()=>lab.handles.source==='mirror')
    await page.keyboard.press('Escape')
    assert.ok(await page.evaluate(()=>!lab.mirror.active&&testStream.getTracks().every(t=>t.readyState==='ended')))
    await click('mirrorToggle')
    await page.locator('[data-pose=langue]').click()
    await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Refus','NotAllowedError')}})
    await click('mirrorStart')
    assert.ok(await page.evaluate(()=>!lab.mirror.active&&lab.handles.source==='manual'&&document.querySelector('#mirrorStatus').textContent.includes('refusé')))
    assert.deepEqual(await snap(),before)
    await page.goto(target.href+'?lab=held')
    await page.waitForFunction(()=>window.lab?.smilePhase>.01)
    assert.equal(await page.locator('#choice-smileStyle').inputValue(),'held')
    assert.equal(await page.evaluate(()=>lab.c.mode),'clay')
    await click('smileManual')
    await page.locator('#lipDynamics summary').click()
    await page.fill('#num-rollLower','0.45')
    await page.press('#num-rollLower','Enter')
    assert.equal(await page.evaluate(()=>lab.c.rollLower),.45)
    await page.reload()
    await page.waitForFunction(()=>window.lab)
    assert.equal(await page.evaluate(()=>lab.c.rollLower),.45)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
