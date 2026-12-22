// Offline comparison. --film also writes the three sequences for an H.264 encode.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {frankSmile} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'

const film=process.argv.includes('--film')
const out='dist/etude09/film',count=64
const raw={width:900,height:864,channels:3}
const shots=[
  ['Sourire franc','foldsAngle',muscleLooks.symmetric,90],
  ['Effet de la viscosité','foldsAngle',muscleLooks.symmetric,300],
  ['Sourire en coin','folds',muscleLooks.crooked,90]
]
const svg=elements=>Buffer.from(`<svg width="900" height="864" xmlns="http://www.w3.org/2000/svg"><g font-family="Helvetica, sans-serif" fill="#eee9e4">${elements}</g></svg>`)
const frames=[],delay=[]
let serial=0
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1135,height:720},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?profile=Nova&lab=smile&view=foldsAngle')
  await page.waitForFunction(()=>window.lab)
  for(const [index,[caption,view,pose,ms]] of shots.entries()){
    if(!film&&index>0)break
    await page.evaluate(({pose,view})=>{
      lab.refresh({...pose,motion:false,slipMap:false,strainMap:false})
      lab.setView(view)
    },{pose:{...frankSmile,...pose},view})
    const labels=svg(`
      <text x="14" y="39" font-size="29">${caption}</text>
      <text x="882" y="37" text-anchor="end" font-size="18" letter-spacing="3" fill="#d4ab8b">EYESEEYOU  /  09</text>
      <path d="M14 58H886" stroke="#424448"/>
      <g font-size="21">
      <text x="14" y="88">${index===1?'Graisse mobile · 0 ms':'Support fixe'}</text>
      <text x="466" y="88">Graisse mobile · ${ms} ms</text>
      <text x="14" y="490">Glissement · mm</text>
      <text x="466" y="490">Peau · ${ms} ms</text>
      </g>
      ${['0,25','0,58','1+'].map((v,n)=>`<circle cx="${230+74*n}" cy="484" r="5" fill="${['#49cad8','#ffb74e','#f95635'][n]}"/><text x="${240+74*n}" y="490" font-size="16">${v}</text>`).join('')}`)
    let first
    for(let n=0;n<=count;n++){
      const layers=[{input:labels,left:0,top:0}]
      await page.evaluate(t=>lab.previewSmile(t),n/count)
      for(const [i,opts] of [
        index===1?{fatViscosity:0}:{bypassFat:true},{},{slipMap:true},{mode:'skin'}
      ].entries()){
        const png=await page.evaluate(opts=>{
          lab.refresh(opts)
          if(lab.renderer.getContext().getError())throw Error('Erreur GL')
          return lab.canvas.toDataURL('image/png').split(',')[1]
        },{mode:'clay',bypassFat:false,fatViscosity:ms,slipMap:false,...opts})
        const input=await sharp(Buffer.from(png,'base64')).resize(448,360).png().toBuffer()
        layers.push({input,top:i<2?102:504,left:i%2?452:0})
      }
      assert.deepEqual(errors,[])
      const frame=await sharp({create:{...raw,background:'#191a1d'}})
        .composite(layers).removeAlpha().raw().toBuffer()
      if(n===0)first=frame
      if(n===count)assert.ok(first.equals(frame))
      const repeat=n===0?10:n===count?12:n===30?15:1
      if(index===0){
        frames.push(frame)
        delay.push(40*repeat)
        if(n===30)await sharp(frame,{raw}).png().toFile('docs/Graisse-09.png')
      }
      if(film){
        const png=await sharp(frame,{raw}).png().toBuffer()
        for(let l=0;l<repeat;l++)await writeFile(out+'/'+(serial++)+'.png',png)
      }
    }
    console.log(caption,serial)
  }
}finally{await browser.close()}
const file='docs/Graisse-09.webp'
await sharp(Buffer.concat(frames),{raw:{...raw,height:frames.length*raw.height,pageHeight:raw.height}})
  .webp({quality:90,effort:3,delay,loop:0}).toFile(file)
const meta=await sharp(file,{animated:true}).metadata()
assert.ok(meta.pages>=45&&meta.pageHeight===raw.height)
console.log(file,meta.pages,'images distinctes',meta.delay.reduce((a,b)=>a+b),'ms')
