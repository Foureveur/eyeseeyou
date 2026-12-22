// node scripts/check-lips.mjs [http://127.0.0.1:5189/]
// Exercise the controls with real pointer events, then measure the oral rim in mm.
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
const landmarks={
  lipUpper:ring[0],lipLower:ring[84],lipUpperL:ring[150],lipUpperR:ring[18],
  lipLowerL:ring[92],lipLowerR:ring[76],cornerL:ring[116],cornerR:ring[52],
  innerUpperL:ring[136],innerLowerL:ring[96]
}
const thirds=['lipUpperL','lipUpperR','lipLowerL','lipLowerR']
const paint=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))

async function state(page){
  return page.evaluate(ids=>{
    const {controls,canvas,face,handles,rig,c}=lab
    const cam=controls.object,attr=face.geometry.attributes.position
    const rim=Object.fromEntries(Object.entries(ids).map(([k,i])=>[k,[attr.getX(i),attr.getY(i),attr.getZ(i)]]))
    const p=face.localToWorld(cam.position.clone().fromBufferAttribute(attr,ids.lipUpper))
    const q=p.clone()
    q.y++
    const scale=(q.project(cam).y-p.project(cam).y)*canvas.clientHeight/2
    return {rim,scale,pose:handles.values,mode:c.mode,motion:c.motion,active:handles.active,
      eyes:rig.eyes.map(e=>e.mesh.position.toArray()),
      view:[...cam.position.toArray(),...cam.quaternion.toArray(),...controls.target.toArray(),cam.fov]}
  },landmarks)
}
async function check(browser,target,phone){
  const offline=target.protocol==='file:'
  const id=(offline?'file':'server')+' · '+(phone?'touch':'mouse')
  const viewport=phone?{width:390,height:844}:{width:1360,height:960}
  const page=await browser.newPage({viewport,offline,isMobile:phone,hasTouch:phone,permissions:[]})
  const errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const button=name=>page.locator('#'+name)
  const click=async name=>{
    if(phone)await button(name).tap()
    else await button(name).click()
    await paint(page)
  }
  const visible=async(names,on)=>{
    for(const name of names)assert.equal(await button(name).isVisible(),on,id+' visibilité '+name)
  }
  // Chromium turns these touch streams into trusted pointer events on mobile.
  const touch=phone?await page.context().newCDPSession(page):null
  const send=(type,x,y)=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]
  })
  async function drag(name,mm,interrupt=false,depth=false){
    const before=await state(page)
    const {x,y,hit}=await button(name).evaluate(el=>{
      const r=el.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
      return {x,y,hit:el.contains(document.elementFromPoint(x,y))}
    })
    assert.ok(hit,id+' prise inaccessible '+name+' à '+x+', '+y)
    if(phone)await send('touchStart',x,y)
    else{await page.mouse.move(x,y);await page.mouse.down()}
    const dy=-Math.round(mm*before.scale)
    for(let i=1;i<=5;i++){
      const amount=Math.round(dy*i/5)
      const tx=depth?x+amount:x,ty=depth?y:y+amount
      if(phone)await send('touchMove',tx,ty)
      else await page.mouse.move(tx,ty)
    }
    await paint(page)
    const held=await state(page)
    assert.notDeepEqual(held.pose,before.pose,id+' geste sans réponse '+name)
    assert.deepEqual(held.view,before.view,id+' rotation parasite '+name)
    assert.deepEqual(held.eyes,before.eyes,id+' déplacement des globes '+name)
    assert.equal(held.mode,'clay',id)
    assert.equal(held.motion,false,id)
    if(interrupt){
      await page.evaluate(()=>lab.setInputSource('mirror'))
      await paint(page)
      await rest('interruption')
      if(phone)await send('touchMove',x,y+dy-3)
      else await page.mouse.move(x,y+dy-3)
    }
    if(phone)await send('touchEnd')
    else await page.mouse.up()
    await paint(page)
    const after=await state(page)
    if(!interrupt){
      assert.deepEqual(after.pose,held.pose,id+' perte de la pose '+name)
      assert.deepEqual(after.view,before.view,id+' caméra déplacée '+name)
    }
    assert.ok(await page.evaluate(()=>lab.controls.enabled),id+' caméra bloquée après '+name)
    return after
  }

  await page.goto(new URL('?lab=rig&profile=Nova',target).href)
  await page.waitForFunction(()=>window.lab?.face.visible)
  await button('lipUpper').waitFor({state:'visible'})
  await paint(page)
  const initial=await state(page)
  const base=await page.evaluateHandle(()=>lab.face.geometry.attributes.position.array.slice())
  const rest=async label=>{
    const peak=await base.evaluate(p=>{
      const a=lab.face.geometry.attributes.position.array
      let max=0
      for(let i=0;i<p.length;i++)max=Math.max(max,Math.abs(a[i]-p[i]))
      return max
    })
    assert.ok(peak<.001,id+' déplacement résiduel après '+label+' · '+peak+' mm')
    assert.deepEqual((await state(page)).pose,initial.pose,id+' commande résiduelle après '+label)
  }
  const reset=async()=>{await click('rigReset');await rest('reset')}
  const move=(frame,key,axis=1)=>frame.rim[key][axis]-initial.rim[key][axis]
  const limits=(value,lo,hi,label)=>assert.ok(value>=lo&&value<=hi,id+' '+label+' · '+value)
  assert.ok(initial.active&&initial.mode==='clay'&&!initial.motion,id+' mode initial')
  await visible(['lipUpper','lipLower','tiltLeft','rigDetail'],true)
  await visible(thirds,false)
  const upper=await drag('lipUpper',3)
  limits(upper.pose.lipUpperY,1,4,'commande supérieure')
  assert.equal(upper.pose.lipLowerY,0,id+' commande inférieure couplée')
  assert.ok(move(upper,'lipUpper')>.5,id+' lèvre supérieure immobile')
  const lower=await drag('lipLower',-3.5)
  limits(lower.pose.lipLowerY,-5,-1,'commande inférieure')
  assert.equal(lower.pose.lipUpperY,upper.pose.lipUpperY,id+' commande supérieure effacée')
  assert.ok(move(lower,'lipLower')<-.5,id+' lèvre inférieure immobile')
  const opening=move(lower,'lipUpper')-move(lower,'lipLower')
  assert.ok(opening>2,id+' ouverture insuffisante '+opening)
  await reset()

  const tilt=await drag('tiltLeft',3)
  limits(tilt.pose.cornerLTilt,1,32,'inclinaison gauche')
  assert.equal(tilt.pose.cornerRTilt,0,id+' commande droite couplée')
  const rise=move(tilt,'cornerL')-(move(tilt,'innerUpperL')+move(tilt,'innerLowerL'))/2
  assert.ok(rise>.05,id+' commissure sans inflexion vers le haut '+rise)
  assert.ok(Math.abs(move(tilt,'cornerR'))<.05,id+' commissure droite entraînée')
  await reset()

  const slider=button('lipAdvance')
  assert.equal(Number(await slider.getAttribute('min')),0,id)
  assert.equal(Number(await slider.getAttribute('max')),5,id)
  await slider.fill('5')
  await paint(page)
  const advance=await state(page)
  assert.equal(advance.pose.lipAdvance,5,id)
  const depth=Math.min(move(advance,'lipUpper',2),move(advance,'lipLower',2))
  assert.ok(depth>1,id+' projection des lèvres '+depth)
  await reset()
  assert.equal(Number(await slider.inputValue()),0,id+' curseur après reset')

  await click('rigDetail')
  const close=await state(page)
  assert.ok(close.scale>1.1*initial.scale,id+' absence de gros plan')
  await visible(thirds,true)
  const displacements=[]
  for(const name of thirds){
    const up=name.startsWith('lipUpper'),sign=up?1:-1
    const opposite=name.slice(0,-1)+(name.endsWith('L')?'R':'L')
    const pose=await drag(name,sign*2)
    limits(sign*pose.pose[name],.5,up?2.5:3,name)
    assert.equal(pose.pose[opposite],0,id+' commande opposée '+name)
    const d=sign*move(pose,name)
    assert.ok(d>.25&&Math.abs(move(pose,opposite))<.5*d,id+' déformation locale '+name+' · '+d)
    displacements.push(d)
    await reset()
  }
  await page.locator('[data-view="87"]').click()
  await paint(page)
  for(const name of ['lipUpper','lipLower']){
    const z=await drag(name,2.4,false,true)
    limits(z.pose[name+'Z'],1.6,3,id+' projection de profil '+name)
    assert.equal(z.pose[name==='lipUpper'?'lipLowerZ':'lipUpperZ'],0)
    assert.ok(move(z,name,2)>.4,id+' bord immobile de profil')
    await reset()
  }
  await page.locator('[data-view="0"]').click()
  await paint(page)
  await drag('lipUpperL',2,true)
  await rest('relâchement en miroir')
  assert.ok(await button('rigToggle').isDisabled(),id+' verrouillage en miroir')
  await visible(['lipUpper','lipLower','tiltLeft',...thirds],false)
  await page.evaluate(()=>lab.setInputSource('manual'))
  if(!(await state(page)).active)await click('rigToggle')
  await rest('retour au mode manuel')
  await drag('lipLower',-2)
  await click('rigToggle')
  await rest('fermeture')
  assert.equal((await state(page)).active,false,id)
  await visible(['lipUpper','lipLower','tiltLeft','lipAdvance','rigDetail',...thirds],false)
  assert.equal(await page.evaluate(()=>lab.renderer.getContext().getError()),0,id)
  assert.deepEqual(errors,[],id)
  console.log(id,'· ouverture',opening.toFixed(2),'mm · inflexion',rise.toFixed(2),'mm · projection',
    depth.toFixed(2),'mm · tiers',displacements.map(x=>x.toFixed(2)).join(' / '),'mm')
  await base.dispose()
  await page.close()
}
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const target of targets)for(const phone of [false,true])await check(browser,target,phone)
}finally{await browser.close()}
