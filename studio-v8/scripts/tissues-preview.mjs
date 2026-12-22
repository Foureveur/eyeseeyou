import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {microSmile,frankSmile,smileSpan} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'

const browser=await chromium.launch({channel:'chrome'})
const views=[
  ['Micro', {...microSmile,...muscleLooks.subtle}],
  ['Lèvres jointes', {smile:.74,cheek:.07,part:0,mouthOpen:0,...muscleLooks.symmetric}],
  ['En coin', {...frankSmile,...muscleLooks.crooked}]
]
const width=1080,height=356,channels=3
const duration=Math.max(...views.map(([,c])=>smileSpan(c))),count=60
const frames=[],delay=[]
try{
  const page=await browser.newPage({viewport:{width:1080,height:800},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?profile=Nova&lab=smile')
  await page.waitForFunction(()=>window.lab)
  const label=Buffer.from(`<svg width="1080" height="48" xmlns="http://www.w3.org/2000/svg"><g font-family="Helvetica, sans-serif" font-size="17" fill="#ece6df" text-anchor="middle">${views.map(([name],i)=>'<text x="'+(180+i*360)+'" y="30">'+name+'</text>').join('')}</g></svg>`)
  for(let n=0;n<=count;n++){
    const ms=n*duration/count
    const shots=[{input:label,top:0,left:0}]
    for(const [i,[,c]] of views.entries()){
      const png=await page.evaluate(({c,t})=>{
        lab.refresh(c)
        lab.previewSmile(t)
        lab.controls.target.set(0,-49,21)
        lab.controls.object.position.set(0,0,214).add(lab.controls.target)
        lab.controls.update()
        lab.draw()
        if(lab.renderer.getContext().getError())throw Error('Erreur GL')
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{c,t:Math.min(1,ms/smileSpan(c))})
      const input=await sharp(Buffer.from(png,'base64')).resize(356,height-48).png().toBuffer()
      shots.push({input,top:48,left:2+360*i})
    }
    assert.deepEqual(errors,[])
    const frame=await sharp({create:{width,height,channels,background:'#191a1d'}})
      .composite(shots).removeAlpha().raw().toBuffer()
    frames.push(frame)
    delay.push(n===0?300:n===count?460:Math.round(duration/count))
    if([0,8,14,24,44,55].includes(n))
      await sharp(frame,{raw:{width,height,channels}}).png().toFile('dist/etude07/temps-'+n+'.png')
  }
}finally{await browser.close()}
assert.ok(frames.at(-1).equals(frames[0]))
const file='docs/Sourires-07.webp'
await sharp(Buffer.concat(frames),{raw:{width,height:frames.length*height,pageHeight:height,channels}})
  .webp({quality:90,effort:3,delay,loop:0}).toFile(file)
const meta=await sharp(file,{animated:true}).metadata()
assert.ok(meta.pages>=30&&meta.pageHeight===height)
console.log(file,meta.pages,'images distinctes',meta.delay.reduce((a,b)=>a+b),'ms')
