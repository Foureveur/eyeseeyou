// node scripts/check-tissue.mjs [http://127.0.0.1:5186/]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {foldControls} from '../src/tissue-panel.js'

const targets=[pathToFileURL(resolve('EyeSeeYou.html'))]
if(process.argv[2]&&process.argv[2]!=='--file'){
  const url=new URL(process.argv[2])
  assert.ok(['http:','https:'].includes(url.protocol)&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))
  targets.push(url)
}
const query='?profile=Nova&lab=smile&view=foldsAngle&inspect=strain'
const out='dist/etude08'
await mkdir(out,{recursive:true})
const keys=foldControls.map(([key])=>key)
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const target of targets)for(const [device,width,height] of [['desktop',1360,960],['phone',390,844]]){
    const phone=device==='phone',offline=target.protocol==='file:',errors=[]
    const id=(offline?'file':'server')+'-'+device
    const page=await browser.newPage({viewport:{width,height},offline,hasTouch:phone,isMobile:phone,permissions:[]})
    page.setDefaultTimeout(15000)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text())})
    const ready=()=>page.waitForFunction(()=>Boolean(window.lab?.face.geometry.attributes.shortening))
    const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    const click=async selector=>{
      const button=page.locator(selector)
      if(phone)await button.tap()
      else await button.click()
      await paint()
    }
    const settings=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,lab.c[k]])),keys)
    const edit=async(k,value)=>{
      const num=page.locator('#num-'+k)
      await num.fill(String(value))
      await num.press('Enter')
      await paint()
      assert.equal((await settings())[k],value,id+' '+k)
      assert.equal(Number(await page.locator('#range-'+k).inputValue()),value)
    }
    const pressed=async(selector,on)=>assert.equal(await page.locator(selector).getAttribute('aria-pressed'),String(on),id+' '+selector)
    const camera=()=>page.evaluate(()=>lab.controls.object.position.toArray())
    const layout=async()=>{
      assert.ok(await page.evaluate(()=>{
        const panel=document.querySelector('#controls')
        return document.documentElement.scrollWidth<=innerWidth+1&&panel.scrollWidth<=panel.clientWidth+1
      }),id+' débordement horizontal')
    }
    // Hash only indexed cheek vertices. A slider that changes its text,
    // a uniform or an unused helper vertex cannot pass this test.
    const shape=()=>page.evaluate(()=>{
      const geo=lab.face.geometry
      const {position,reference,shortening}=geo.attributes
      const p=position.array,r=reference.array
      const bits=new Uint32Array(p.buffer,p.byteOffset,p.length)
      let hash=2166136261,peak=0,n=0
      for(const vertex of geo.index.array){
        const i=vertex*3,x=Math.abs(r[i]),y=r[i+1]
        if(x<14||x>42||y< -68||y> -25||r[i+2]<8)continue
        n++
        peak=Math.max(peak,shortening.array[vertex])
        for(let j=i;j<i+3;j++){
          if(!Number.isFinite(p[j]))throw Error('Sommet non fini')
          hash=Math.imul(hash^bits[j],16777619)
        }
      }
      if(!n||!Number.isFinite(peak))throw Error('Champ de raccourcissement invalide')
      return {hash,peak}
    })

    await page.goto(new URL(query,target).href)
    await ready()
    await paint()
    await pressed('[data-tab="Expression"]',true)
    assert.ok(await page.locator('#mechanics').evaluate(el=>el.open))
    await pressed('#simulateSkin',true)
    await pressed('#strainMap',true)
    await pressed('[data-fold="foldsAngle"]',true)
    assert.ok(await page.locator('.strain-scale').isVisible())
    const initial=await settings(),frank=await shape(),angle=await camera()
    assert.ok(frank.peak>0&&angle[0]<0)
    assert.equal(await page.locator('#strainReadout').innerText(),await page.evaluate(()=>Math.round(100*lab.rig.tissue.stats.peak)+' %'))
    assert.deepEqual(await page.locator('#mechanics input[type=number]').evaluateAll(els=>els.map(e=>e.id.slice(4))),keys)
    await layout()
    await page.locator('#mechanics').evaluate(el=>el.scrollIntoView({block:'start'}))
    await page.evaluate(()=>document.fonts.ready.then(()=>true))
    await page.screenshot({path:out+'/panel-'+device+(offline?'':'-server')+'.png'})

    await click('[data-fold="folds"]')
    await pressed('[data-fold="folds"]',true)
    assert.ok(Math.abs((await camera())[0])<1e-5)
    await click('[data-fold="foldsAngle"]')
    await pressed('[data-fold="foldsAngle"]',true)
    assert.deepEqual(await camera(),angle)
    const diagnostic=await page.evaluate(()=>lab.face.material.uuid)
    await click('#strainMap')
    await pressed('#strainMap',false)
    assert.ok(await page.locator('.strain-scale').isHidden())
    assert.notEqual(await page.evaluate(()=>lab.face.material.uuid),diagnostic)
    assert.deepEqual(await shape(),frank)
    await click('#strainMap')
    assert.equal(await page.evaluate(()=>lab.face.material.uuid),diagnostic)
    await click('#simulateSkin')
    await pressed('#simulateSkin',false)
    const bypass=await shape()
    assert.notEqual(bypass.hash,frank.hash)
    assert.equal(bypass.peak,frank.peak)
    await click('#simulateSkin')
    assert.deepEqual(await shape(),frank)

    const trial={}
    for(const [k,,lo,hi,step=.01] of foldControls){
      const offset=Math.round((hi-lo)*.31/step)*step
      trial[k]=Number((initial[k]>(lo+hi)/2?lo+offset:hi-offset).toFixed(4))
      await edit(k,trial[k])
      assert.notEqual((await shape()).hash,frank.hash,id+' réglage sans effet · '+k)
      await edit(k,initial[k])
      assert.deepEqual(await shape(),frank,id+' retour incomplet · '+k)
    }
    await click('.expressions button:text-is("Repos")')
    assert.ok((await shape()).peak<1e-5)
    await click('.expressions button:text-is("Micro")')
    const micro=await shape()
    assert.ok(micro.peak>0&&micro.peak<frank.peak)
    await click('#simulateSkin')
    assert.notEqual((await shape()).hash,micro.hash)
    await click('#simulateSkin')
    assert.deepEqual(await shape(),micro)
    await click('.expressions button:text-is("Franc")')
    assert.deepEqual(await shape(),frank)

    await click('#smilePlay')
    await page.waitForFunction(()=>lab.smilePhase>.08)
    await click('#smilePlay')
    const phase=await page.evaluate(()=>lab.smilePhase)
    assert.ok(phase>0&&phase<1)
    const frozen=await shape()
    await paint()
    assert.equal(await page.evaluate(()=>lab.smilePhase),phase)
    assert.deepEqual(await shape(),frozen)
    await click('#smileManual')
    assert.deepEqual(await shape(),frank)

    // Persist the character while both transient inspection flags are set.
    await click('#simulateSkin')
    for(const k of keys)await edit(k,trial[k])
    assert.deepEqual(await settings(),trial)
    assert.deepEqual(await page.evaluate(()=>[lab.c.strainMap,lab.c.bypassTissue]),[true,true])
    for(const k of ['profile','lab','view','inspect'])assert.ok(!new URL(page.url()).searchParams.has(k))
    await page.reload()
    await ready()
    assert.deepEqual(await settings(),trial)
    assert.deepEqual(await page.evaluate(()=>[lab.c.strainMap,lab.c.bypassTissue,lab.smilePhase]),[false,false,null])
    await click('[data-tab="Expression"]')
    await click('#mechanics summary')
    await pressed('#simulateSkin',true)
    await pressed('#strainMap',false)
    for(const k of keys)assert.equal(Number(await page.locator('#num-'+k).inputValue()),trial[k])
    await layout()
    assert.equal(await page.evaluate(()=>lab.renderer.getContext().getError()),0)
    assert.deepEqual(errors,[])
    console.log(id,keys.length,'réglages réversibles, carte, vues, pause et persistance · OK')
    await page.close()
  }
}finally{await browser.close()}
