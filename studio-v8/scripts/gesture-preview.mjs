// Render a silent, looping WebP directly from the live skin and teeth.
// The timeline is sampled deterministically, independently of GPU speed.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {smileDuration,broadSmile} from '../src/smile-cycle.js'

const oral=process.argv.includes('--oral')
const background='#222226',dir=oral?'dist/etude05/':'dist/etude04/'
const browser=await chromium.launch({channel:'chrome'})
const frames=[],delay=[]
const count=55,width=oral?960:896,height=oral?350:430
try{
  await mkdir(dir,{recursive:true})
  const page=await browser.newPage({viewport:{width:1250,height:910},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?profile=Eliott&lab=smile')
  await page.waitForFunction(()=>window.lab)
  if(oral)await page.evaluate(preset=>lab.refresh(preset),{...broadSmile,jawOpen:.32})
  for(let n=0;n<=count;n++){
    const [head,mouth]=await page.evaluate(({t,oral})=>{
      const shot=()=>lab.canvas.toDataURL('image/png').split(',')[1]
      const controls=lab.controls
      lab.previewSmile(t)
      if(oral){
        const render=(mode,x,y,z,lookY,lookZ)=>{
          lab.refresh({mode})
          controls.target.set(0,lookY,lookZ)
          controls.object.position.set(x,y,z).add(controls.target)
          controls.update()
          lab.draw()
          if(lab.renderer.getContext().getError())throw Error('Erreur de rendu')
          return shot()
        }
        return [render('skin',-15,0,180,-67.5,23),render('oral',-79,29,212,-69,-3)]
      }
      lab.setView(-18)
      controls.target.set(0,-17,-8)
      controls.object.position.set(-140,-14,423)
      controls.update()
      lab.draw()
      const head=shot()
      lab.setView('mouth')
      const detail=shot()
      if(lab.renderer.getContext().getError())throw Error('Erreur de rendu')
      return [head,detail]
    },{t:n/count,oral})
    const split=oral?510:374
    assert.deepEqual(errors,[])
    const picture=await sharp({create:{width,height,channels:3,background:'#131315'}})
      .composite(await Promise.all([[head,0,split],[mouth,split+4,width-split-4]].map(async([data,left,w])=>({
        left,top:0,input:await sharp(Buffer.from(data,'base64')).resize(w,height,{fit:'cover'})
          .flatten({background}).png().toBuffer()
      }))))
      .removeAlpha().raw().toBuffer()
    frames.push(picture)
    delay.push(n===0?350:n===count?550:smileDuration/count)
    if([0,8,14,24,32,41,50,55].includes(n))await sharp(picture,{raw:{width,height,channels:3}}).png().toFile(dir+'f'+n+'.png')
  }
}finally{await browser.close()}
assert.ok(frames.at(-1).equals(frames[0]),'La pose doit revenir au repos')
const file=oral?'docs/Sourire-05.webp':'docs/Sourire-04.webp'
await sharp(Buffer.concat(frames),{raw:{width,height:frames.length*height,pageHeight:height,channels:3}})
  .webp({quality:86,effort:3,delay,loop:0}).toFile(file)
const meta=await sharp(file,{animated:true}).metadata()
assert.ok(meta.pages>=30&&meta.pageHeight===height)
console.log(file,meta.pages,'images distinctes',meta.delay.reduce((a,b)=>a+b),'ms')
