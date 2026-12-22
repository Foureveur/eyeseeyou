// Capture the same vertices, camera and lighting in each material.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {frankSmile,smileSpan} from '../src/smile-cycle.js'

const views=[
  ['Sans simulation', 'clay', true, false],
  ['Avec simulation', 'clay', false, false],
  ['Compression', 'skin', false, true],
  ['Peau simulée', 'skin', false, false]
]
const w=448,h=360,bar=42,gap=4,width=w*2+gap,height=2*(bar+h),channels=3
const count=48,frames=[],delay=[]
const raw={width,height,channels}
const out='dist/etude08'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1135,height:720},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?profile=Nova&lab=smile&view=foldsAngle')
  await page.waitForFunction(()=>window.lab)
  await page.evaluate(pose=>{
    lab.refresh({...pose,motion:false})
    lab.setView('foldsAngle')
  },frankSmile)
  const headers=views.map(([name],i)=>({
    left:(w+gap)*(i%2),top:(h+bar)*Math.floor(i/2),
    input:Buffer.from(`<svg width="${w}" height="${bar}" xmlns="http://www.w3.org/2000/svg">
    <g font-family="Helvetica, sans-serif" fill="#efe9e2">
    <text x="14" y="28" font-size="21">${name}</text>
    ${i===2?['10','23','40+'].map((v,n)=>`<circle cx="${230+71*n}" cy="22" r="5" fill="${['#49cad8','#ffb74e','#f95635'][n]}"/><text x="${240+71*n}" y="27" font-size="15">${v} %</text>`).join(''):''}
    </g></svg>`)}))
  for(let n=0;n<=count;n++){
    const shots=[...headers]
    await page.evaluate(t=>lab.previewSmile(t),n/count)
    for(const [i,[,mode,bypassTissue,strainMap]] of views.entries()){
      const png=await page.evaluate(opts=>{
        lab.refresh(opts)
        if(lab.renderer.getContext().getError())throw Error('Erreur GL')
        return lab.canvas.toDataURL('image/png').split(',')[1]
      },{mode,bypassTissue,strainMap})
      const input=await sharp(Buffer.from(png,'base64')).resize(w,h).png().toBuffer()
      shots.push({input,top:headers[i].top+bar,left:headers[i].left})
    }
    assert.deepEqual(errors,[])
    const frame=await sharp({create:{...raw,background:'#191a1d'}})
      .composite(shots).removeAlpha().raw().toBuffer()
    frames.push(frame)
    delay.push(n===0?300:n===count?460:n===22?360:Math.round(smileSpan(frankSmile)/count))
    if([0,8,14,22,36,43].includes(n))
      await sharp(frame,{raw}).png().toFile(n===22?'docs/Plis-08.png':out+'/pli-'+n+'.png')
  }
}finally{await browser.close()}
assert.ok(frames.at(-1).equals(frames[0]))
const file='docs/Plis-08.webp'
await sharp(Buffer.concat(frames),{raw:{...raw,height:frames.length*height,pageHeight:height}})
  .webp({quality:90,effort:3,delay,loop:0}).toFile(file)
const meta=await sharp(file,{animated:true}).metadata()
assert.ok(meta.pages>=30&&meta.pageHeight===height)
console.log(file,meta.pages,'images distinctes',meta.delay.reduce((a,b)=>a+b),'ms')
