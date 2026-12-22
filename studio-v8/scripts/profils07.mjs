import {chromium} from 'playwright'
import {mkdir,writeFile,access} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'
import {profiles} from '../src/panel.js'
import {noses} from '../src/nose.js'

const out='dist/etude07'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const selection=process.argv.slice(2)
try{
  const page=await browser.newPage({viewport:{width:1290,height:879},offline:true,permissions:[]})
  page.setDefaultTimeout(16000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-1100))}})
  for(const study of ['07','06']){
    const file=study==='07'?'EyeSeeYou.html':out+'/06.html'
    try{await access(file)}catch{continue}
    await page.goto(pathToFileURL(path.resolve(file)).href+'?profile=Nova&lab=smile')
    await page.waitForFunction(()=>window.lab)
    async function shot(key,look,view,phase=null){
      if(selection.length&&!selection.includes(key))return
      const pic=await page.evaluate(({c,view,phase})=>{
        lab.refresh(c)
        lab.previewSmile(phase)
        const v=lab.controls
        if(view==='oblique'){
          lab.setView('mouth')
          v.target.set(0,-50-6*c.masculine,18)
          v.object.position.set(123,9,180).add(v.target)
        }else if(view==='cheek'){
          lab.setView('mouth')
          v.target.set(0,-43-6*c.masculine,20)
          v.object.position.set(0,0,254).add(v.target)
        }else lab.setView(view)
        v.update()
        lab.draw()
        if(lab.renderer.getContext().getError())throw Error('Erreur GL')
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{c:{...profiles.Nova,mode:'skin',motion:false,...look},view,phase})
      assert.deepEqual(errors,[])
      await writeFile(out+'/'+key+'.png',Buffer.from(pic,'base64'))
    }
    if(study==='07')for(const [id,nose] of Object.entries(noses)){
      for(const [suffix,angle] of Object.entries({face:'nose',angle:'noseAngle',profil:'noseSide',bas:'noseBelow'})){
        await shot(id+'-'+suffix,{...nose,mode:suffix==='bas'?'skin':'clay'},angle)
      }
      await shot(id+'-peau',nose,'noseAngle')
    }
    for(const k of ['Nova','Eliott']){
      for(const [action,pose] of Object.entries({ferme:{smile:.74,cheek:.07},micro:{smile:.18,cheek:.02,...muscleLooks.subtle},coin:{...frankSmile,...muscleLooks.crooked},franc:frankSmile,large:broadSmile,calme:{}})){
        const key=study+'-'+k+'-'+action
        const base={...profiles[k],...pose}
        await shot(key,base,'cheek')
        await shot(key+'-argile',{...base,mode:'clay'},'oblique')
        await shot(key+'-bouche',base,'mouth')
      }
    }
    console.log('Étude',study,'terminée')
  }
}finally{await browser.close()}
