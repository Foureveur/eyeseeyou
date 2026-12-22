// Baseline: extract the study 09 standalone to dist/etude09b/09.html.
// node scripts/mouth-preview.mjs --check > /tmp/sourire.png   (one peak frame)
// node scripts/mouth-preview.mjs --film   (297 PNGs at 25 Hz plus the first loop as WebP)
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'
import {profiles} from '../src/panel.js'
import {muscleLooks} from '../src/smile-muscles.js'

const check=process.argv.includes('--check'),out='dist/etude09b'
const raw={width:900,height:864,channels:3}
const shots=[
  ['Sourire franc',frankSmile,muscleLooks.symmetric],
  ['Sourire large',broadSmile,muscleLooks.symmetric],
  ['Sourire en coin',frankSmile,muscleLooks.crooked]
]
const title=caption=>Buffer.from(`<svg width="900" height="100" xmlns="http://www.w3.org/2000/svg">
  <g font-family="Helvetica, sans-serif" fill="#eee9e4">
    <text x="14" y="39" font-size="29">${caption}</text>
    <text x="882" y="37" text-anchor="end" font-size="18" letter-spacing="3" fill="#d4ab8b">EYESEEYOU</text>
    <path d="M14 58H886" stroke="#424448"/>
    <text x="14" y="88" font-size="21">Avant · 09</text>
    <text x="466" y="88" font-size="21">Après · 09b</text>
  </g></svg>`)

// Both angles sample exactly the same mesh at each step. Set the view
// presets once and save the camera transforms to avoid repeated edits.
async function setup(page,pose){
  await page.evaluate(c=>{
    lab.refresh(c)
    const v=lab.controls
    window.shots=['folds','foldsAngle'].map(angle=>{
      lab.setView(angle)
      v.target.y-=11
      v.object.position.y-=11
      v.update()
      return {p:v.object.position.clone(),q:v.object.quaternion.clone()}
    })
  },{...profiles.Nova,...pose,mode:'skin',motion:false,slipMap:false,strainMap:false})
}

async function column(page,index,phase){
  const frames=await page.evaluate(t=>window.shots.map(({p,q},i)=>{
    const camera=lab.controls.object
    camera.position.copy(p)
    camera.quaternion.copy(q)
    if(i===0)lab.previewSmile(t)
    else lab.draw()
    if(lab.renderer.getContext().getError())throw Error('Erreur GL')
    return lab.canvas.toDataURL('image/png').split(',')[1]
  }),phase)
  return Promise.all(frames.map(async(png,i)=>({
    // Crop past the eye sockets. Leave room in front of the oblique lip.
    input:await sharp(Buffer.from(png,'base64')).resize(560,475)
      .extract({left:i===0?56:96,top:58,width:448,height:380}).png().toBuffer(),
    top:100+i*384,left:452*index
  })))
}

const count=64,peak=30,frames=[],delay=[]
let serial=0
if(!check)await mkdir(out+'/film',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const errors=[]
  const pages=await Promise.all([out+'/09.html','EyeSeeYou.html'].map(async file=>{
    const page=await browser.newPage({viewport:{width:1290,height:742},permissions:[],offline:true})
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(pathToFileURL(resolve(file)).href+'?profile=Nova&lab=smile&view=foldsAngle')
    await page.waitForFunction(()=>window.lab)
    return page
  }))
  for(const [index,[caption,pose,look]] of shots.entries()){
    if(check&&index>0)break
    await Promise.all(pages.map(page=>setup(page,{...pose,...look})))
    const label={input:title(caption),top:0,left:0}
    let first
    for(let n=check?peak:0;n<=count;n++){
      const cols=await Promise.all(pages.map((page,i)=>column(page,i,n/count)))
      assert.deepEqual(errors,[])
      const frame=await sharp({create:{...raw,background:'#191a1d'}})
        .composite([label,...cols.flat()]).removeAlpha().raw().toBuffer()
      const png=await sharp(frame,{raw}).png().toBuffer()
      if(check){
        process.stdout.write(png)
        break
      }
      if(n===0)first=frame
      if(n===count)assert.ok(first.equals(frame),'La boucle doit retrouver sa pose de repos')
      const repeat=n===0?10:n===count?12:n===peak?15:1
      if(index===0){
        frames.push(frame)
        delay.push(40*repeat)
      }
      for(let j=0;j<repeat;j++)await writeFile(out+'/film/'+(serial++)+'.png',png)
    }
    if(!check)console.log(caption,serial)
  }
}finally{await browser.close()}
if(!check){
  assert.equal(serial,297)
  const file='docs/Sourire-09b.webp'
  await sharp(Buffer.concat(frames),{raw:{...raw,height:frames.length*raw.height,pageHeight:raw.height}})
    .webp({quality:90,effort:3,delay,loop:0}).toFile(file)
  const meta=await sharp(file,{animated:true}).metadata()
  assert.ok(meta.pages>=45&&meta.pageHeight===raw.height)
  assert.equal(meta.delay.reduce((a,b)=>a+b),3960)
  console.log(file,meta.pages,'images distinctes')
}
