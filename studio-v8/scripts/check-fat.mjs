// node scripts/check-fat.mjs [http://127.0.0.1:5186/]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const targets=[pathToFileURL(resolve('EyeSeeYou.html'))]
if(process.argv[2]&&process.argv[2]!=='--file'){
  const url=new URL(process.argv[2])
  assert.ok(['http:','https:'].includes(url.protocol)&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))
  targets.push(url)
}
const bounds={
  fatMobility:[0,1.6],fatViscosity:[0,350],fatElasticity:[.25,2],
  fatSkinSlip:[0,1],fatMuscleSlip:[0,1],fatCohesion:[0,2]
}
const keys=Object.keys(bounds)
const query='?profile=Nova&lab=smile&view=foldsAngle&inspect=slip'
const out='dist/etude09'
await mkdir(out,{recursive:true})

// Compare the rendered cheek vertices at the same gesture time. A change to
// the heatmap, the camera or an unreferenced helper vertex is insufficient.
async function reference(page){
  return page.evaluateHandle(()=>{
    const geo=lab.face.geometry
    const r=geo.attributes.reference.array
    const ids=[]
    for(const v of new Set(geo.index.array)){
      const i=v*3,x=Math.abs(r[i]),y=r[i+1]
      if(x>=14&&x<=42&&y>=-68&&y<=-25&&r[i+2]>=8)ids.push(i)
    }
    if(!ids.length)throw Error('Zone de joue vide')
    return {ids,saved:geo.attributes.position.array.slice()}
  })
}
async function distance(ref){
  return ref.evaluate(({ids,saved})=>{
    const p=lab.face.geometry.attributes.position.array
    let peak=0
    for(const i of ids){
      const d=Math.hypot(p[i]-saved[i],p[i+1]-saved[i+1],p[i+2]-saved[i+2])
      if(!Number.isFinite(d))throw Error('Déplacement non fini')
      peak=Math.max(peak,d)
    }
    return peak
  })
}

async function check(browser,target,phone){
  const offline=target.protocol==='file:'
  const id=(offline?'file':'server')+'-'+(phone?'phone':'desktop')
  const viewport=phone?{width:390,height:844}:{width:1360,height:960}
  const page=await browser.newPage({viewport,offline,isMobile:phone,hasTouch:phone,permissions:[]})
  const errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const ready=()=>page.waitForFunction(()=>Boolean(window.lab?.face.geometry.attributes.position))
  const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const pressed=async(sel,on)=>assert.equal(await page.locator(sel).getAttribute('aria-pressed'),String(on),id+' '+sel)
  const click=async sel=>{
    if(phone)await page.locator(sel).tap()
    else await page.locator(sel).click()
    await paint()
  }
  const seek=async t=>{
    await page.locator('#smilePhase').fill(String(t))
    await paint()
    assert.equal(await page.evaluate(()=>lab.smilePhase),t,id+' progression')
  }
  const values=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,lab.c[k]])),keys)
  const edit=async(k,v,numeric=false)=>{
    const range=page.locator('#range-'+k),num=page.locator('#num-'+k)
    if(numeric){
      await num.fill(String(v))
      await num.press('Enter')
    }else await range.fill(String(v))
    await paint()
    assert.equal((await values())[k],v,id+' '+k)
    assert.equal(Number(await num.inputValue()),v,id+' valeur '+k)
    assert.equal(Number(await range.inputValue()),v,id+' curseur '+k)
  }
  await page.goto(new URL(query,target).href)
  await ready()
  await paint()
  await pressed('[data-tab="Expression"]',true)
  assert.ok(await page.locator('#fatLayer').evaluate(el=>el.open))
  await pressed('#slipMap',true)
  await pressed('#mobileFat',true)
  await seek(.23)
  await page.evaluate(()=>document.fonts.ready.then(()=>true))
  await page.locator('#fatLayer').evaluate(el=>el.scrollIntoView({block:'start'}))
  assert.ok(await page.evaluate(()=>{
    const panel=document.querySelector('#controls')
    return panel.scrollWidth<=panel.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1
  }),id+' débordement horizontal')
  await page.screenshot({path:out+'/fat-'+id+'.png'})

  const base=await reference(page),initial=await values()
  const camera=()=>page.evaluate(()=>lab.controls.object.position.toArray())
  const angle=await camera()
  assert.ok(angle[0]<0)
  const material=()=>page.evaluate(()=>lab.face.material.uuid)
  const diagnostic=await material()
  await click('#slipMap')
  await pressed('#slipMap',false)
  assert.notEqual(await material(),diagnostic)
  assert.equal(await distance(base),0,id+' carte intrusive')
  await click('#mobileFat')
  await pressed('#mobileFat',false)
  assert.ok(await distance(base)>1e-6,id+' graisse sans effet sur la joue')
  await click('#mobileFat')
  await pressed('#mobileFat',true)
  assert.equal(await distance(base),0,id+' retour au calcul mobile')
  await click('#slipMap')
  await pressed('#slipMap',true)
  assert.deepEqual(await camera(),angle)
  await click('#fatRelease')
  assert.equal(await page.evaluate(()=>lab.smilePhase),.77)
  assert.ok(await distance(base)>1e-6,id+' phase inchangée')
  await click('#fatRise')
  assert.equal(await page.evaluate(()=>lab.smilePhase),.23)
  assert.equal(await distance(base),0,id+' lecture arrière')

  const trial={},effects={}
  for(const [k,[lo,hi]] of Object.entries(bounds)){
    const range=page.locator('#range-'+k)
    assert.ok(await range.isVisible(),id+' curseur masqué '+k)
    assert.deepEqual(await range.evaluate(el=>[+el.min,+el.max]),[lo,hi],id+' plage '+k)
    const step=Number(await range.getAttribute('step'))
    const fraction=initial[k]>(lo+hi)/2 ? .25 : .75
    trial[k]=Number((lo+Math.round((hi-lo)*fraction/step)*step).toFixed(4))
    await edit(k,trial[k])
    effects[k]=await distance(base)
    assert.ok(effects[k]>1e-6,id+' réglage sans effet sur les sommets · '+k)
    await edit(k,initial[k],true)
    assert.equal(await distance(base),0,id+' réglage non réversible · '+k)
    assert.equal(await page.evaluate(()=>lab.smilePhase),.23,id+' perte de la phase · '+k)
  }
  await base.dispose()
  for(const k of keys)await edit(k,trial[k],true)
  await click('#mobileFat')
  for(const k of ['profile','lab','view','inspect'])assert.ok(!new URL(page.url()).searchParams.has(k))
  await page.reload()
  await ready()
  assert.deepEqual(await values(),trial,id+' persistance')
  assert.equal(await page.evaluate(()=>lab.smilePhase),null)
  await click('[data-tab="Expression"]')
  if(!await page.locator('#fatLayer').evaluate(el=>el.open))await click('#fatLayer summary')
  await pressed('#mobileFat',true)
  await pressed('#slipMap',false)
  for(const k of keys)assert.equal(Number(await page.locator('#num-'+k).inputValue()),trial[k])
  assert.equal(await page.evaluate(()=>lab.renderer.getContext().getError()),0)
  assert.deepEqual(errors,[],id)
  console.log(id,'contrôles validés · déplacement maximal en mm',effects)
  await page.close()
}

const browser=await chromium.launch({channel:'chrome'})
try{
  for(const target of targets)for(const phone of [false,true])await check(browser,target,phone)
}finally{await browser.close()}
