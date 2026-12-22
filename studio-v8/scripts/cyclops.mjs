import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const target=process.argv[2]||pathToFileURL(path.resolve('EyeSeeYou.html')).href
const out='dist/atelier'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1360,height:960},offline:target.startsWith('file:'),permissions:[]})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(-500))})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.error(m.text().slice(-900))}})
  page.setDefaultTimeout(11000)
  await page.goto(target+'?lab=cyclops&view=eye')
  await page.waitForFunction(()=>window.lab)
  await page.screenshot({path:out+'/solo-ui.png'})
  // A rendered check catches both the empty mask and the shader-level
  // override that used to suppress the tear lake in single-eye mode.
  const wet=await page.evaluate(()=>{
    const {medial,position,tissue,reference}=lab.solo.mesh.geometry.attributes
    const saved=lab.c.innerRim
    const read=innerRim=>{
      lab.refresh({innerRim})
      const gl=lab.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
      const pixels=new Uint8Array(4*w*h)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return pixels
    }
    const dry=read(0),glossy=read(1)
    lab.refresh({innerRim:saved})
    let count=0
    for(let i=0;i<dry.length;i+=4)if(Math.abs(dry[i]-glossy[i])>15)count++
    return {mapped:medial.count===position.count&&medial.array.some(r=>r>3),
      texturePose:tissue.array.some((x,i)=>Math.abs(x-reference.array[i])>.5),count}
  })
  assert.ok(wet.mapped&&wet.texturePose&&wet.count>150,JSON.stringify(wet))
  console.log('Retour lacrymal',wet)
  const shots={solo:[0],side:[44],rear:[156],half:[0,{blink:.58}],shut:[0,{blink:1}],iris:[0,{irisTint:-.72,pupil:.35,melanin:.28},2.4],clay:[24,{mode:'clay'}]}
  for(const [key,[a,patch={},zoom=1]] of Object.entries(shots)){
    const info=await page.evaluate(({a,patch,zoom})=>{
      lab.refresh({mode:'skin',blink:0,...patch})
      lab.setView(a,zoom)
      return {eyeCount:lab.rig.eyes.filter(x=>x.mesh.visible).length,solo:lab.solo.mesh.visible,
        noHead:!lab.face.visible&&!lab.atlas.visible,gl:lab.renderer.getContext().getError(),
        png:lab.canvas.toDataURL('image/png').split(',')[1]}
    },{a,patch,zoom})
    assert.equal(info.eyeCount,1)
    assert.ok(info.solo&&info.noHead)
    assert.equal(info.gl,0)
    await writeFile(out+'/mono-'+key+'.png',Buffer.from(info.png,'base64'))
  }
  await page.click('#cyclops')
  await page.waitForFunction(()=>lab.face.visible&&lab.atlas.visible&&lab.rig.eyes.every(e=>e.mesh.visible))
  await page.click('#cyclops')
  await page.click('[data-tab="Optique"]')
  await page.selectOption('#choice-pupilShape','heart')
  await page.click('#blink')
  await page.waitForFunction(()=>lab.frame.blink>.1)
  await page.setViewportSize({width:390,height:844})
  await page.click('[data-tab="Forme"]')
  await page.click('[data-view="0"]')
  await page.screenshot({path:out+'/solo-mobile.png'})
  assert.equal(await page.evaluate(()=>lab.solo.mesh.visible),true)
  assert.deepEqual(errors,[])
  console.log('Cyclope OK')
}finally{await browser.close()}
