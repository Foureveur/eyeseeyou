import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const target=process.argv[2]||pathToFileURL(path.resolve('EyeSeeYou.html')).href
const out='dist/etude06'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
  for(const [name,width,height] of [['desktop',1360,960],['phone',390,844]]){
    const page=await browser.newPage({viewport:{width,height},offline:target.startsWith('file:'),permissions:[],hasTouch:name==='phone'})
    page.setDefaultTimeout(10500)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text())})
    const click=s=>page.locator(s).click()
    const edit=async(k,v)=>{
      await page.fill('#num-'+k,String(v))
      await page.press('#num-'+k,'Enter')
    }
    const state=()=>page.evaluate(()=>{
      const {smileLeft,smileRight,smileDelay,smileRelease}=lab.c
      return [smileLeft,smileRight,smileDelay,smileRelease]
    })
    await page.goto(target+'?profile=Eliott&lab=smile&view=mouth&nuance=subtle')
    await page.waitForFunction(()=>window.lab)
    assert.deepEqual(await state(),[1,.94,65,32])
    await click('[data-nuance="crooked"]')
    await click('#inspectOnset')
    const phase=await page.evaluate(()=>lab.smilePhase)
    assert.ok(phase>0&&phase<.35)
    assert.deepEqual(await state(),[1.12,.28,190,-85])
    await page.screenshot({path:out+'/atelier-'+name+'.png'})
    await click('#swapSmile')
    assert.deepEqual(await state(),[.28,1.12,-190,85])
    assert.equal(await page.evaluate(()=>lab.smilePhase),phase)
    await click('#smileManual')
    await edit('smileDelay',-123)
    await edit('smileRelease',87)
    await edit('smileLeft',.67)
    assert.deepEqual(await state(),[.67,1.12,-123,87])
    await click('#muscleDetails summary')
    await edit('risoriusLeft',1.31)
    await edit('zygoRight',.47)
    await page.screenshot({path:out+'/detail-'+name+'.png'})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      document.querySelector('#controls').scrollWidth<=document.querySelector('#controls').clientWidth+1))
    await click('[data-mode="muscle"]')
    await click('#smilePlay')
    await page.waitForFunction(()=>lab.smilePhase>.05)
    await click('#smilePlay')
    await click('[data-mode="skin"]')
    assert.ok(!page.url().includes('nuance='))
    await page.reload()
    await page.waitForFunction(()=>window.lab)
    assert.deepEqual(await state(),[.67,1.12,-123,87])
    assert.deepEqual(await page.evaluate(()=>[lab.c.risoriusLeft,lab.c.zygoRight]),[1.31,.47])
    await click('[data-tab="Expression"]')
    await click('[data-style="Nova"]')
    assert.deepEqual(await state(),[.67,1.12,-123,87])
    await click('[data-nuance="symmetric"]')
    assert.deepEqual(await state(),[1,1,0,0])
    await click('[data-tab="Forme"]')
    await page.selectOption('#choice-subject','cyclops')
    await click('[data-tab="Expression"]')
    assert.equal(await page.locator('.bilateral, #num-smileLeft, #num-smile').count(),0)
    assert.equal(await page.evaluate(()=>lab.renderer.getContext().getError()),0)
    assert.deepEqual(errors,[])
    console.log(name,'OK')
    await page.close()
  }
}finally{await browser.close()}
