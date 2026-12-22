import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'

const root=new URL('../',import.meta.url)
const base=process.argv[2]||root.href
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1440,height:940}})
  page.setDefaultTimeout(12000)
  page.on('pageerror',err=>errors.push(String(err))).on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(url)
  return page
}
try{
  const review=await open(new URL('revue/index.html?vue=profil-oppose',base).href)
  const ready=()=>review.waitForFunction(()=>document.querySelectorAll('#images img').length===2&&document.querySelector('#notice').hidden)
  await ready()
  assert.equal(await review.inputValue('#pose'),'profil-oppose')
  const ids=await review.locator('#pose option').evaluateAll(o=>o.map(x=>x.value))
  assert.equal(new Set(ids).size,19)
  for(const combo of ['continu,v8','continu,cils','cils,v8']){
    await review.selectOption('#versions',combo)
    for(const id of ids){
      await review.selectOption('#pose',id)
      await ready()
      assert.deepEqual(await review.locator('#images img').evaluateAll(imgs=>imgs.map(i=>[i.getAttribute('src'),i.naturalWidth,i.naturalHeight])),combo.split(',').map(p=>[p+'/'+id+'.png',1152,720]))
    }
  }
  await review.keyboard.press('b')
  assert.equal(await review.inputValue('#slider'),'100')
  await review.click('#swap')
  assert.equal(await review.inputValue('#slider'),'0')
  await review.click('#split')
  assert.equal(await review.inputValue('#slider'),'50')
  for(const width of [1440,390]){
    await review.setViewportSize({width,height:840})
    assert.ok(await review.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await review.close()
  console.log('Comparateur · 57 paires et bascule, écran large et mobile')
  const corner=await open(new URL('revue/coin/index.html?vue=repro',base).href)
  const loaded=()=>corner.waitForFunction(()=>document.querySelectorAll('#images img').length===2&&document.querySelector('#notice').hidden)
  await loaded()
  assert.equal(await corner.inputValue('#pose'),'repro')
  const views=await corner.locator('#pose option').evaluateAll(o=>o.map(x=>x.value))
  assert.equal(new Set(views).size,14)
  for(const combo of ['v8,affine','v8,limbe','limbe,affine']){
    await corner.selectOption('#versions',combo)
    for(const id of views){
      await corner.selectOption('#pose',id)
      await loaded()
      assert.deepEqual(await corner.locator('#images img').evaluateAll(imgs=>imgs.map(i=>i.getAttribute('src'))),
        combo.split(',').map(p=>p+'/'+id+'.png'))
    }
  }
  await corner.keyboard.press('b')
  assert.equal(await corner.inputValue('#slider'),'100')
  await corner.setViewportSize({width:390,height:840})
  assert.ok(await corner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await corner.close()
  console.log('Coin interne · 42 paires, touche B et écran mobile')
  const page=await open(new URL('EyeSeeYou.html',root).href)
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
  assert.deepEqual(await page.evaluate(()=>[lab.face.material.studyStage.value,lab.spot.lamp.visible]),[5,true])
  assert.deepEqual(await page.evaluate(()=>[lab.c.originEye,lab.c.corneaRelief,lab.c.lashFollow,lab.c.tearFold]),[true,1,1,1])
  assert.ok(await page.evaluate(()=>lab.rig.eyes.every(e=>e.fold.mesh.visible)))
  await page.keyboard.press('Escape')
  for(const [tab,key] of [['Optique','tearFold'],['Optique','corneaRelief'],['Cheveux','lashFollow']]){
    await page.locator('[data-tab="'+tab+'"]').click()
    const field=page.locator('#range-'+key)
    await field.focus()
    await field.press('Home')
    await page.waitForFunction(k=>lab.c[k]===0,key)
    if(key==='tearFold'){
      await page.waitForFunction(()=>lab.rig.eyes.every(e=>!e.fold.mesh.visible&&e.cap))
      await field.press('End')
      await page.waitForFunction(()=>lab.rig.eyes.every(e=>e.fold.mesh.visible&&e.cap))
    }
  }
  await page.waitForFunction(()=>lab.rig.eyes.every(eye=>!eye.cap))
  await page.close()
  console.log('Version autonome · lancement Naturel, trois réglages et retour du repli')
  assert.deepEqual(errors,[])
  const hash=b=>createHash('sha256').update(b).digest('hex')
  const report=JSON.parse(await readFile('revue/v8.json'))
  const lashes=JSON.parse(await readFile('revue/cils.json'))
  const back=JSON.parse(await readFile('revue/retour.json'))
  assert.equal(report.candidate,hash(await readFile('reference/v8/app.js')))
  assert.equal(back.candidate,report.candidate)
  for(const id of [...ids,'retour']){
    assert.equal(back.poses[id].changed,0)
    const {reference,candidate}=report.poses[id]
    assert.equal(reference,lashes.poses[id].reference)
    assert.equal(reference,back.poses[id].reference)
    for(const [folder,expected] of [['continu',reference],['cils',lashes.poses[id].candidate],['v8',candidate]]){
      const data=await sharp('revue/'+folder+'/'+id+'.png').ensureAlpha().raw().toBuffer()
      assert.equal(hash(data),expected,folder+'/'+id)
    }
  }
  console.log('60 images conformes aux mesures')
  const appHash=hash(await readFile('dist/app.js'))
  for(const name of ['v8','retour','limbe','mesures']){
    const r=JSON.parse(await readFile('revue/coin/'+name+'.json'))
    assert.equal(r.candidate,appHash,name)
    if(name==='retour')for(const id of [...ids,'retour'])assert.equal(r.poses[id].changed,0)
    if(name==='mesures'){
      assert.equal(r.reference,report.candidate)
      for(const id of views)for(const folder of ['v8','limbe','affine']){
        const data=await sharp('revue/coin/'+folder+'/'+id+'.png').ensureAlpha().raw().toBuffer()
        assert.equal(hash(data),r.poses[id][folder],folder+'/'+id)
      }
    }
  }
  console.log('42 captures du coin interne conformes à la compilation')
} finally {await browser.close()}
