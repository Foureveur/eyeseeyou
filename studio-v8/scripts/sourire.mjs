// Usage: node scripts/sourire.mjs [older EyeSeeYou.html]
import {chromium} from 'playwright'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {profiles,frankSmile} from '../src/panel.js'
const out='dist/atelier'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const variants=[['apres','EyeSeeYou.html']]
  if(process.argv[2])variants.push(['avant',process.argv[2]])
  for(const [id,file] of variants){
    const page=await browser.newPage({viewport:{width:1360,height:960},offline:true,permissions:[]})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    if(id==='avant'){
      page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-300))})
      await page.setContent(await readFile(file,'utf8'),{waitUntil:'domcontentloaded',timeout:12000})
    }else await page.goto(pathToFileURL(path.resolve(file)).href+'?profile=Eliott&lab=smile')
    await page.waitForFunction(()=>window.lab,{},{timeout:13000})
    if(id==='apres'){
      const input=page.locator('#num-mouthOpen')
      assert.equal(Number(await input.inputValue()),frankSmile.mouthOpen)
      await input.fill('0.76')
      await input.press('Enter')
      await page.reload()
      await page.waitForFunction(()=>window.lab)
      assert.equal(await page.evaluate(()=>lab.c.mouthOpen),.76)
      await page.click('[data-tab="Expression"]')
      await page.getByRole('button',{name:'Repos',exact:true}).click()
      assert.equal(await page.evaluate(()=>lab.c.mouthOpen),0)
      await page.getByRole('button',{name:'Franc',exact:true}).click()
      assert.equal(await page.evaluate(()=>lab.c.mouthOpen),frankSmile.mouthOpen)
      await page.click('#mouthView')
      assert.equal(await page.evaluate(()=>lab.controls.target.y),-66)
      await page.screenshot({path:out+'/bouche.png'})
      await page.click('[data-view="0"]')
      assert.equal(await page.evaluate(()=>lab.controls.target.y),-11)
    }
    const shots={neutre:{},sourire:{smile:.72,cheek:.16,part:.13},grand:{smile:1,cheek:.2,part:.48}}
    if(id==='apres')shots.ouvert=frankSmile
    for(const [pose,cfg] of Object.entries(shots)){
      const png=await page.evaluate(c=>{
        lab.refresh(c)
        lab.setView(0,1)
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{...profiles.Nova,mode:'skin',motion:false,hairDensity:0,browWidth:1,browHeight:0,lashLength:1,...cfg})
      await writeFile(out+'/'+id+'-'+pose+'.png',Buffer.from(png,'base64'))
    }
    assert.deepEqual(errors,[])
    console.log(id,Object.keys(shots))
    await page.close()
  }
}finally{await browser.close()}
