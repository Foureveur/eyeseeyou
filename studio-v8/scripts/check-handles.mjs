// node scripts/check-handles.mjs [http://127.0.0.1:5189/]
// Real input for the gestures. Only the external-source handoff is simulated.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {surface} from '../src/subdivide.js'
import {oralBorder} from '../src/lining.js'

const targets=[pathToFileURL(resolve('EyeSeeYou.html'))]
if(process.argv[2]&&process.argv[2]!=='--file'){
  const url=new URL(process.argv[2])
  assert.ok(['http:','https:'].includes(url.protocol)&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))
  targets.push(url)
}
const ring=oralBorder(surface(JSON.parse(readFileSync('assets/head.json'))).tri)
const landmarks={Left:ring[116],Right:ring[52]}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y})
const paint=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))

// Compare the projected coordinates of the actual oral edge to the DOM,
// independently of how the drag solver implements its inverse projection.
async function state(page){
  return page.evaluate(landmarks=>{
    const {face,canvas,controls,c,rig}=lab
    const camera=controls.object,bounds=canvas.getBoundingClientRect()
    const result={
      mode:c.mode,motion:c.motion,eyes:rig.eyes.map(e=>e.mesh.position.toArray()),
      view:[...camera.position.toArray(),...camera.quaternion.toArray(),...controls.target.toArray(),camera.fov]
    }
    for(const [side,v] of Object.entries(landmarks)){
      const handle=document.getElementById('corner'+side)
      const r=handle.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
      const p=camera.position.clone().fromBufferAttribute(face.geometry.attributes.position,v)
      const vertex=face.localToWorld(p).project(camera)
      result[side]={x,y,hit:handle.contains(document.elementFromPoint(x,y)),
        projected:{x:bounds.left+bounds.width*(1+vertex.x)/2,y:bounds.top+bounds.height*(1-vertex.y)/2}}
    }
    return result
  },landmarks)
}

// Keep a copy of the indexed surface in the page to measure motion without
// moving a full mesh through the automation connection on every pointer event.
async function reference(page){
  return page.evaluateHandle(()=>{
    const geo=lab.face.geometry,p=geo.attributes.position.array.slice()
    const cheeks=[[],[]]
    for(const v of new Set(geo.index.array)){
      const i=v*3,x=Math.abs(p[i]),y=p[i+1]
      if(x>=25&&x<=42&&y>=-46&&y<=-30&&p[i+2]>=7)cheeks[+(p[i]>0)].push(i)
    }
    if(cheeks.some(ids=>ids.length<20))throw Error('Échantillon de joue insuffisant')
    return {p,cheeks}
  })
}
async function movement(base){
  return base.evaluate(({p,cheeks})=>{
    const a=lab.face.geometry.attributes.position.array
    return cheeks.map(ids=>{
      let mean=0,dy=0
      for(const i of ids){
        mean+=Math.hypot(a[i]-p[i],a[i+1]-p[i+1],a[i+2]-p[i+2])
        dy+=a[i+1]-p[i+1]
      }
      return {mean:mean/ids.length,dy:dy/ids.length}
    })
  })
}

async function assertRest(base,id){
  const max=await base.evaluate(({p})=>{
    const a=lab.face.geometry.attributes.position.array
    let peak=0
    for(let i=0;i<p.length;i++)peak=Math.max(peak,Math.abs(a[i]-p[i]))
    return peak
  })
  assert.ok(max<.001,id+' déplacement résiduel · '+max+' mm')
}

async function check(browser,target,phone){
  const offline=target.protocol==='file:'
  const id=(offline?'file':'server')+' · '+(phone?'touch':'mouse')
  const viewport=phone?{width:390,height:844}:{width:1360,height:960}
  const page=await browser.newPage({viewport,offline,isMobile:phone,hasTouch:phone,permissions:[]})
  const errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const click=async selector=>{
    const button=page.locator(selector)
    if(phone)await button.tap()
    else await button.click()
    await paint(page)
  }
  const pressed=async(sel,on)=>assert.equal(await page.getAttribute(sel,'aria-pressed'),String(on),id+' '+sel)
  // Playwright's touchscreen wrapper only exposes a tap. Send genuine Chromium
  // touch sequences so touch-action, pointer capture and cancellation are exercised.
  const touch=phone?await page.context().newCDPSession(page):null
  const send=(type,x,y)=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1}]
  })
  let worst=0
  async function drag(side,dx,dy,cancel=false){
    const before=await state(page),p=before[side]
    assert.ok(p.hit,id+' poignée masquée '+side)
    assert.ok(distance(p,p.projected)<3,id+' ancrage initial '+side)
    const x=Math.round(p.x),y=Math.round(p.y)
    if(phone)await send('touchStart',x,y)
    else{await page.mouse.move(x,y);await page.mouse.down()}
    for(let i=1;i<=5;i++){
      const tx=x+Math.round(dx*i/5),ty=y+Math.round(dy*i/5)
      if(phone)await send('touchMove',tx,ty)
      else await page.mouse.move(tx,ty)
    }
    await paint(page)
    const during=await state(page)
    if(cancel==='source'){
      // Interrupt an uncommitted pull. Moves and release from the old
      // pointer must not reintroduce the pose after the source switch.
      assert.ok(distance(during[side],p)>3,id+' geste avant bascule')
      await page.evaluate(()=>lab.setInputSource('mirror'))
      await paint(page)
      await assertRest(base,id+' bascule miroir')
      if(phone){
        await send('touchMove',x+dx+2,y+dy-2)
        await send('touchEnd')
      }else{
        await page.mouse.move(x+dx+2,y+dy-2)
        await page.mouse.up()
      }
      await paint(page)
      await assertRest(base,id+' relâchement en miroir')
      assert.ok(await page.evaluate(()=>lab.controls.enabled),id+' capture encore active')
      assert.ok(await page.locator('#cornerRight').evaluateAll(nodes=>nodes.every(el=>
        !el.getClientRects().length||el.disabled||getComputedStyle(el).pointerEvents==='none'
      )),id+' poignée encore interactive en miroir')
      assert.ok(await page.evaluate(()=>{
        const frame={smile:.36,cheek:.15}
        lab.handles.enable()
        lab.handles.setPose({cornerLX:-4,cornerLY:5})
        lab.refresh(frame)
        const live=lab.face.geometry.attributes.position.array.slice()
        if(lab.handles.active||!document.querySelector('#rigToggle').disabled)return false
        lab.setInputSource('manual')
        lab.refresh(frame)
        const same=lab.face.geometry.attributes.position.array.every((v,i)=>v===live[i])
        lab.refresh({smile:0,cheek:0})
        return same
      }),id+' pose active pendant le pilotage externe')
      await paint(page)
      if(await page.getAttribute('#rigToggle','aria-pressed')!=='true')await click('#rigToggle')
      await pressed('#rigToggle',true)
      await assertRest(base,id+' retour au rig')
      return
    }
    if(cancel){
      if(phone)await send('touchCancel')
      else await page.keyboard.press('Escape')
    }
    if(!phone)await page.mouse.up()
    else if(!cancel)await send('touchEnd')
    await paint(page)
    const after=await state(page)
    for(const frame of [during,after]){
      assert.deepEqual(frame.view,before.view,id+' rotation parasite')
      assert.deepEqual(frame.eyes,before.eyes,id+' déplacement des globes')
      assert.equal(frame.mode,'clay',id)
      const actual=frame[side]
      const error=distance(delta(actual,p),cancel&&frame===after?{x:0,y:0}:{x:dx,y:dy})
      const projection=distance(actual,actual.projected)
      worst=Math.max(worst,error,projection)
      assert.ok(error<3,id+' déplacement '+side+' · erreur '+error.toFixed(2)+' px')
      assert.ok(projection<3,id+' désaccord surface/poignée '+side+' · '+projection.toFixed(2)+' px')
    }
    return after
  }

  await page.goto(new URL('?lab=rig&profile=Nova',target).href)
  await page.waitForFunction(()=>window.lab?.face.visible)
  await page.locator('#cornerLeft').waitFor({state:'visible'})
  await paint(page)
  await pressed('#rigToggle',true)
  await pressed('#rigMirror',false)
  const initial=await state(page),base=await reference(page)
  assert.equal(initial.mode,'clay')
  assert.equal(initial.motion,false)
  assert.ok(initial.Left.hit&&initial.Right.hit,id+' accès au repos')
  const scale=(initial.Right.x-initial.Left.x)/41.72
  const dx=Math.round(3*scale),dy=Math.round(4.5*scale)
  const before=await page.evaluate(()=>JSON.stringify(lab.c))
  const one=await drag('Left',-dx,-dy)
  assert.equal(await page.evaluate(()=>JSON.stringify(lab.c)),before,id+' réglages modifiés')
  assert.ok(distance(one.Right,initial.Right)<1,id+' autre commissure entraînée')
  const [active,passive]=await movement(base)
  assert.ok(active.mean>.05&&active.dy>.02,id+' joue immobile ou inversée')
  assert.ok(passive.mean<.15*active.mean,id+' traction parasite de la joue opposée')
  if(!phone){
    await page.locator('#cornerLeft').dblclick()
    await paint(page)
    assert.ok(distance((await state(page)).Left,initial.Left)<1,id+' double-clic')
  }else await click('#rigReset')
  await drag('Right',dx,-dy,true)
  assert.ok((await movement(base)).every(m=>m.mean<.001),id+' retour après annulation')
  await drag('Right',dx,-dy,'source')
  await click('#rigMirror')
  await pressed('#rigMirror',true)
  const both=await drag('Right',dx,-dy)
  assert.ok(distance(delta(both.Left,initial.Left),{x:-dx,y:-dy})<3,id+' miroir')
  assert.ok((await movement(base)).every(m=>m.dy>.02),id+' joues en miroir')
  await click('#rigReset')
  assert.ok((await movement(base)).every(m=>m.mean<.001),id+' remise à zéro')
  await click('#rigMirror')
  await pressed('#rigMirror',false)
  await click('[data-view="34"]')
  const angle=await state(page)
  assert.ok(Math.abs(angle.view[0]-initial.view[0])>20,id+' vue de trois quarts')
  const unit=(angle.Right.x-angle.Left.x)/41.72
  await drag('Right',Math.round(2*unit),-Math.round(4*unit))
  await click('#rigToggle')
  await assertRest(base,id+' fermeture des poignées')
  await pressed('#rigToggle',false)
  for(const side of ['Left','Right'])assert.ok(!await page.locator('#corner'+side).isVisible(),id+' fermeture')
  assert.ok(await page.evaluate(()=>lab.controls.enabled),id+' caméra bloquée')
  assert.equal(await page.evaluate(()=>lab.renderer.getContext().getError()),0,id)
  assert.deepEqual(errors,[],id)
  console.log(id,'· erreur max',worst.toFixed(2),'px · déplacement moyen de la joue',active.mean.toFixed(3),'mm')
  await base.dispose()
  await page.close()
}

const browser=await chromium.launch({channel:'chrome'})
try{
  for(const target of targets)for(const phone of [false,true])await check(browser,target,phone)
}finally{await browser.close()}
