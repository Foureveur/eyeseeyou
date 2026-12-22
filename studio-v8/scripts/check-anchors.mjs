// npm run build && node scripts/check-anchors.mjs [http://127.0.0.1:5189/]
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(url.protocol==='file:'||['localhost','127.0.0.1'].includes(url.hostname))
url.search='?profile=Nova&lab=relief&zone=ancrages'
const browser=await chromium.launch({channel:'chrome'})
const dir='dist/etude18'
await mkdir(dir,{recursive:true})
try{
  for(const mobile of [false,true]){
    const width=mobile?390:1440,height=mobile?844:900
    const page=await browser.newPage({viewport:{width,height},offline:url.protocol==='file:',isMobile:mobile,hasTouch:mobile})
    const errors=[]
    page.on('pageerror',e=>errors.push(String(e)))
    await page.goto(url.href)
    const ready=async()=>{
      await page.waitForFunction(()=>window.lab?.anchorEditor?.active)
      await page.waitForTimeout(200)
    }
    await ready()
    const value=k=>page.evaluate(key=>lab.c[key],k)
    const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const press=async id=>{if(mobile)await page.tap(id);else await page.click(id);await wait()}
    const paired=async on=>assert.equal(await page.getAttribute('#anchorPair','aria-pressed'),String(on))
    const pair=async(key,left,right=left)=>{
      assert.equal(await value(key+'L'),left,key+'L')
      assert.equal(await value(key+'R'),right,key+'R')
    }
    const enter=async(key,n)=>{
      await page.fill('#num-'+key,String(n))
      await page.press('#num-'+key,'Enter')
      await wait()
    }
    await paired(true)
    await page.screenshot({path:dir+'/Ancrages-'+width+'.png'})
    assert.equal(await page.locator('#faceAnchors button:visible').count(),12)
    assert.ok(await page.locator('#blink').isDisabled())
    assert.ok(await page.evaluate(()=>document.querySelector('#controls').scrollWidth<=document.querySelector('#controls').clientWidth+1))
    for(const id of ['InnerL','TurnOutL','PivotR','PeakR','TailR']){
      const box=await page.locator('#pin'+id).boundingBox()
      assert.ok(box.x>0&&box.x+box.width<width&&box.y>0)
    }
    const move=async(id,x,y)=>{
      const el=page.locator('#pin'+id)
      const box=await el.boundingBox(),cx=box.x+box.width*.5,cy=box.y+box.height*.5
      await page.mouse.move(cx,cy)
      await page.mouse.down()
      await page.mouse.move(cx+x,cy+y,{steps:4})
      await page.mouse.up()
      await wait()
    }
    const mag=mobile?.45:1
    await move('PeakR',5*mag,-18*mag)
    const peak=await value('browPeakYR')
    assert.ok(peak>1)
    await pair('browPeakY',peak)
    await pair('browPeakX',await value('browPeakXR'))
    await move('PivotL',-9*mag,7*mag)
    const shift=await value('eyeShiftL'),rise=await value('eyeRiseL')
    assert.ok(shift>.45&&rise<-.3)
    await pair('eyeShift',shift)
    await pair('eyeRise',rise)
    await page.press('#pinTailL','ArrowLeft')
    await pair('browTailX',.25)
    await press('#anchorGroup0')
    await enter('browTiltR',16.375)
    await pair('browTilt',16.375)
    await page.press('#num-browTiltL','ArrowDown')
    await pair('browTilt',16.125)
    await enter('browTiltL',0)

    // Independent edits survive relinking and a fresh editor session.
    await press('#anchorPair')
    await paired(false)
    await move('PeakR',0,8*mag)
    const lower=await value('browPeakYR')
    assert.ok(lower<peak-.25)
    await pair('browPeakY',peak,lower)
    await page.press('#pinPivotR','Shift+ArrowUp')
    const raised=Math.round((rise+1)*100)/100
    await pair('eyeRise',rise,raised)
    await press('#anchorGroup0')
    await enter('browTiltL',-3.75)
    await pair('browTilt',-3.75,0)
    await wait()
    await page.screenshot({path:dir+'/Independants-'+width+'.png'})
    await press('#anchorPair')
    await paired(true)
    await pair('browTilt',-3.75,0)
    await pair('browPeakY',peak,lower)
    await move('TurnOutL',0,-15*mag)
    const tilt=await value('eyeTiltL')
    assert.ok(tilt>3&&tilt<11,'inclinaison '+tilt)
    await pair('eyeTilt',tilt)
    await enter('browTiltL',4.5)
    await pair('browTilt',4.5)
    await pair('eyeRise',rise,raised)
    await page.screenshot({path:dir+'/Inclinaisons-'+width+'.png'})
    await press('#anchorPair')
    await paired(false)
    await page.reload()
    await ready()
    await paired(true)
    await pair('eyeTilt',tilt)
    await pair('eyeRise',rise,raised)
    await pair('browPeakY',peak,lower)
    await page.press('#range-browTiltR','ArrowRight')
    await pair('browTilt',4.75)
    await page.press('#pinPivotL','ArrowLeft')
    await pair('eyeShift',Math.round((shift+.25)*100)/100)
    await pair('eyeRise',rise,raised)
    await press('#anchorDisplay')
    assert.equal(await page.locator('#faceAnchors button:visible').count(),0)
    await press('#mirrorToggle')
    assert.equal(await page.locator('#faceAnchors').count(),0)
    assert.ok(await page.locator('#mirrorStart').isVisible())
    await press('#leaveMirror')
    await press('#anchorsOpen')
    await paired(true)
    await pair('browPeakY',peak,lower)
    await press('#anchorReset')
    assert.equal(await value('browTiltL'),0)
    assert.equal(await value('eyeTiltL'),0)
    await press('#vaultExit')
    assert.ok(await page.locator('#blink').isEnabled())
    await press('[data-tab="Cheveux"]')
    await press('[data-tab="Forme"]')
    assert.equal(await page.locator('#faceAnchors').count(),0)
    assert.deepEqual(errors,[])
    console.log(width+' px · ancrages, inclinaison, indépendance, symétrie, persistance, transition miroir')
    await page.close()
  }
}finally{await browser.close()}
