import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
const [name='a',...frames]=process.argv.slice(2)
await mkdir('dist/review',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:1152,height:720}})
 page.on('pageerror',e=>console.log('ERROR',e.stack)).on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(-1600))})
 await page.goto(process.env.STUDIO_URL||'http://127.0.0.1:5208/')
 await page.waitForFunction(()=>window.lab,{},{timeout:36000})
 console.log(await page.evaluate(()=>[lab.c.originEye,lab.c.pupil,lab.c.mode,lab.quickViews.current,lab.frame.right,lab.rig.eyes.map(e=>e.center),lab.c.focal,lab.controls.object.zoom]))
 for(const frame of frames.length?frames:['eye','pair','head','half','closed']){
  const uri=await page.evaluate(f=>{
    if(!isNaN(+f))lab.sequence.seek(+f)
    else if(f==='ui')return
    else{
      const poses={half:{blink:.5},closed:{blink:1},slit:{blink:.87},turn:{headYaw:12},side:{headYaw:-21},look:{x:.59,y:.1},clay:{mode:'clay'},up:{y:.63},down:{y:-.52},smile:{smile:.9}}
      lab.quickViews.select(poses[f]?'eye':f)
      lab.refresh({x:0,y:0,blink:0,headYaw:0,smile:0,mode:'skin',...poses[f]})
    }
    return lab.canvas.toDataURL()
  },frame)
  const file='dist/review/'+name+'-'+frame+'.png'
  if(uri)await sharp(Buffer.from(uri.split(',')[1],'base64')).flatten({background:'#17171a'}).png().toFile(file)
  else await page.screenshot({path:file})
 }
}finally{await browser.close()}
