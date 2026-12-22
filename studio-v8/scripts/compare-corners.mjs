// Place the prior standalone HTML at dist/etude09b/09.html.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {microSmile,frankSmile,broadSmile} from '../src/smile-cycle.js'
import {profiles} from '../src/panel.js'
import {muscleLooks} from '../src/smile-muscles.js'
const out='dist/etude09b'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const w=468,h=244
const caption='<svg width="940" height="48" xmlns="http://www.w3.org/2000/svg"><g font-family="Helvetica, sans-serif" font-size="21" fill="#efe9e2"><text x="14" y="31">Avant</text><text x="486" y="31">Traction corrigée</text></g></svg>'
const comparisons=[]
try{
  const page=await browser.newPage({viewport:{width:1290,height:742},permissions:[],offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  for(const [i,file] of [out+'/09.html','EyeSeeYou.html'].entries()){
    await page.goto(pathToFileURL(resolve(file)).href+'?profile=Nova&lab=smile&view=foldsAngle')
    await page.waitForFunction(()=>window.lab)
    for(const [index,[angle,pose]] of [
      ['folds',frankSmile],['foldsAngle',frankSmile],['folds',broadSmile],
      ['folds',{...frankSmile,...muscleLooks.crooked}],['folds',microSmile],
      ['folds',{...profiles.Eliott,...broadSmile}],['foldsAngle',{...frankSmile,mode:'clay'}]
    ].entries()){
      const png=await page.evaluate(({angle,c})=>{
        lab.refresh(c)
        lab.setView(angle)
        const v=lab.controls
        v.target.y-=11
        v.object.position.y-=11
        v.update()
        lab.draw()
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{angle,c:{...profiles.Nova,mode:'skin',motion:false,...pose}})
      const input=await sharp(Buffer.from(png,'base64')).resize(w,h).png().toBuffer()
      await sharp(input).toFile(out+'/row-'+index+'-'+i+'.png')
      comparisons.push({input,top:48+(h+4)*index,left:472*i})
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
for(const [rows,file] of [[3,'docs/Commissures-09b.png'],[7,out+'/controle.png']]){
  const tile={width:940,height:48+(h+4)*rows,channels:3,background:'#191a1d'}
  await sharp({create:tile}).composite([{input:Buffer.from(caption),top:0,left:0},
    ...comparisons.filter(c=>c.top<tile.height)]).png().toFile(file)
}
