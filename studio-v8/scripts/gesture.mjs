// Run from the repository root after building. An optional HTML from
// study 03 supplies the real baseline frames for the comparison.
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'
import {profiles,eliottHair} from '../src/panel.js'
import {groomDefaults} from '../src/scalp.js'
const out='dist/etude04'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const current=pathToFileURL(path.resolve('EyeSeeYou.html')).href
const target=process.env.TARGET||current
const broad=broadSmile
async function render(page,name,c,view='mouth',phase=null){
  const pic=await page.evaluate(({c,view,phase})=>{
    lab.refresh(c)
    if(lab.previewSmile)lab.previewSmile(phase)
    if(view==='face')lab.setView(0)
    else{
      lab.setView('mouth')
      if(typeof view==='number'){
        const v=lab.controls
        const camera=v.object
        const t=view*Math.PI/180
        v.target.set(0,-54-6*c.masculine,14)
        camera.position.set(Math.sin(t)*252,1,Math.cos(t)*252).add(v.target)
        v.update()
        lab.draw()
      }
    }
    const error=lab.renderer.getContext().getError()
    if(error)throw new Error('GL '+error)
    return lab.canvas.toDataURL('image/png').split(',')[1]
  },{c,view,phase})
  await writeFile(out+'/'+name+'.png',Buffer.from(pic,'base64'))
}
async function visit(file,legacy=false){
  const page=await browser.newPage({viewport:{width:1280,height:879},offline:legacy||file.startsWith('file:'),permissions:[]})
  page.setDefaultTimeout(12000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.error(m.text().slice(-800))}})
  if(legacy)await page.setContent(await readFile(file,'utf8'),{waitUntil:'domcontentloaded'})
  else await page.goto(file+'?profile=Eliott&lab=smile&view=mouth')
  await page.waitForFunction(()=>window.lab)
  return page
}
try{
  const variants=[[target,false]]
  if(process.argv[2])variants.push([process.argv[2],true])
  for(const [file,legacy] of variants){
    const page=await visit(file,legacy)
    if(!legacy)await page.screenshot({path:out+'/atelier.png'})
    for(const k of ['Eliott','Nova']){
      const base={...profiles[k],...groomDefaults,...(k==='Eliott'?eliottHair:{}),mode:'skin',motion:false}
      const stem=(legacy?'old-':'')+k+'-'
      for(const [key,c,view] of [['franc',frankSmile],['grand',broad],['doux',{smile:.54,cheek:.06,part:.06}],['quart',frankSmile,32],['visage',frankSmile,'face'],['profil',broad,78]]){
        await render(page,stem+key,{...base,...c},view)
      }
      if(!legacy){
        await render(page,k+'-jaw',{...base,jawOpen:.85})
        await render(page,k+'-clay',{...base,...frankSmile,mode:'clay'},-28)
        await render(page,k+'-split',{...base,...broad,mode:'split',cut:0},-10)
        if(k==='Eliott')for(const [i,t] of [0,.16,.23,.31,.45,.65,.76,.9,1].entries())
          await render(page,'cycle'+i,{...base,...frankSmile},'mouth',t)
      }
      console.log(stem)
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
