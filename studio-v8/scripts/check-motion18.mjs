// node scripts/check-motion18.mjs · standalone build, no network or webcam
import {chromium} from 'playwright'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const base=new URL('../EyeSeeYou.html',import.meta.url)
const {neck}=JSON.parse(readFileSync('assets/head.json','utf8'))
mkdirSync('dist/etude18',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:940}
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,offline:true,permissions:[]})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>{throw Error('Caméra interdite')}})
    const open=async query=>{
      await page.goto(new URL('?'+query,base).href)
      await page.waitForFunction(()=>window.lab?.head)
    }
    const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const collar=async()=>{
      await paint()
      return page.evaluate(ids=>{
        const {head,face,rig}=lab,p=face.geometry.attributes.position
        const world=head.position.clone()
        return Array.from(rig.sub.refine(ids),id=>world.fromBufferAttribute(p,id).applyMatrix4(head.matrix).toArray())
      },neck)
    }
    const distance=(a,b)=>Math.max(...a.map((v,i)=>Math.hypot(...v.map((x,j)=>x-b[i][j]))))
    const button=(section,label)=>page.locator('h3').filter({hasText:section}).locator('+ .poses').getByText(label,{exact:true})
    const click=async locator=>mobile?locator.tap():locator.click()
    await open('lab=relief&zone=cou')
    const choice=page.locator('#choice-neckMode')
    assert.equal(await choice.inputValue(),'fixed')
    const turn=await collar()
    assert.equal(turn.length,200)
    assert.ok(Math.abs(await page.evaluate(()=>lab.head.rotation.y*180/Math.PI)-28)<.01)
    await click(button('Tête et cou','Face'))
    const front=await collar()
    assert.ok(distance(front,turn)<.0001)
    await choice.selectOption('rigid')
    await click(button('Tête et cou','Gauche'))
    assert.ok(distance(front,await collar())>5)
    await choice.selectOption('fixed')
    assert.ok(distance(front,await collar())<.0001)
    await click(button('Tête et cou','Incliner'))
    assert.ok(distance(front,await collar())<.0001)
    await open('lab=mirror')
    const toggle=page.locator('#mirrorNeck')
    await toggle.waitFor()
    for(const state of ['true','false','true']){
      assert.equal(await toggle.getAttribute('aria-pressed'),state)
      assert.equal(await page.evaluate(()=>lab.c.neckMode),state==='true'?'fixed':'rigid')
      await click(toggle)
    }
    await open('lab=relief&zone=joues')
    for(const [label,l,r] of [['Gauche',1,0],['Les deux',1,1],['Droite',0,1],['Relâcher',0,0]]){
      await click(button('Gonflement des joues',label))
      assert.deepEqual(await page.evaluate(()=>[lab.c.puffL,lab.c.puffR]),[l,r])
    }
    await open('lab=relief&zone=morsure')
    assert.equal(await page.evaluate(()=>lab.c.lipBite),1)
    await page.locator('#range-lipBite').fill('0.4')
    assert.equal(await page.evaluate(()=>lab.c.lipBite),.4)
    await open('lab=relief&zone=arcades&view=profil')
    assert.equal(+await page.locator('#num-glabellaProjection').inputValue(),4.5)
    console.log(viewport.width,'cou · 200 points fixes, mode rigide, miroir, joues, morsure, profil')
    if(mobile){
      await open('profile=Nova')
      const url=await page.evaluate(()=>{
        lab.refresh({mode:'skin',motion:false,blink:0,headYaw:0,headRoll:0,lipBite:0})
        lab.controls.object.position.set(0,0,750).add(lab.controls.target)
        lab.controls.update()
        lab.draw()
        return lab.canvas.toDataURL('image/png')
      })
      await open('lab=portrait')
      await page.locator('#portraitFile').setInputFiles({name:'Nova.png',mimeType:'image/png',buffer:Buffer.from(url.split(',')[1],'base64')})
      await page.waitForFunction(()=>!document.getElementById('portraitApply').disabled||
        document.getElementById('portraitStatus').dataset.kind==='error')
      assert.ok(await page.locator('#portraitApply').isEnabled(),await page.locator('#portraitStatus').textContent())
      await paint()
      await page.screenshot({path:'dist/etude18/Portrait-mobile.png'})
      assert.ok(await page.locator('#portraitDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await click(page.locator('#portraitCancel'))
      console.log('Portrait · Nova détectée hors ligne à 390 px')
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
