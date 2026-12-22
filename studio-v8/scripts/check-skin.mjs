import {chromium} from 'playwright'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const root='http://127.0.0.1/'
const local=file=>fileURLToPath(new URL('../'+file,import.meta.url))
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
const errors=[]
async function open(old=false,mobile=false){
  const page=await browser.newPage({viewport:mobile?{width:375,height:740}:{width:1440,height:900},deviceScaleFactor:1})
  page.on('pageerror',e=>errors.push(String(e))).on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),path=url.pathname.slice(1)||'index.html'
    if(url.origin!==new URL(root).origin||!/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/.test(path))return route.abort()
    return route.fulfill({path:local(old&&path==='dist/app.js'?'dist/beforeSkin.js':path)})
  })
  await page.goto(root+'?frame=pair&profile=Naturel&'+(old?'compare=1':'peau=B'))
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='pair')
  await page.evaluate(()=>document.fonts.ready.then(()=>true))
  return page
}
const snap=async page=>Buffer.from((await page.evaluate(()=>lab.canvas.toDataURL())).split(',')[1],'base64')
const rgba=buf=>sharp(buf).ensureAlpha().raw().toBuffer()
// Frontal close-up, fixed aperture and framing. A second shelf below the
// mobile lid used to make the sides 30+ levels darker than the same cheek
// 12 mm below. Sample two strips on each side under opposite key directions.
async function checkCheek(page){
  await page.keyboard.press('e')
  const original=await page.evaluate(()=>{
    const {azimuth,blink,smile}=lab.c
    lab.quickViews.select('close')
    return {azimuth,blink,smile}
  })
  let worst=0
  for(const azimuth of [-32,32]){
    for(const [blink,smile] of [[0,0],[1,0],[0,1]]){
      await page.evaluate(p=>lab.refresh(p),{azimuth,blink,smile})
      const image=await snap(page)
      const {data,info}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true})
      assert.equal(info.width,1440)
      assert.equal(info.height,900)
      function mean(cx,y){
        let sum=0
        for(let j=y;j<y+20;j++)for(let i=cx-26;i<cx+26;i++){
          const k=3*(j*info.width+i)
          sum+=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]
        }
        return sum/(20*52)
      }
      for(const x of [268,375,1065,1172]){
        const high=mean(x,525),low=mean(x,650)
        assert.ok(low>50,'Joue hors lumière en studio')
        worst=Math.max(worst,Math.abs(high-low))
        assert.ok(Math.abs(high-low)<12,'Raccord joue / tempe '+JSON.stringify({azimuth,blink,smile,x,high,low}))
      }
      // On the lit side a dark vertical band used to sit between the
      // end of the lashes and the temple. Check both lighting directions.
      const towardsKey=x=>azimuth<0?x:1440-x
      for(const row of [390,425,455]){
        const temple=mean(towardsKey(183),row)
        const rim=mean(towardsKey(249),row)
        assert.ok(rim>temple+4,'Creux temporal '+JSON.stringify({azimuth,blink,smile,row,rim,temple}))
      }
      const contrast=mean(268,650)-mean(1172,650)
      assert.ok(contrast*Math.sign(-azimuth)>20,'La lumière doit changer de côté')
    }
  }
  await page.evaluate(p=>lab.refresh(p),original)
  console.log('Face · écart maximal haut / bas de joue',worst.toFixed(2),'/ 255 sur 24 mesures')
}
function diff(a,b,region=[0,0,1440,900]){
  const [x,y,w,h]=region
  let sum=0,n=0,max=0
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const p=(j*1440+i)*4
    let m=0
    for(let k=0;k<3;k++){
      const d=Math.abs(a[p+k]-b[p+k])
      sum+=d;m=Math.max(m,d)
    }
    if(m)n++
    max=Math.max(m,max)
  }
  return {changed:n,mae:+(sum/(3*w*h)).toFixed(3),max}
}
try{
  await mkdir('dist/review',{recursive:true})
  const page=await open()
  const old=process.argv.includes('--baseline')?await open(true):null
  const states=['pair','close','eye','head','neck']
  for(const frame of states){
    for(const p of [page,old].filter(Boolean))await p.evaluate(f=>lab.quickViews.select(f),frame)
    assert.equal(await page.evaluate(()=>lab.quickViews.tracking),false)
    const guard=await page.evaluateHandle(()=>{
      const {face,rig,controls,head}=lab,ref=face.material
      const geometry=face.geometry.attributes.position.array.slice()
      const signature=()=>JSON.stringify([lab.c,lab.frame,controls.object.matrixWorld.elements,controls.object.projectionMatrix.elements,
        head.matrixWorld.elements,rig.eyes.map(e=>[...e.center,e.radius]),head.parent.children.filter(o=>o.isLight).map(l=>[l.uuid,l.intensity,...l.position.toArray(),...l.color.toArray()])])
      const before=signature()
      return ()=>ref===face.material&&before===signature()&&geometry.every((n,i)=>n===face.geometry.attributes.position.array[i])
    })
    const frames={}
    for(const k of ['A','B','C','D','E','F','E','D','C','A']){
      await page.keyboard.press(k.toLowerCase())
      assert.equal(await page.locator('#skinStudy [aria-pressed=true]').getAttribute('data-skin'),k)
      const offset=await page.evaluate(()=>lab.head.parent.children.find(l=>l.isDirectionalLight&&l.castShadow).target.position.z)
      assert.equal(offset,k>='D'?0:-36)
      assert.equal(await page.evaluate(()=>lab.spot.lamp.visible),k==='F')
      const png=await snap(page)
      if(frames[k])assert.ok(png.equals(frames[k]),'Retour initial '+frame)
      else await writeFile('dist/review/skin-'+frame+'-'+k+'.png',png)
      frames[k]=png
      assert.ok(await guard.evaluate(f=>f()),'Pose ou éclairement modifiés')
    }
    const a=await rgba(frames.A),b=await rgba(frames.B)
    const c=await rgba(frames.C),d=await rgba(frames.D)
    assert.ok(diff(b,c).changed>0&&diff(c,d).changed>0)
    const e=await rgba(frames.E),f=await rgba(frames.F)
    assert.ok(diff(d,e).changed>0)
    assert.ok(diff(e,f).changed>0,'Le spot a disparu en vue '+frame)
    if(old){
      const base=await rgba(await snap(old))
      const d=diff(base,a)
      console.log(frame,'A vs précédent',d)
      // Shader recompilation can move values sitting on an 8-bit
      // rounding boundary. The live A/B/C/D/A round trip stays exact.
      assert.ok(d.max<=1&&d.changed<=65,'Le témoin diffère de la version précédente')
    }
    console.log(frame,'A → B',diff(a,b),'B → C',diff(b,c),'C → D',diff(c,d))
    assert.ok(diff(a,b).changed>0)
    if(frame==='eye'){
      const iris=diff(a,b,[550,390,260,197])
      console.log('Iris',iris)
      assert.equal(iris.changed,0)
      for(const img of [d,e])assert.equal(diff(a,img,[550,390,260,197]).changed,0)
      // The spotlight reaches the cornea at a slightly different
      // intensity. The optical response at the centre must stay close.
      const spotIris=diff(a,f,[550,390,260,197])
      assert.ok(spotIris.mae<2&&spotIris.changed>0,'Éclairement de la cornée')
    }
    await guard.dispose()
  }
  await old?.close()
  await checkCheek(page)
  await page.keyboard.press('f')
  assert.equal(new URL(page.url()).searchParams.get('peau'),'F')
  // Move the throw across the two eyes with the camera and face frozen.
  await page.evaluate(()=>lab.quickViews.select('pair'))
  await page.click('#spotToggle')
  async function setSpot(settings){
    await page.evaluate(fields=>{
      for(const [key,value] of Object.entries(fields)){
        const control=document.getElementById('spot-'+key)
        control.value=value
        control.dispatchEvent(new Event('input',{bubbles:true}))
      }
    },settings)
  }
  const distribution=async()=>{
    const pixels=await rgba(await snap(page))
    let l=0,r=0
    for(let i=0;i<pixels.length;i+=4){
      if((i/4)%1440<720)l+=pixels[i+1]
      else r+=pixels[i+1]
    }
    return [l,r]
  }
  await setSpot({width:42,height:34,softness:.55,x:-28,y:0,power:.89})
  const [left,darkRight]=await distribution()
  await setSpot({x:28})
  const [darkLeft,right]=await distribution()
  assert.ok(left>4*darkRight&&right>4*darkLeft,'La source doit éclairer chaque œil séparément')
  await page.reload()
  await page.waitForFunction(()=>window.lab?.quickViews?.current)
  assert.deepEqual(await page.evaluate(()=>lab.spot.settings),{width:42,height:34,softness:.55,x:28,y:0,power:.89})
  await page.click('#spotToggle')
  await page.click('#spotPanel button')
  assert.ok(await page.evaluate(()=>JSON.stringify(lab.spot.settings)===JSON.stringify(lab.spot.defaults)))
  await page.keyboard.press('Escape')
  const projector=async()=>page.evaluate(()=>{
    const {lamp}=lab.spot
    return [lamp.uuid,lamp.visible,lamp.isSpotLight,lamp.castShadow,lamp.parent===lab.head.parent,
      ...lamp.position.toArray(),...lamp.target.position.toArray(),lamp.angle,lamp.intensity]
  })
  const fixture=await projector()
  assert.deepEqual(fixture.slice(1,5),[true,true,true,true])
  await page.evaluate(()=>lab.refresh({bokeh:.8,focusTarget:'right',fStop:2.8}))
  const checkLens=async()=>assert.deepEqual(await page.evaluate(()=>[
    lab.face.material.studyStage.value,lab.lens.amount,lab.lens.fStop,lab.c.focusTarget
  ]),[5,.8,2.8,'right'])
  for(const frame of states){
    await page.evaluate(f=>lab.quickViews.select(f),frame)
    await checkLens()
    assert.deepEqual(await projector(),fixture)
    const png=await snap(page)
    const sharpFrame=await readFile('dist/review/skin-'+frame+'-F.png')
    assert.ok(diff(await rgba(png),await rgba(sharpFrame)).changed>0,'Bokeh inactif en vue '+frame)
    await writeFile('dist/review/bokeh-'+frame+'.png',png)
  }
  for(const time of [0,.16,.54,.68,1]){
    await page.evaluate(t=>{lab.sequence.seek(t)},time)
    await checkLens()
    assert.deepEqual(await projector(),fixture)
  }
  await page.evaluate(()=>{lab.sequence.stop();lab.quickViews.restore()})
  await checkLens()
  await page.goto(root)
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
  assert.equal(await page.evaluate(()=>lab.face.material.studyStage.value),5)
  assert.equal(await page.locator('#skinStudy button').count(),2)
  await page.keyboard.press('e')
  await page.reload()
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
  assert.equal(await page.evaluate(()=>lab.face.material.studyStage.value),4)
  await page.evaluate(()=>localStorage.removeItem('eyeseeyou-v8.naturel.lumiere'))
  await page.reload()
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
  assert.deepEqual(await page.evaluate(()=>[lab.face.material.studyStage.value,lab.spot.lamp.visible]),[5,true])
  assert.equal(await page.locator('#skinStudy [data-skin=F]').getAttribute('aria-pressed'),'true')
  await page.goto(root+'?frame=eye&profile=Naturel&peau=F&bokeh=1')
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
  assert.deepEqual(await page.evaluate(()=>[lab.face.material.studyStage.value,lab.lens.amount,lab.lens.band,lab.lens.fStop]),[5,.6,4.8,5.6])
  await writeFile('dist/review/macro-bokeh.png',await snap(page))
  await page.close()
  const mobile=await open(false,true)
  for(const button of await mobile.locator('#skinStudy button').all()){
    const b=await button.boundingBox()
    assert.ok(b&&b.x>=0&&b.x+b.width<=375)
    await button.click()
    assert.equal(await button.getAttribute('aria-pressed'),'true')
  }
  await mobile.click('#spotToggle')
  for(const control of await mobile.locator('#spotPanel :is(input,button)').all()){
    const b=await control.boundingBox()
    assert.ok(b&&b.x>=0&&b.x+b.width<=375&&b.y>=0&&b.y+b.height<=740)
  }
  await mobile.screenshot({path:'dist/review/spot-mobile.png'})
  await mobile.click('#spotPanel button')
  await mobile.close()
  assert.deepEqual(errors,[])
  console.log('Essai de peau OK · caméra, sommets, éclairage, pose, retour exact et boutons mobiles')
}finally{await browser.close()}
