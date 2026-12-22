import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'
import {profiles,eliottHair} from '../src/panel.js'
import {groomDefaults} from '../src/scalp.js'
const out='dist/etude05'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const current=pathToFileURL(path.resolve('EyeSeeYou.html')).href
const selection=process.argv.slice(2)
try{
  for(const old of process.env.BASELINE?[true,false]:[false]){
    const page=await browser.newPage({viewport:{width:1280,height:879},offline:true,permissions:[]})
    page.setDefaultTimeout(13000)
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-1100))}})
    if(old)await page.setContent(await readFile(process.env.BASELINE,'utf8'),{waitUntil:'domcontentloaded'})
    else await page.goto(current+'?profile=Eliott&lab=smile&view=mouth')
    await page.waitForFunction(()=>window.lab)
    for(const k of ['Eliott','Nova']){
      const base={...profiles[k],...groomDefaults,...(k==='Eliott'?eliottHair:{}),mode:'skin',motion:false}
      const wide={...broadSmile,jawOpen:.62}
      const poses={repos:[{}],doux:[{smile:.54,cheek:.06,part:.06}],franc:[frankSmile],
        large:[broadSmile],ouvert:[wide],jour:[{...wide,tongueLift:.63,tongueReach:.3,oralBounce:1.55}],
        quart:[frankSmile,36],profil:[broadSmile,75],biais:[wide,-46],coin:[frankSmile,17,'coin'],
        tete:[frankSmile,0,'face'],argile:[{...frankSmile,mode:'clay'},19],coupe:[{...wide,mode:'split',cut:0},28]}
      if(!old)Object.assign(poses,{interne:[{...wide,mode:'oral'},8,'oral'],interne2:[{...frankSmile,mode:'oral'},-45,'oral'],
        dessus:[{...wide,mode:'oral'},0,'top'],extreme:[{...wide,gumHeight:1,tongueLift:1,mode:'oral'},0,'oral']})
      for(const [id,[c,a=0,view='mouth']] of Object.entries(poses)){
        const key=k+'-'+id
        if(selection.length&&!selection.includes(key))continue
        const pic=await page.evaluate(({c,a,view})=>{
          lab.refresh(c)
          lab.setView(view==='face'?0:view==='oral'?'oral':'mouth')
          const v=lab.controls
          const t=a*Math.PI/180
          if(view==='coin'){
            v.target.set(17,-58-6*c.masculine,24)
            v.object.position.set(Math.sin(t)*107,0,Math.cos(t)*107).add(v.target)
          }else if(view==='top'){
            v.target.set(0,-62-6*c.masculine,-6)
            v.object.position.set(0,55,192).add(v.target)
          }else if(a!==0){
            v.target.set(0,-59-6*c.masculine,view==='oral'?-3:15)
            v.object.position.set(Math.sin(t)*218,3,Math.cos(t)*218).add(v.target)
          }
          v.update()
          lab.draw()
          assertWebGL()
          return lab.canvas.toDataURL('image/png').split(',')[1]
          function assertWebGL(){if(lab.renderer.getContext().getError())throw Error('Erreur GL')}
        },{c:{...base,...c},a,view})
        assert.deepEqual(errors,[])
        await writeFile(out+'/'+(old?'old-':'')+key+'.png',Buffer.from(pic,'base64'))
      }
      console.log(k,old?'04':'05')
    }
    await page.close()
  }
}finally{await browser.close()}
