import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {frankSmile,microSmile,broadSmile} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'
import {profiles} from '../src/panel.js'

const browser=await chromium.launch({channel:'chrome'})
const file=pathToFileURL(path.resolve('EyeSeeYou.html')).href
const id=process.argv[2]||'v1'
try{
 const page=await browser.newPage({viewport:{width:1150,height:725},offline:true,permissions:[]})
 page.on('pageerror',err=>console.log(err.message))
 await page.goto(file+'?profile=Nova&lab=smile&view=foldsAngle')
 await page.waitForFunction(()=>window.lab)
 for(const [name,look,v,t] of [
  ['peak',{},'foldsAngle',.47],['rise',{},'foldsAngle',.22],['release',{},'foldsAngle',.76],
  ['oblique',{fatViscosity:310,fatSkinSlip:.75,fatMuscleSlip:.2},'foldsAngle',.72],
  ['crooked',{...muscleLooks.crooked},'folds',.45],
  ['eli',{...profiles.Eliott,...broadSmile},'folds',.45],
  ['micro',{...microSmile},'foldsAngle',.35]
 ]){
  for(const [suffix,opts] of [['clay',{}],['off',{bypassFat:true}],['slip',{slipMap:true}],['skin',{mode:'skin'}],['fat',{mode:'fat'}]]){
   const key=id+'-'+name+'-'+suffix
   const result=await page.evaluate(({c,v,t})=>{
    lab.refresh(c)
    lab.setView(v)
    lab.previewSmile(t)
    return {image:lab.canvas.toDataURL('image/png').split(',')[1],stats:lab.rig.tissue.fat.stats,pose:lab.rig.tissue.stats}
   },{c:{...profiles.Nova,...frankSmile,...look,mode:'clay',motion:false,slipMap:false,bypassFat:false,...opts},v,t})
   await writeFile('dist/etude09/'+key+'.png',Buffer.from(result.image,'base64'))
   if(suffix==='slip')console.log(key,result.stats.peak.toFixed(3),result.pose.volumeAfter.toFixed(4))
  }
 }
}finally{await browser.close()}
