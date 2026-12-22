// node scripts/held-preview.mjs [--motion]
// Both views sample the same pose of the live clay. No editor overlays,
// intermediate files, scripted handle positions or image interpolation.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {smileSpan} from '../src/smile-cycle.js'

const preset={
  mode:'clay',motion:false,slipMap:false,strainMap:false,focal:23,
  smileStyle:'held',restraint:.82,smile:.78,cheek:.10,part:.18,mouthOpen:.40,
  smileDelay:85,smileRelease:-45
}
const poses=[
  ['Repos',0],['Ébauche',.15],['Retenue',.31],
  ['Relâchement',.48],['Sourire franc',.65],['Retour au repos',.86]
]
const views=[
  {angle:0,x:0,y:-49,z:20,distance:226},
  {angle:-38,x:-8,y:-49,z:18,distance:226}
]
const paper='#18191c',ink='#f2eee9',warm='#f4c597',grey='#c6c6c8'
const margin=20,gap=6,header=59,caption=47,footer=54

async function capture(page,phase,width,height){
  const pair=await page.evaluate(({views,phase})=>{
    const {canvas,controls}=lab
    lab.previewSmile(phase)
    return views.map(({angle,x,y,z,distance})=>{
      const a=angle*Math.PI/180
      controls.target.set(x,y,z)
      controls.object.position.set(Math.sin(a),.018,Math.cos(a)).multiplyScalar(distance).add(controls.target)
      controls.update()
      lab.draw()
      if(lab.renderer.getContext().getError())throw Error('Erreur WebGL')
      return canvas.toDataURL('image/png').split(',')[1]
    })
  },{views,phase})
  return Promise.all(pair.map(png=>sharp(Buffer.from(png,'base64'))
    .resize(width,height,{fit:'cover',position:'centre'})
    .flatten({background:'#313236'}).removeAlpha().raw().toBuffer()))
}

async function board(page){
  const width=468,height=312,raw={width,height,channels:3}
  const columns=3,stride=caption+height*2+gap
  const w=2*margin+columns*width+(columns-1)*gap,h=header+stride*2+footer
  const labels=[],images=[]
  let rest
  for(const [index,[name,phase]] of poses.entries()){
    const pair=await capture(page,phase,width,height)
    if(!index)rest=pair
    if(index>0&&index<5)assert.ok(pair.every((frame,i)=>!frame.equals(rest[i])),'Pose sans effet — '+name)
    const left=margin+(index%columns)*(width+gap)
    const top=header+Math.floor(index/columns)*stride+caption
    pair.forEach((input,j)=>images.push({input,raw,left,top:top+j*(height+gap)}))
    labels.push(`<g transform="translate(${left} ${top-15})">
      <text font-size="16" fill="${warm}">0${index+1}</text>
      <text x="34" font-size="20">${name}</text>
      <text x="${width-10}" text-anchor="end" font-size="16" fill="${grey}">${Math.round(100*phase)} %</text>
    </g>`)
  }
  const end=await capture(page,1,width,height)
  assert.ok(end.every((frame,i)=>frame.equals(rest[i])),'Le visage ne retrouve pas la pose initiale')
  const lettering=Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
    <g font-family="Helvetica, sans-serif" fill="${ink}">
      <text x="${margin}" y="41" font-size="30">Sourire retenu</text>
      <text x="${w-margin}" y="39" text-anchor="end" font-size="16" letter-spacing="3" fill="${warm}">EYESEEYOU  /  12</text>
      <path d="M${margin} 59H${w-margin}" stroke="#45464b"/>
      ${labels.join('')}
      <text x="${margin}" y="${h-19}" font-size="17" fill="${grey}">Les pourcentages indiquent la progression du geste. Chaque paire montre le même instant de face et de trois quarts.</text>
      <text x="${w-margin}" y="${h-19}" text-anchor="end" font-size="14" letter-spacing="2" fill="${grey}">NOVA  /  ARGILE</text>
    </g></svg>`)
  const file='docs/Retenue-12.png'
  await sharp({create:{width:w,height:h,channels:3,background:paper}})
    .composite([{input:lettering,top:0,left:0},...images]).png().toFile(file)
  console.log(file,w,h)
}

async function loop(page){
  // Sample at approximately 25 Hz. Round the cumulative timestamps so
  // the clip follows the rig's duration even with asymmetric timings.
  const duration=Math.round(smileSpan(preset)),count=Math.round(duration/40)
  const width=384,height=256,raw={width,height,channels:3}
  const frame={width:2*width+gap,height,channels:3},frames=[],delay=[]
  for(let n=0;n<=count;n++){
    const pair=await capture(page,n/count,width,height)
    const layers=pair.map((input,j)=>({input,raw,left:j*(width+gap),top:0}))
    const pixels=await sharp({create:{...frame,background:paper}})
      .composite(layers).removeAlpha().raw().toBuffer()
    if(n===count){
      assert.ok(pixels.equals(frames[0]),'La boucle ne se raccorde pas au repos')
      break
    }
    frames.push(pixels)
    delay.push(Math.round((n+1)*duration/count)-Math.round(n*duration/count))
  }
  delay[0]+=620
  // Lossless encoding avoids block artifacts on very smooth gradients.
  // Limit peak storage to the final, verified output on disk.
  const strip=Buffer.concat(frames)
  frames.length=0
  let data
  for(const scale of [1,.85,.7]){
    const encoder=sharp(strip,{raw:{...frame,pageHeight:height,height:height*count}})
    if(scale<1)encoder.resize(Math.round(frame.width*scale),Math.round(height*scale),{fit:'fill'})
    data=await encoder.webp({lossless:true,effort:2,delay,loop:0}).toBuffer()
    if(data.length<6_000_000)break
  }
  const meta=await sharp(data,{animated:true}).metadata()
  const ms=meta.delay.reduce((a,b)=>a+b,0)
  assert.ok(meta.pages>count*.6&&meta.loop===0&&ms===duration+620)
  const file='docs/Retenue-12.webp'
  await writeFile(file,data)
  console.log(file,meta.width,meta.pageHeight,meta.pages,'images',ms,'ms',data.length,'octets')
}

await mkdir('docs',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1265,height:816},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?profile=Nova')
  await page.waitForFunction(()=>window.lab?.previewSmile)
  await page.evaluate(preset=>{
    lab.refresh(preset)
    if(lab.handles?.active||lab.c.smileStyle!=='held')throw Error('Sourire retenu indisponible')
  },preset)
  await board(page)
  if(process.argv.includes('--motion'))await loop(page)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
