// Place the prior standalone HTML at dist/etude09b/09.html.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const out='dist/etude09b'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const w=468,h=317
const caption='<svg width="940" height="48" xmlns="http://www.w3.org/2000/svg"><g font-family="Helvetica, sans-serif" font-size="21" fill="#efe9e2"><text x="14" y="31">Avant · 09</text><text x="486" y="31">Après · 09b</text></g></svg>'
const layers=[]
try{
  const page=await browser.newPage({viewport:{width:1290,height:742},permissions:[],offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  for(const [i,file] of [out+'/09.html','EyeSeeYou.html'].entries()){
    await page.goto(pathToFileURL(resolve(file)).href+'?profile=Nova')
    await page.waitForFunction(()=>window.lab)
    for(const [j,[angle,mode]] of [[36,'skin'],[36,'clay'],[68,'clay'],[0,'skin']].entries()){
      const png=await page.evaluate(({angle,mode})=>{
        lab.refresh({mode,motion:false,smile:0,blink:0})
        const v=lab.controls
        const a=angle*Math.PI/180
        v.target.set(angle===0?0:7,-14,8)
        v.object.position.set(Math.sin(a),.053,Math.cos(a)).multiplyScalar(angle===0?352:292).add(v.target)
        v.update()
        lab.draw()
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{angle,mode})
      const input=await sharp(Buffer.from(png,'base64')).resize(w,h).png().toBuffer()
      layers.push({input,top:48+(h+4)*j,left:472*i})
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
await sharp({create:{width:940,height:48+(h+4)*4,channels:3,background:'#191a1d'}})
  .composite([{input:Buffer.from(caption),top:0,left:0},...layers]).png().toFile('docs/Pommettes-09b.png')
