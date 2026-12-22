import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {score} from '../src/speech-fr.js'
import {pupilChoices} from '../src/optics/aperture.js'
import sharp from 'sharp'
const root=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(root.protocol==='file:'||['localhost','127.0.0.1'].includes(root.hostname))
const browser=await chromium.launch({channel:'chrome'})
const dir='dist/check19/'
await mkdir(dir,{recursive:true})
const errors=[]
async function open(query,width=1270,height=740){
  const page=await browser.newPage({offline:root.protocol==='file:',viewport:{width,height}})
  page.setDefaultTimeout(15500)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-190))})
  const dest=new URL(root)
  dest.search=query
  await page.goto(dest.href)
  await page.waitForFunction(()=>window.lab)
  return page
}
try{
  const p=await open('?lab=parole')
  const seek=f=>p.locator('#say-seek').evaluate((e,f)=>{e.value=f;e.dispatchEvent(new Event('input'))},f)
  await p.screenshot({path:dir+'ui.png'})
  const take=async(name)=>{
    const data=await p.evaluate(()=>lab.canvas.toDataURL().split(',')[1])
    await sharp(Buffer.from(data,'base64')).resize(450).flatten({background:'#252529'}).png().toFile(dir+name+'.png')
  }
  console.log('local voices',await p.evaluate(()=>speechSynthesis.getVoices().filter(v=>v.localService&&/^fr/.test(v.lang)).map(v=>v.name).slice(0,4)))
  for(const name of ['texte','voyelles','tension','sourire']){
    await p.click('[data-case="'+name+'"]')
    if(name==='texte'||name==='voyelles'){
      const track=score(await p.inputValue('#say-line')),visited=new Set()
      for(let f=.001;f<1;f+=.002){
        const {viseme}=track.sample(f*track.duration)
        if(!viseme||visited.has(viseme))continue
        visited.add(viseme)
        let end=f
        while(end<1&&track.sample(end*track.duration).viseme===viseme)end+=.001
        await seek(.5*(f+end))
        await take(name+viseme.replaceAll('/',''))
      }
    }else{
      for(const f of [0,.16,.22,.28,.34,.45,.5,.75,1]){
        await seek(f)
        await take(name+Math.round(f*100))
      }
    }
  }
  const perf=await p.evaluate(async()=>{
    const r=document.querySelector('#say-seek')
    const times=[]
    let last
    for(let i=0;i<85;i++){
      await new Promise(requestAnimationFrame)
      const now=performance.now()
      if(i>=12)times.push(now-last)
      last=now;r.value=i/84;r.dispatchEvent(new Event('input'))
    }
    const avg=times.reduce((a,b)=>a+b)/times.length
    times.sort((a,b)=>a-b)
    return {fps:1000/avg,median:times[36],p95:times[69],res:[lab.canvas.width,lab.canvas.height],calls:lab.renderer.info.render.calls}
  })
  console.log(perf)
  await p.click('[data-case="texte"]')
  await p.uncheck('#say-audio')
  await p.click('#say-play')
  await p.waitForFunction(()=>document.querySelector('#say-seek').value>.18)
  await p.click('#say-stop')
  await p.selectOption('#say-profile','Eliott')
  await p.click('[data-shot="-40"]')
  await p.click('#say-clay')
  await p.fill('#say-line','Bonjour, Philippe !')
  await seek(.34)
  assert.equal(await p.evaluate(()=>lab.c.mode),'clay')
  await p.close()
  const mobile=await open('?lab=parole',390,844)
  await mobile.screenshot({path:dir+'mobile.png'})
  await mobile.close()
  const eye=await open('?lab=optique&view=iris')
  await eye.screenshot({path:dir+'optics.png'})
  await eye.selectOption('#choice-corneaModel','classic')
  await eye.waitForFunction(()=>lab.c.corneaModel==='classic')
  await eye.selectOption('#choice-corneaModel','study')
  await eye.waitForFunction(()=>lab.c.corneaModel==='study')
  await eye.evaluate(shapes=>{for(const pupilShape of shapes){
    lab.refresh({pupilShape,pupil:.32,blink:.19,x:.22,y:.11})
    if(lab.renderer.getContext().getError())throw Error('GL '+pupilShape)
  }},Object.keys(pupilChoices))
  await eye.close()
  const smile=await open('?lab=smile&pose=eclat&view=mouth')
  await smile.waitForFunction(()=>lab.c.smileClose===1)
  await smile.screenshot({path:dir+'smile.png'})
  for(const key of ['classic','detail']){
    await smile.selectOption('#choice-oralFinish',key)
    await smile.waitForFunction(value=>lab.c.oralFinish===value,key)
  }
  await smile.locator('.expressions button').first().click()
  assert.equal(await smile.evaluate(()=>lab.c.smileClose),0)
  await smile.close()
  assert.deepEqual(errors,[])
  console.log('OK')
} finally {await browser.close()}
