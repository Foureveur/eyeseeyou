// Fixed-camera WebGL captures. No resampling, relighting or change to the DOM.
// Run --before once while the original portable app is present, then --after
// after every rebuild. --plate only reassembles the captured PNG files.
import {chromium} from 'playwright'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {readFile, writeFile, mkdir, copyFile, constants} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'

const root='dist/skin', phase=process.argv[2]
assert.ok(['--before','--after','--plate'].includes(phase),'Choose --before, --after or --plate')
const before=phase==='--before'
const file=before?path.join(root,'reference.html'):'EyeSeeYou.html'
const out=path.join(root,before?'before':'after')
const viewport={width:1400,height:920}
const views={
  face:{target:[0,-9,-45],angle:0,d:654},
  regard:{target:[0,-6,9],angle:0,d:233},
  joue:{target:[-24,-15,15],angle:-12,d:148},
  paupiere:{target:[-29,-4,14],angle:-15,d:119,blink:1}
}
const lights={front:0,rasant:70}
const conditions=[]
for(const [id,pose] of Object.entries(views)){
  for(const [name,azimuth] of Object.entries(lights)){
    conditions.push({key:id+'-'+name,azimuth,blink:0,...pose})
  }
}
async function render(){
  await mkdir(out,{recursive:true})
  if(before)try{
    await copyFile('EyeSeeYou.html',file,constants.COPYFILE_EXCL)
  }catch(e){if(e.code!=='EEXIST')throw e}
  const manifest={viewport,conditions,sha256:createHash('sha256').update(await readFile(file)).digest('hex')}
  const browser=await chromium.launch({channel:'chrome'})
  const errors=[]
  try{
    const page=await browser.newPage({viewport,permissions:[],offline:true,deviceScaleFactor:1})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto(pathToFileURL(path.resolve(file)).href)
    await page.waitForFunction(()=>window.lab,{},{timeout:13000})
    const frames=[]
    for(const cond of conditions){
      const {png,width,height,gl,position}=await page.evaluate(({target,angle,d,azimuth,blink})=>{
        const {controls,renderer,canvas}=lab
        lab.refresh({mode:'skin',motion:false,azimuth,blink,x:0,y:0,focal:23,smile:0,cheek:0,frown:0,lift:0,part:0})
        const a=angle*Math.PI/180
        controls.target.fromArray(target)
        controls.object.position.set(Math.sin(a)*d,5,Math.cos(a)*d).add(controls.target)
        controls.update()
        lab.draw()
        return {png:canvas.toDataURL('image/png').split(',')[1],width:canvas.width,height:canvas.height,
                gl:renderer.getContext().getError(),position:controls.object.position.toArray()}
      },cond)
      assert.equal(gl,0)
      frames.push({width,height,position})
      await writeFile(path.join(out,cond.key+'.png'),Buffer.from(png,'base64'))
      console.log(cond.key,width,height)
    }
    assert.deepEqual(errors,[])
    manifest.frames=frames
    await writeFile(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2))
  }finally{await browser.close()}
}
if(phase!=='--plate')await render()

if(!before){
  const prior=JSON.parse(await readFile(path.join(root,'before','manifest.json'),'utf8'))
  const manifest=JSON.parse(await readFile(path.join(root,'after','manifest.json'),'utf8'))
  for(const key of ['viewport','conditions','frames'])assert.deepEqual(manifest[key],prior[key])
  const width=920,gap=4,title=64
  const rows=[
    ['face-front','01   /   VISAGE   ·   LUMIÈRE FRONTALE',0,920],
    ['joue-front','02   /   JOUE ET NEZ   ·   LUMIÈRE FRONTALE',0,920],
    ['paupiere-rasant','03   /   PAUPIÈRE FERMÉE   ·   LUMIÈRE RASANTE',165,580]
  ]
  const parts=[]
  let top=0
  for(const [file,caption,y,height] of rows){
    for(const [i,dir] of ['before','after'].entries()){
      const input=await sharp(path.join(root,dir,file+'.png'))
        .extract({left:Math.floor((manifest.frames[0].width-width)/2),top:y,width,height}).png().toBuffer()
      const left=i*(width+gap)
      const label=Buffer.from(`<svg width="${width}" height="${title}" xmlns="http://www.w3.org/2000/svg"><text x="20" y="40" font-size="18" fill="#ecddc9" font-family="Helvetica, sans-serif" letter-spacing="1.2">${caption}</text><text x="${width-22}" y="40" text-anchor="end" font-size="18" fill="#f4c597" font-family="Helvetica, sans-serif" letter-spacing="2">${i?'APRÈS':'AVANT'}</text></svg>`)
      parts.push({input:label,top,left},{input,top:top+title,left})
    }
    top+=title+height+gap
  }
  await sharp({create:{width:width*2+gap,height:top-gap,channels:3,background:'#1c1d21'}})
    .composite(parts).png().toFile(path.join(root,'Comparaison.png'))

  // Keep the eye and cheek at native resolution in the small comparison.
  const tiles=[]
  const side=680
  for(const [i,dir] of ['before','after'].entries()){
    const left=i*(side+gap)
    const input=await sharp(path.join(root,dir,'joue-front.png'))
      .extract({left:241,top:25,width:side,height:side}).png().toBuffer()
    const label=Buffer.from(`<svg width="${side}" height="${title}" xmlns="http://www.w3.org/2000/svg"><text x="22" y="40" font-size="21" fill="#f4c597" font-family="Helvetica, sans-serif" letter-spacing="2">${i?'APRÈS':'AVANT'}</text></svg>`)
    tiles.push({input:label,top:0,left},{input,top:title,left})
  }
  await sharp({create:{width:side*2+gap,height:side+title,channels:3,background:'#1c1d21'}})
    .composite(tiles).png().toFile(path.join(root,'Detail.png'))
}
