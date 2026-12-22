// npm run build && node scripts/check-canthus.mjs [http://127.0.0.1:5189/]
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {canthusDefaults} from '../src/canthus.js'

const url=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(url.protocol==='file:'||['localhost','127.0.0.1'].includes(url.hostname))
url.search='?profile=Nova&lab=relief&zone=coin'
const w=468,h=492,g=10,top=90
const width=w*3+4*g,height=top+2*(h+g)+42
const labels=[],images=[],errors=[]
const browser=await chromium.launch({channel:'chrome'})
await mkdir('dist/etude16',{recursive:true})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900}
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,offline:url.protocol==='file:'})
    page.on('pageerror',e=>errors.push(String(e)))
    await page.goto(url.href)
    await page.waitForFunction(()=>window.lab?.inspectCorner)
    await page.screenshot({path:'dist/etude16/lab-'+viewport.width+'.png'})
    const read=()=>page.evaluate(()=>{
      const {face,rig,controls,c}=lab
      const p=face.geometry.attributes.position.array
      const h=new Uint32Array(p.buffer,p.byteOffset,p.length).reduce((a,v)=>Math.imul(a^v,16777619),2166136261)
      return {h,pose:[...controls.object.position,...controls.target,c.blink,c.motion,c.mode],
        iris:rig.eyes[1].mesh.material===rig.eyes[1].nova,brows:lab.hairs.visible&&lab.hairs.getObjectByName('Sourcils').visible,
        tinted:lab.hairs.getObjectByName('Sourcils').material.vertexColors,
        saved:localStorage.getItem('eyeseeyou-v6.personnage.1')}
    })
    const initial=await read()
    assert.ok(!initial.iris&&initial.brows&&!initial.tinted)
    assert.equal(initial.pose.at(-1),'clay')
    const button=page.locator('#beforeCanthus')
    for(const [key,value] of Object.entries(canthusDefaults)){
      const range=page.locator('#range-'+key)
      assert.equal(Number(await range.inputValue()),value)
      const box=await range.boundingBox()
      assert.ok(box.x>=0&&box.x+box.width<=viewport.width+1)
    }
    await button.scrollIntoViewIfNeeded()
    if(mobile){
      await button.tap()
      assert.deepEqual(await read(),initial)
    }else{
      const views=[['Coin externe   /   18°',-18,'clay',0],['Peau   /   34°',-34,'skin',0],['Fermeture   /   18°',-18,'clay',1]]
      for(const [col,[name,yaw,mode,blink]] of views.entries()){
        const left=g+(g+w)*col
        labels.push('<text x="'+left+'" y="73" font-size="19">'+name+'</text>')
        if(col)await page.evaluate(({yaw,mode,blink})=>{
          lab.refresh({mode,blink})
          lab.setView(yaw,'corner')
        },{yaw,mode,blink})
        const after=await read()
        await button.hover()
        await page.mouse.down()
        const before=await read()
        assert.notEqual(after.h,before.h)
        assert.deepEqual({...before,h:after.h},after)
        for(const row of [0,1]){
          if(row){
            await page.mouse.move(50,50)
            await page.mouse.up()
            assert.deepEqual(await read(),after)
          }
          const png=await page.evaluate(()=>{lab.draw();return lab.canvas.toDataURL('image/png').split(',')[1]})
          const input=await sharp(Buffer.from(png,'base64')).resize(w,h,{fit:'cover'}).flatten({background:'#25262b'}).png().toBuffer()
          images.push({input,top:top+row*(h+g),left})
        }
      }
      await page.locator('[data-mode="clay"]').click()
      await page.waitForFunction(()=>!lab.inspectCorner&&lab.hairs.visible)
      assert.equal((await read()).tinted,false)
      assert.equal((await read()).iris,false)
    }
    const input=page.locator('#num-canthusTilt')
    await input.fill('2.34')
    await input.press('Enter')
    await page.waitForFunction(()=>lab.c.canthusTilt===2.34)
    await page.reload()
    await page.waitForFunction(()=>window.lab?.c?.canthusTilt===2.34)
    assert.equal(Number(await input.inputValue()),2.34)
    assert.equal(await page.locator('#range-canthusTilt').inputValue(),'2')
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica, sans-serif" fill="#eeeae7"><text x="12" y="34" font-size="24">EYESEEYOU    /    Nova      •      Sans correction en haut, réglages actuels en bas</text>'+labels.join('')+'<text x="12" y="'+(height-16)+'" fill="#babdc3" font-size="17">Éclairage et caméra fixes dans chaque colonne     /     Argile unie, peau, paupières fermées</text></g></svg>'
await sharp({create:{width,height,channels:3,background:'#191a1d'}}).composite([...images,{input:Buffer.from(svg)}]).png().toFile('dist/etude16/Canthus.png')
console.log('Coin externe · comparaison, trois vues, tactile et saisie hors plage validés')
