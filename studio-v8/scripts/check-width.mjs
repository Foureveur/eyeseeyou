// npm run build && node scripts/check-width.mjs
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {defaults} from '../src/rig.js'

const url=new URL('../EyeSeeYou.html?lab=relief&zone=largeur&material=clay',import.meta.url).href
const controls=['templeInset','faceOval']
const errors=[]
await mkdir('dist/etude15',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:840}
    const page=await browser.newPage({offline:true,viewport,hasTouch:mobile,isMobile:mobile})
    page.on('pageerror',e=>errors.push(String(e)))
    await page.goto(url+'&profile=Nova')
    await page.waitForFunction(()=>window.lab)
    const read=()=>page.evaluate(()=>{
      const {face,c,controls}=lab
      const p=face.geometry.attributes.position
      // Check the whole drawn head, not just the value on the slider.
      const hash=new Uint32Array(p.array.buffer,p.array.byteOffset,p.array.length)
        .reduce((h,n)=>Math.imul(h^n,16777619),2166136261)
      return {
        shape:{hash,ear:p.getX(3890),rim:p.getZ(2323)},
        values:[c.templeInset,c.faceOval,c.sideTurn],mode:c.mode,motion:c.motion,
        camera:[...controls.object.position,...controls.target,controls.object.fov],
        saved:localStorage.getItem('eyeseeyou-v6.personnage.1')
      }
    })
    const initial=await read()
    await page.screenshot({path:'dist/etude15/largeur-'+viewport.width+'.png'})
    assert.equal(initial.mode,'clay')
    assert.equal(initial.motion,false)
    assert.deepEqual(initial.values,[defaults.templeInset,defaults.faceOval,defaults.sideTurn])
    assert.equal(initial.camera[0],0)
    for(const key of controls){
      const range=page.locator('#range-'+key)
      assert.ok(await range.isVisible(),key)
      assert.equal(Number(await range.inputValue()),defaults[key])
      assert.equal(await range.getAttribute('min'),'0')
      assert.equal(await range.getAttribute('max'),'1.35')
    }
    const input=page.locator('#num-templeInset')
    await input.fill('1.58')
    await input.press('Enter')
    await page.reload()
    await page.waitForFunction(()=>window.lab)
    const current=await read()
    assert.deepEqual(current.values,[1.58,defaults.faceOval,defaults.sideTurn])
    assert.equal(JSON.parse(current.saved).values.templeInset,1.58)
    assert.equal(await input.inputValue(),'1.58')
    assert.equal(await page.locator('#range-templeInset').inputValue(),'1.35')
    assert.ok(current.shape.ear<initial.shape.ear)
    assert.deepEqual(await page.evaluate(()=>{
      const selectors=['#controls','.side-preview','#num-templeInset','#num-faceOval','#beforeInset','#beforeTurn']
      return selectors.filter(sel=>{
        const el=document.querySelector(sel),box=el.getBoundingClientRect()
        return box.left<0||box.right>innerWidth+1||el.scrollWidth>el.clientWidth+1
      })
    }),[],'Débordement horizontal')
    for(const [buttonId,version,turn] of [['beforeInset','14',defaults.sideTurn],['beforeTurn','13.3',0]]){
      const button=page.locator('#'+buttonId)
      assert.equal(await button.textContent(),'Étude '+version)
      // Independent pose with exactly the controls that the preview should suppress.
      await page.evaluate(sideTurn=>lab.refresh({orbitalWall:0,canthusWrap:0,canthusTilt:0,templeInset:0,faceOval:0,sideTurn}),turn)
      const {shape}=await read()
      assert.ok(shape.ear>current.shape.ear+1)
      if(!turn)assert.ok(shape.rim>current.shape.rim+1)
      await page.evaluate(([templeInset,faceOval,sideTurn,orbitalWall,canthusWrap,canthusTilt])=>
        lab.refresh({templeInset,faceOval,sideTurn,orbitalWall,canthusWrap,canthusTilt}),
        [...current.values,defaults.orbitalWall,defaults.canthusWrap,defaults.canthusTilt])
      const check=async held=>{
        assert.equal(await button.getAttribute('aria-pressed'),String(held))
        assert.deepEqual(await read(),held?{...current,shape}:current)
      }
      await button.scrollIntoViewIfNeeded()
      if(mobile){
        // A tap may finish before Playwright can inspect the pressed state.
        await button.evaluate(el=>{
          const states=[]
          const observer=new MutationObserver(changes=>states.push(...changes.map(change=>change.oldValue)))
          observer.observe(el,{attributeFilter:['aria-pressed'],attributeOldValue:true})
          el.stopProbe=()=>{observer.disconnect();return states}
        })
        await button.tap()
        assert.deepEqual(await button.evaluate(el=>el.stopProbe()),['false','true'])
      }else{
        await button.hover()
        await page.mouse.down()
        await check(true)
        await page.mouse.move(50,50)
        await page.mouse.up()
      }
      await check(false)
      await button.focus()
      await page.keyboard.down('Space')
      await check(true)
      await page.keyboard.up('Space')
      await check(false)
    }
    await page.close()
    console.log(viewport.width+' px · comparaison 14 et 13.3, pose restaurée, saisie hors plage conservée')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
