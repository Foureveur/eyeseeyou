// node scripts/check-nose.mjs [http://127.0.0.1:5186/]
// Always test the offline build. A local URL adds the served build.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {noses,noseControls} from '../src/nose.js'
import {profiles} from '../src/panel.js'

const targets=[['file',pathToFileURL(resolve('EyeSeeYou.html'))]]
if(process.argv[2]&&process.argv[2]!=='--file'){
  const url=new URL(process.argv[2])
  assert.ok(['http:','https:'].includes(url.protocol)&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))
  targets.push(['server',url])
}
const out='dist/etude07'
await mkdir(out,{recursive:true})
const keys=noseControls.map(([key])=>key)
const pick=c=>Object.fromEntries(keys.map(k=>[k,c[k]]))
const views=['nose','noseAngle','noseSide','noseBelow']
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const [build,target] of targets)for(const [device,width,height] of [['desktop',1360,960],['phone',390,844]]){
    const id=build+'-'+device,phone=device==='phone',errors=[]
    const page=await browser.newPage({viewport:{width,height},offline:build==='file',hasTouch:phone,permissions:[]})
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text())})
    const click=s=>phone?page.locator(s).tap():page.locator(s).click()
    const ready=()=>page.waitForFunction(()=>Boolean(window.lab?.face.geometry.attributes.position))
    const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const state=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,lab.c[k]])),keys)
    const activeViews=()=>page.locator('[data-nose-view][aria-pressed=true]').evaluateAll(els=>els.map(e=>e.dataset.noseView))
    const shot=label=>page.screenshot({path:out+'/nez-'+label+'-'+id+'.png'})
    const layout=async()=>{
      assert.ok(await page.evaluate(()=>{
        const panel=document.querySelector('#controls')
        return document.documentElement.scrollWidth<=innerWidth+1&&panel.scrollWidth<=panel.clientWidth+1
      }),id+' débordement horizontal')
    }
    // Sample the actual nasal vertices so that a disconnected slider cannot
    // pass just because the value and the label both changed.
    const shape=()=>page.evaluate(()=>{
      const {position,reference}=lab.face.geometry.attributes
      const p=position.array,r=reference.array
      let sum=0
      for(let i=0;i<r.length;i+=3){
        if(Math.abs(r[i])>19||r[i+1]<-47||r[i+1]>3||r[i+2]<10)continue
        sum+=(p[i]**2+3*p[i+1]**2+7*p[i+2]**2)*(1+i%19)
      }
      if(!Number.isFinite(sum)||sum===0)throw Error('Géométrie nasale invalide')
      return sum
    })
    await page.goto(new URL('?profile=Eliott&lab=nose&nose=Aquilin&view=noseBelow',target).href)
    await ready()
    assert.deepEqual(await page.evaluate(()=>[lab.c.subject,lab.c.masculine,lab.c.motion]),['face',1,false])
    assert.deepEqual(await state(),pick(noses.Aquilin))
    assert.deepEqual(await activeViews(),['noseBelow'])
    assert.deepEqual(await page.locator('[data-nose]').evaluateAll(els=>els.map(e=>e.dataset.nose)),Object.keys(noses))
    await layout()
    await shot('dessous')

    const angles=new Set()
    for(const view of views){
      await click('[data-nose-view="'+view+'"]')
      assert.deepEqual(await activeViews(),[view])
      angles.add(await page.evaluate(()=>lab.controls.object.position.toArray().join('/')))
    }
    assert.equal(angles.size,views.length)
    await click('[data-nose-view="noseAngle"]')
    const forms=new Set()
    for(const [name,settings] of Object.entries(noses)){
      await click('[data-nose="'+name+'"]')
      await paint()
      assert.deepEqual(await state(),pick(settings),id+' '+name)
      assert.equal(await page.locator('[data-nose][aria-pressed=true]').getAttribute('data-nose'),name)
      assert.equal(await page.evaluate(()=>lab.c.masculine),1)
      forms.add(await shape())
    }
    assert.equal(forms.size,Object.keys(noses).length)
    const edited=await state()
    let before=await shape()
    for(const [index,k] of keys.entries()){
      const num=page.locator('#num-'+k)
      const sample=({humpHeight:2.5,humpPosition:3,humpSpan:9.25})[k]??(27+index)/100
      const value=edited[k]===sample ? .63 : sample
      await num.fill(String(value))
      await num.press('Enter')
      await paint()
      edited[k]=value
      assert.deepEqual(await state(),edited,id+' '+k)
      assert.equal(Number(await page.locator('#range-'+k).inputValue()),value)
      const after=await shape()
      assert.notEqual(after,before,id+' commande sans effet géométrique · '+k)
      before=after
    }
    assert.equal(await page.locator('[data-nose][aria-pressed=true]').count(),0)
    for(const k of ['profile','lab','nose','view'])assert.ok(!new URL(page.url()).searchParams.has(k))
    await layout()
    await shot('reglages')
    await page.reload()
    await ready()
    assert.deepEqual(await state(),edited)
    await page.selectOption('#choice-subject','cyclops')
    assert.equal(await page.locator('.nose-grid,.nose-views,#num-bridge,#num-nostrilWidth').count(),0)
    await page.selectOption('#choice-subject','face')
    assert.deepEqual(await state(),edited)
    await click('[data-style="Nova"]')
    await paint()
    assert.deepEqual(await state(),pick(profiles.Nova))
    assert.equal(await page.evaluate(()=>lab.c.masculine),0)
    await click('[data-mode="clay"]')
    await click('[data-nose="Concave"]')
    await click('[data-nose-view="noseSide"]')
    await paint()
    assert.equal(await page.evaluate(()=>lab.c.mode),'clay')
    assert.deepEqual(await state(),pick(noses.Concave))
    await layout()
    await shot('profil')
    assert.equal(await page.evaluate(()=>lab.renderer.getContext().getError()),0)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(id,forms.size,'profils,',keys.length,'réglages et',angles.size,'vues du nez · OK')
  }
}finally{await browser.close()}
