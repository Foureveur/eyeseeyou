import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,readFile} from 'node:fs/promises'
const out='dist/etude09b'
await mkdir(out,{recursive:true})
const target=process.argv[2]||pathToFileURL(resolve('EyeSeeYou.html')).href
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const [name,width,height] of [['desktop',1360,960],['phone',390,844]]){
    const page=await browser.newPage({viewport:{width,height},offline:target.startsWith('file:'),permissions:[],hasTouch:name==='phone'})
    const errors=[]
    page.setDefaultTimeout(12000)
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(target+'?profile=Nova')
    await page.waitForFunction(()=>window.lab)
    const edit=async(k,v)=>{
      const num=page.locator('#num-'+k)
      await num.fill(String(v))
      await num.press('Enter')
      assert.equal(Number(await num.inputValue()),v,k)
      assert.equal(await page.evaluate(k=>lab.c[k],k),v,k)
    }
    const form={mouthX:6.25,mouthY:-2.3,mouthZ:1.75,malarRound:1.62345,malarHeight:-6.72}
    const expression={zygoLeft:1.725,mentalisRight:1.77,depressorLeft:.45123,lowerSpread:1.7}
    const values={...form,...expression}
    const verify=async()=>{
      const got=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,lab.c[k]])),Object.keys(values))
      assert.deepEqual(got,values)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
        document.querySelector('#controls').scrollWidth<=document.querySelector('#controls').clientWidth+1))
    }
    await page.click('[data-tab="Forme"]')
    const edge=()=>page.evaluate(()=>{lab.draw();return Array.from(lab.face.geometry.attributes.position.array.slice(3*523,3*523+3))})
    const start=await edge()
    for(const [k,v] of Object.entries(form))await edit(k,v)
    const end=await edge()
    for(const [i,amount] of [form.mouthX,form.mouthY,form.mouthZ].entries())
      assert.ok(Math.abs(end[i]-start[i]-amount)<.015,[i,end[i]-start[i],amount].join(' '))
    assert.equal(await page.inputValue('#range-mouthX'),'5')
    await page.locator('#num-mouthX').scrollIntoViewIfNeeded()
    await page.screenshot({path:out+'/placer-'+name+'.png'})
    await page.click('[data-tab="Expression"]')
    await page.click('#muscleDetails summary')
    for(const [k,v] of Object.entries(expression))await edit(k,v)
    await verify()
    await page.click('#files')
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
    const json=await readFile(await download.path())
    for(const [k,v] of Object.entries(values))assert.equal(JSON.parse(json).values[k],v)
    await page.reload()
    await page.waitForFunction(()=>window.lab)
    await verify()
    await page.click('[data-tab="Forme"]')
    await edit('mouthX',1)
    await page.click('#files')
    await page.locator('#upload').setInputFiles({name:'portrait.json',mimeType:'application/json',buffer:json})
    await page.waitForFunction(()=>lab.c.mouthX===6.25)
    await verify()
    await page.fill('#num-mouthX','-1.6')
    await page.press('#num-mouthX','Escape')
    await verify()
    assert.deepEqual(errors,[])
    console.log(name,'placement, saisie étendue, rechargement, export et import OK')
    await page.close()
  }
}finally{await browser.close()}
