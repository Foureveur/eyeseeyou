import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'
import {muscleLooks,swapSmile} from '../src/smile-muscles.js'
import {profiles,eliottHair} from '../src/panel.js'
import {groomDefaults} from '../src/scalp.js'
const out='dist/etude06'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const current=pathToFileURL(path.resolve('EyeSeeYou.html')).href
const selection=process.argv.slice(2)
try{
  const page=await browser.newPage({viewport:{width:1290,height:879},offline:true,permissions:[]})
  page.setDefaultTimeout(13000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-1100))}})
  await page.goto(current+'?profile=Eliott&lab=smile&view=mouth')
  await page.waitForFunction(()=>window.lab)
  const {symmetric,subtle,crooked}=muscleLooks
  const opposite={...crooked}
  swapSmile(opposite)
  const extreme={...broadSmile,smileLeft:1.4,zygoLeft:1.6,cheekPullLeft:1.6,lipPressLeft:1.6,
    risoriusLeft:1.6,levatorLeft:1.6,smileRight:0,smileDelay:400}
  for(const k of ['Eliott','Nova']){
    const base={...profiles[k],...groomDefaults,...(k==='Eliott'?eliottHair:{}),mode:'skin',motion:false}
    const poses={sym:[symmetric],subtil:[subtle],coin:[crooked],inverse:[opposite],
      muscles:[{...crooked,mode:'muscle'}],peau:[crooked,'face'],argile:[{...crooked,mode:'clay'}],
      seul:[{smile:1,cheek:0,mouthOpen:0,part:0,smileRight:0}],
      biais:[crooked,'biais'],limite:[extreme],debut:[crooked,'mouth',.21],fin:[crooked,'mouth',.82]}
    for(const [id,[c,view='mouth',phase=null]] of Object.entries(poses)){
      const key=k+'-'+id
      if(selection.length&&!selection.includes(key))continue
      const pic=await page.evaluate(({c,view,phase})=>{
        lab.refresh(c)
        lab.previewSmile(phase)
        lab.setView(view==='face'?0:'mouth')
        const v=lab.controls
        if(view==='biais'){
          v.target.set(0,-59-6*c.masculine,15)
          v.object.position.set(132,1,160).add(v.target)
        }else if(view==='face'){
          v.target.set(0,-23,-5)
          v.object.position.set(0,0,434).add(v.target)
        }
        v.update()
        lab.draw()
        if(lab.renderer.getContext().getError())throw Error('Erreur GL')
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{c:{...base,...frankSmile,...c},view,phase})
      assert.deepEqual(errors,[])
      await writeFile(out+'/'+key+'.png',Buffer.from(pic,'base64'))
    }
    console.log(k,'06')
  }
}finally{await browser.close()}
