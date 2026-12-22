// Capture the same physical time from two cameras. The UI and the preview
// use the same local muscle clocks, including their release offsets.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {frankSmile,sampleSmile,smileSpan} from '../src/smile-cycle.js'
import {muscleLooks,smileMuscles} from '../src/smile-muscles.js'

const out='dist/etude06'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[],frames=[],delay=[]
const target={...frankSmile,...muscleLooks.crooked},duration=smileSpan(target)
const count=60,width=932,height=422,channels=3
function legend(t){
  const {left,right}=smileMuscles({...target,...sampleSmile(target,t)})
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="548" height="62">
    <g fill="#e2dbd4" font-family="Helvetica, sans-serif" font-size="15">
    <text x="20" y="23">Gauche</text><text x="528" y="23" text-anchor="end">Droite</text>
    <text x="274" y="23" text-anchor="middle" fill="#d9b795">+${target.smileDelay} ms à droite</text></g>
    <rect x="20" y="36" width="246" height="4" fill="#424347"/>
    <rect x="282" y="36" width="246" height="4" fill="#424347"/>
    <rect x="${266-215*left.pull}" y="36" width="${215*left.pull}" height="4" fill="#e5b58c"/>
    <rect x="282" y="36" width="${215*right.pull}" height="4" fill="#e5b58c"/>
  </svg>`)
}
try{
  const page=await browser.newPage({viewport:{width:1250,height:910},offline:true,permissions:[]})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(pathToFileURL(path.resolve('EyeSeeYou.html')).href+'?profile=Eliott&lab=smile&nuance=crooked')
  await page.waitForFunction(()=>window.lab)
  for(let n=0;n<=count;n++){
    const t=n/count
    const [main,close]=await page.evaluate(t=>{
      const controls=lab.controls
      lab.previewSmile(t)
      function capture(x,y,z,lookY,lookZ){
        controls.target.set(0,lookY,lookZ)
        controls.object.position.set(x,y,z).add(controls.target)
        controls.update()
        lab.draw()
        if(lab.renderer.getContext().getError())throw Error('Erreur GL')
        return lab.canvas.toDataURL('image/png').split(',')[1]
      }
      return [capture(-56,6,412,-21,-7),capture(0,0,180,-67.5,23)]
    },t)
    assert.deepEqual(errors,[])
    const photo=(data,w,h)=>sharp(Buffer.from(data,'base64')).resize(w,h,{fit:'cover'})
      .flatten({background:'#28292c'}).png().toBuffer()
    const frame=await sharp({create:{width,height,channels,background:'#191a1d'}})
      .composite([{left:0,top:0,input:await photo(main,380,height)},
        {left:384,top:0,input:await photo(close,548,height-62)},
        {left:384,top:height-62,input:legend(t)}])
      .removeAlpha().raw().toBuffer()
    frames.push(frame)
    delay.push(n===0?300:n===count?460:Math.round(duration/count))
    if([0,5,10,14,18,28,40,50,59].includes(n))
      await sharp(frame,{raw:{width,height,channels}}).png().toFile(out+'/apercu-'+n+'.png')
  }
}finally{await browser.close()}
assert.ok(frames.at(-1).equals(frames[0]),'Le geste doit retrouver le repos')
const file='docs/Sourire-06.webp'
await sharp(Buffer.concat(frames),{raw:{width,height:frames.length*height,pageHeight:height,channels}})
  .webp({quality:87,effort:3,delay,loop:0}).toFile(file)
const meta=await sharp(file,{animated:true}).metadata()
assert.ok(meta.pages>=30&&meta.pageHeight===height)
console.log(file,meta.pages,'images distinctes',meta.delay.reduce((a,b)=>a+b),'ms')
