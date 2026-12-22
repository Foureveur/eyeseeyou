import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {defaults} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const out=process.env.SHOTS||'dist/shots'
const file=process.argv.includes('--file')
const target=file?pathToFileURL(path.resolve('EyeSeeYou.html')).href:'http://127.0.0.1:5197/'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
await mkdir(out,{recursive:true})
const page=await browser.newPage({viewport:{width:1250,height:910},permissions:[],offline:file})
page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.error(m.text().slice(-1100))}})
await page.goto(target+'?profile=Naturel')
await page.waitForFunction(()=>window.lab,{},{timeout:12000})
const shots={
  large:['skin',0,1,{size:1.26,opening:1,iris:.55,pupil:.55}],largeclay:['clay',0,1,{size:1.26,opening:1,iris:.55,pupil:.55}],largefocus:['skin',0,2.1,{size:1.26,opening:1,iris:.55,pupil:.55}],
  face:['clay'],angle:['clay',32],profile:['clay',83],live:['skin'],portrait:['skin',-22,1.14],
  eyes:['skin',0,2.4],shut:['skin',0,2.4,{blink:1}],skull:['skull',34],muscle:['muscle',16],fat:['fat',0],split:['split',0],
  frown:['clay',0,1.7,{frown:1}], smile:['clay',0,1.12,{smile:1,part:.28}],neutral:['clay',0,1.7],
  close:['clay',0,2.3,{blink:1}],natural:['skin',0,1,{size:.13,opening:.2,iris:.41,pupil:.4}],
  down:['skin',0,2.4,{y:-.8,x:.36}],up:['skin',0,2.4,{y:.78,x:-.4}],
  section:['split',80,1,{cut:0}],muscleShut:['muscle',0,1.9,{blink:1}],nacre:['clay',0,1,profiles.Nacre],silex:['clay',0,1,profiles.Silex],
  parted:['skin',-18,1.24,{smile:.84,part:.82}],shutangle:['skin',45,1.8,{blink:1}],
  focus:['skin',0,2.1],look:['skin',0,1,{x:.18,y:.1,cheek:.24,smile:.22}]
}
for(const [name,[mode,angle=0,zoom=1,opts={}]] of Object.entries(shots)){
  if(process.env.ONLY&&!process.env.ONLY.split(',').includes(name))continue
  const data=await page.evaluate(({c,angle,zoom})=>{
    lab.refresh(c)
    lab.setView(angle,zoom)
    return lab.canvas.toDataURL('image/png').split(',')[1]
  },{c:{...defaults,mode,motion:false,...opts},angle,zoom})
  await writeFile(path.join(out,name+'.png'),Buffer.from(data,'base64'))
  console.log(name)
}
await page.evaluate(()=>{lab.refresh({mode:'clay'});lab.setView(0)})
await page.screenshot({path:path.join(out,'lab.png')})
assert.deepEqual(errors,[])
}finally{await browser.close()}
