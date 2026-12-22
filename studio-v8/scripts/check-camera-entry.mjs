// npm run build && node scripts/check-camera-entry.mjs [http://127.0.0.1:5189/]
// No device access. A canvas replaces getUserMedia before the app loads.
// Browser flags independently restrict the session to synthetic devices.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(url.protocol==='file:'||['localhost','127.0.0.1'].includes(url.hostname))
url.search='?profile=Nova&lab=relief&zone=crane'
const dir='dist/etude17',errors=[]
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream']})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900}
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,offline:url.protocol==='file:'})
    page.on('pageerror',err=>errors.push(String(err)))
    await page.addInitScript(()=>{
      window.requests=[]
      window.cameraMode='deny'
      navigator.mediaDevices.getUserMedia=async constraints=>{
        requests.push(constraints)
        if(cameraMode==='deny')throw new DOMException('Refus','NotAllowedError')
        if(cameraMode==='pending')await new Promise(resolve=>{window.allow=resolve})
        const image=document.createElement('canvas')
        image.width=320;image.height=240
        const stream=image.captureStream(10)
        window.track=stream.getVideoTracks()[0]
        image.getContext('2d').fillRect(0,0,320,240)
        return stream
      }
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>window.lab?.mirror)
    const press=id=>mobile?page.locator('#'+id).tap():page.locator('#'+id).click()
    const mode=state=>page.waitForFunction(value=>document.getElementById('cameraToggle').dataset.camera===value,state)
    const fits=async()=>{
      const visible=await page.evaluate(()=>{
        const frame=document.querySelector('main').getBoundingClientRect()
        return [...document.querySelectorAll('header button')].filter(el=>el.offsetWidth).map(el=>{
          const {left,right,top,bottom}=el.getBoundingClientRect()
          return [el.id,left>=frame.left&&right<=frame.right&&top>=frame.top&&bottom<=frame.bottom&&
            el.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2))]
        })
      })
      for(const id of ['cameraToggle','mirrorToggle'])assert.ok(visible.some(([k])=>k===id),id)
      assert.ok(visible.every(([,ok])=>ok),JSON.stringify(visible))
    }
    await fits()
    for(const width of mobile?[320,360,375,390]:[825,1024,1440]){
      await page.setViewportSize({width,height:viewport.height})
      await fits()
    }
    await press('mirrorToggle')
    assert.equal(await page.evaluate(()=>requests.length),0)
    await press('leaveMirror')
    await press('cameraToggle')
    await page.waitForFunction(()=>document.querySelector('#mirrorStatus').textContent.includes('refusé'))
    await mode('off')
    assert.equal(await page.evaluate(()=>requests.length),1)
    await page.evaluate(()=>{window.cameraMode='pending'})
    await press('mirrorStart')
    await mode('pending')
    await press('cameraToggle')
    await mode('off')
    await page.evaluate(()=>window.allow())
    await page.waitForFunction(()=>window.track?.readyState==='ended')
    await press('leaveMirror')
    await page.evaluate(()=>{window.cameraMode='fake'})
    await press('cameraToggle')
    await mode('live')
    await page.waitForFunction(()=>lab.handles.source==='mirror')
    await page.evaluate(()=>{const panel=document.getElementById('mirrorPanel');panel.scrollTop=panel.scrollHeight})
    await fits()
    await page.screenshot({path:dir+'/camera-'+viewport.width+'.png'})
    await press('cameraToggle')
    await mode('off')
    assert.ok(await page.evaluate(()=>!lab.mirror.active&&lab.handles.source==='manual'&&
      track.readyState==='ended'&&requests.length===3&&requests.every(c=>c.video&&c.audio===false)))
    await page.close()
    console.log(viewport.width+' px · caméra simulée, refus, annulation et arrêt au défilement')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
