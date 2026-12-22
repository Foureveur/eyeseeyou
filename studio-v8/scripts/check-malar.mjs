// Run after npm run build. A previous local HTML snapshot is optional.
// node scripts/check-malar.mjs [dist/etude17/pre-malar.html]
import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {surface} from '../src/subdivide.js'

const data=JSON.parse(await readFile('assets/head.json','utf8'))
const material=surface(data).apply(data.positions)
const region=[]
for(let i=0;i<material.length;i+=3){
  const u=Math.abs(material[i]),y=material[i+1],z=material[i+2]
  if(u>51&&y>=1&&y<=28&&z>=-42&&z<=-7)region.push(i)
}
assert.ok(region.length>40)
const current=new URL('../EyeSeeYou.html',import.meta.url),older=process.argv[2]
const dir='dist/etude17'
await mkdir(dir,{recursive:true})
const w=504,h=340,g=6,rowH=h+43,W=w*2+g*3,H=3*rowH+54
const layers=[],labels=[]
const text=(x,y,s,size=17,fill='#dedde0')=>labels.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'">'+s+'</text>')
text(16,28,'EYESEEYOU     /     ÉTUDE   17',14,'#f4c597')
text(633,30,older?'Avant   /   Après      ·      Nova':'Relief osseux   ·   0   /   1',19)
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  for(const [col,url] of [older?pathToFileURL(older):current,current].entries()){
    const mode=col||!older?'pommettes':'crane'
    await page.goto(url.href+'?profile=Nova&lab=relief&zone='+mode+'&material=clay')
    await page.waitForFunction(()=>window.lab)
    if(col){
      await page.locator('#num-malarHeight').fill('-10.25')
      await page.locator('#num-malarHeight').press('Enter')
      await page.reload()
      await page.waitForFunction(()=>window.lab)
      assert.equal(await page.inputValue('#num-malarHeight'),'-10.25')
      await page.evaluate(()=>lab.refresh({malarHeight:-4.5}))
    }
    const stats=await page.evaluate(ids=>{
      const {rig,refresh,face}=lab
      const take=zygoma=>{
        refresh({zygoma})
        return {p:face.geometry.attributes.position.array.slice(),eye:rig.eyes[0].center.slice()}
      }
      const a=take(0),b=take(1)
      const delta=(p,q,i=0)=>Math.hypot(p[i]-q[i],p[i+1]-q[i+1],p[i+2]-q[i+2])
      return {temple:Math.max(...ids.map(i=>delta(a.p,b.p,i))),eye:delta(a.eye,b.eye)}
    },region)
    console.log(col?'Après':'Référence',region.length,'sommets des tempes · mouvement maximal et déplacement du globe (mm)',stats)
    if(col){assert.ok(stats.temple<.1);assert.equal(stats.eye,0)}
    for(const [row,[angle,label,pose]] of [
      [32,'Au repos · 32°',{}],
      [46,'Sourire · 46°',{smile:.72,cheek:.18,part:.12}],
      [24,older?'Relief osseux à 1 · 24°':'Peau · 24°',{mode:'skin',zygoma:1}]
    ].entries()){
      const png=await page.evaluate(({angle,pose})=>{
        const {controls,canvas}=lab
        lab.refresh({mode:'clay',zygoma:0,smile:0,cheek:0,part:0,...pose})
        const a=angle*Math.PI/180
        controls.target.set(26,-8,-4)
        controls.object.position.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(260).add(controls.target)
        controls.update()
        lab.draw()
        return canvas.toDataURL('image/png').split(',')[1]
      },{angle,pose:older?pose:{...pose,zygoma:col}})
      const input=await sharp(Buffer.from(png,'base64')).extract({left:30,top:110,width:1008,height:680})
        .resize(w,h).flatten({background:'#303238'}).png().toBuffer()
      const left=g+(g+w)*col,top=row*rowH+47
      text(left+10,top+29,label)
      layers.push({input,top:top+42,left})
    }
  }
  assert.deepEqual(errors,[])
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><g font-family="Helvetica, sans-serif">'+labels.join('')+'</g></svg>'
  await sharp({create:{width:W,height:H,channels:3,background:'#191a1d'}})
    .composite([...layers,{input:Buffer.from(svg),top:0,left:0}]).png().toFile(dir+'/Pommettes-17.png')
}finally{await browser.close()}
