import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {profiles,eliottHair} from '../src/panel.js'
import {cuts,groomDefaults} from '../src/scalp.js'
import {opticalDefaults} from '../src/optics/aperture.js'
import assert from 'node:assert/strict'
const out='dist/atelier'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
const page=await browser.newPage({viewport:{width:1360,height:960},permissions:[],offline:true})
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-1350))}})
await page.goto(pathToFileURL(path.resolve('EyeSeeYou.html')).href+'?profile=Eliott')
await page.waitForFunction(()=>window.lab,{},{timeout:13000})
await page.screenshot({path:out+'/panel.png'})
const base={...profiles.Eliott,...groomDefaults,...eliottHair,...opticalDefaults,mode:'skin',motion:false,
  mouthOpen:0,mouthCurve:0,upperLip:0,lowerLip:0,mouthWidth:0,mouthCorners:0}
const shots={
  face:[0],portrait:[-26],angle:[34],profil:[87],dos:[158],oreille:['ear',{mode:'clay'}],pavillon:['ear'],
  nu:[28,{...cuts.Nu}],court:[-29,{...cuts.Ras}],vague:[26,{...cuts.Ondulé}],
  nacre:[22,{...profiles.Nacre,...cuts.Ondulé,hairColour:'#723e22',browWidth:1,browHeight:0,lashLength:1}],
  yeux:[0,{irisTint:-.82,melanin:.1,pupil:.38,pupilShape:'cat',pupilOther:'heart'},2.45],
  ferme:[0,{blink:1},2.1],sourire:[-22,{smile:.66,part:.15}],argile:[0,{mode:'clay'}],
  discret:[0,{smile:.4}],franc:[0,{smile:.86,cheek:.10,part:.20,mouthOpen:.53}],
  sourireNova:[0,{...profiles.Nova,...groomDefaults,smile:.72,cheek:.16,part:.13}],
  rire:[-24,{smile:1,cheek:.2,part:.48,mouthOpen:.85}]
}
for(const [id,[a,c={},z=1]] of Object.entries(shots)){
  if(process.argv.length>2&&!process.argv.slice(2).includes(id))continue
  const result=await page.evaluate(({a,v,z})=>{
    lab.refresh(v)
    lab.setView(a,z)
    return {image:lab.canvas.toDataURL('image/png').split(',')[1],gl:lab.renderer.getContext().getError(),triangles:lab.renderer.info.render.triangles}
  },{a,v:{...base,...c},z})
  assert.equal(result.gl,0)
  assert.equal(errors.length,0)
  await writeFile(path.join(out,id+'.png'),Buffer.from(result.image,'base64'))
  console.log(id,result.triangles)
}
}finally{await browser.close()}
