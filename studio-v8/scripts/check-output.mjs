// node scripts/check-output.mjs [http://127.0.0.1:5186/]
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const targets=[pathToFileURL(resolve('EyeSeeYou.html'))]
if(process.argv[2]){
  const local=new URL(process.argv[2])
  assert.equal(local.protocol,'http:')
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(local.hostname))
  targets.push(local)
}
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const url of targets){
    const context=await browser.newContext({viewport:{width:1080,height:720},permissions:[],offline:url.protocol==='file:'})
    context.setDefaultTimeout(15000)
    const errors=[]
    context.on('page',p=>{
      p.on('pageerror',err=>errors.push(err.message))
      p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text())})
    })
    const page=await context.newPage()
    url.search='?profile=Nova&lab=smile&view=foldsAngle'
    await page.goto(url.href)
    await page.waitForFunction(()=>window.lab)
    const click=key=>page.locator('#'+key).click()
    await click('files')
    // Keep a test-only reference so both surfaces can be read in one
    // synchronous operation during animation, without racing the next draw.
    await page.evaluate(()=>{
      const open=window.open
      window.open=(...args)=>window.outputProbe=open.call(window,...args)
    })
    async function launch(){
      const fresh=context.waitForEvent('page')
      await click('cleanOutput')
      const child=await fresh
      await child.waitForSelector('canvas')
      assert.equal(child.url(),'about:blank')
      assert.ok(await child.evaluate(()=>!window.opener&&document.body.children.length===1&&
        document.body.firstElementChild.tagName==='CANVAS'&&getComputedStyle(document.querySelector('canvas')).objectFit==='contain'))
      assert.ok(await page.locator('#config').isHidden())
      return child
    }
    const compare=()=>page.evaluate(()=>{
      const source=lab.canvas,screen=outputProbe.document.querySelector('canvas')
      const {width:w,height:h}=source
      if(screen.width!==w||screen.height!==h)throw Error('Dimension incorrecte')
      const check=document.createElement('canvas')
      check.width=w;check.height=h
      const ctx=check.getContext('2d',{alpha:false})
      ctx.fillStyle='#000'
      ctx.fillRect(0,0,w,h)
      ctx.drawImage(source,0,0)
      const reference=ctx.getImageData(0,0,w,h).data
      const output=screen.getContext('2d').getImageData(0,0,w,h).data
      let peak=0,light=0,hash=1
      for(let i=0;i<output.length;i++){
        peak=Math.max(peak,Math.abs(output[i]-reference[i]))
        if(i%4===0)light+=output[i]
        hash=Math.imul(hash^output[i],16777619)
      }
      if(peak>1||light<w*h)throw Error('Image vide ou différente, écart maximal '+peak)
      return {phase:lab.smilePhase,hash}
    })
    const child=await launch()
    await compare()
    await child.setViewportSize({width:540,height:900})
    // Tall window, horizontal black bars above and below the source.
    const still=await sharp(await child.screenshot()).removeAlpha().raw().toBuffer()
    assert.ok(still.subarray(0,540*60*3).every(x=>x===0))
    assert.ok(still.some(x=>x>50))
    await page.setViewportSize({width:1190,height:740})
    await page.waitForFunction(()=>lab.canvas.height===document.querySelector('main').clientHeight)
    await compare()
    await click('smilePlay')
    await page.waitForFunction(()=>lab.smilePhase>.07)
    const a=await compare()
    await page.waitForFunction(t=>lab.smilePhase>t+.15,a.phase)
    const b=await compare()
    assert.notEqual(a.hash,b.hash)
    await click('smilePlay')
    await compare()
    await child.close()
    await click('files')
    assert.match(await page.locator('#cleanOutput').innerText(),/Ouvrir/)
    const other=await launch()
    await click('files')
    const close=other.waitForEvent('close')
    await click('cleanOutput')
    await close
    assert.match(await page.locator('#cleanOutput').innerText(),/Ouvrir/)
    await page.evaluate(()=>{window.open=()=>null})
    await click('cleanOutput')
    assert.match(await page.locator('#fileStatus').innerText(),/fenêtres surgissantes/)
    assert.equal(context.pages().length,1)
    assert.deepEqual(errors,[])
    console.log(url.protocol,'Sortie directe, pixels du sourire, redimensionnement, fermeture et blocage vérifiés')
    await context.close()
  }
}finally{await browser.close()}
