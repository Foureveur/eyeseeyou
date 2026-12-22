// npm run build && node scripts/check-side.mjs [--variants]
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const variants=process.argv.includes('--variants')
const series=variants?[0,.65,1,1.5]:[0,1]
const views=[
  ['Face',0,'skin',0,-14,-13,389,-31],
  ['Trois quarts',34,'skin',14,-14,-20,394,-31],
  ['Coin externe',22,'skin',42,-7,-5,197,18],
  ['Lumière rasante',27,'clay',39,-7,-12,235,6],
  ['Profil',86,'clay',12,-18,-28,415,19],
  ['Vue plongeante',21,'clay',4,-9,-20,418,23,55]
]
const w=variants?420:646,h=variants?280:403,g=12,top=90
const width=g+series.length*(w+g),height=top+(h+37)*views.length
const images=[],labels=[]
const url=pathToFileURL(resolve('EyeSeeYou.html')).href
await mkdir('dist/etude14',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:840}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  await page.goto(url+'?profile=Nova&lab=relief&zone=courbure')
  await page.waitForFunction(()=>window.lab)
  await page.screenshot({path:'dist/etude14/lab.png'})
  const read=()=>page.evaluate(()=>({
    point:lab.face.geometry.attributes.position.getZ(2323),
    saved:localStorage.getItem('eyeseeyou-v6.personnage.1'),sideTurn:lab.c.sideTurn,
    angle:lab.controls.getAzimuthalAngle()
  }))
  const initial=await read()
  const compare=page.locator('#beforeTurn')
  await compare.hover()
  await page.mouse.down()
  const previous=await read()
  assert.ok(previous.point>initial.point+1)
  assert.deepEqual({...previous,point:initial.point},initial)
  await page.mouse.move(50,50)
  await page.mouse.up()
  assert.deepEqual(await read(),initial)
  await compare.focus()
  await page.keyboard.down('Space')
  assert.deepEqual(await read(),previous)
  await page.keyboard.up('Space')
  assert.deepEqual(await read(),initial)
  for(const [col,sideTurn] of series.entries()){
    const left=g+(g+w)*col
    const heading=variants?'Courbure '+sideTurn:col?'Après   /   14':'Avant   /   13.3'
    labels.push('<text x="'+left+'" y="67" font-size="18">'+heading+'</text>')
    for(const [row,[name,yaw,mode,x,y,z,r,azimuth,pitch=0]] of views.entries()){
      const png=await page.evaluate(({yaw,mode,x,y,z,r,azimuth,pitch,sideTurn})=>{
        const {controls,canvas}=lab
        lab.refresh({mode,sideTurn,orbitalWall:0,canthusWrap:0,canthusTilt:0,templeInset:0,faceOval:0,turnStart:0,motion:false,azimuth})
        const a=yaw*Math.PI/180,b=pitch*Math.PI/180
        controls.target.set(x,y,z)
        controls.object.position.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).multiplyScalar(r).add(controls.target)
        controls.update()
        lab.draw()
        if(!lab.face.geometry.attributes.position.array.every(Number.isFinite))throw Error('Géométrie invalide')
        return canvas.toDataURL('image/png').split(',')[1]
      },{yaw,mode,x,y,z,r,azimuth,pitch,sideTurn})
      const input=await sharp(Buffer.from(png,'base64')).resize(w,h,{fit:'cover'}).flatten({background:'#26272b'}).png().toBuffer()
      const y0=top+row*(h+37)
      images.push({input,top:y0,left})
      labels.push('<text x="'+left+'" y="'+(y0+h+21)+'" fill="#bcbec4">'+name+'</text>')
    }
  }
  if(!variants){
    for(const [key,v] of [['sideTurn',1.72],['turnStart',-2.7]]){
      const num=page.locator('#num-'+key)
      assert.ok(await num.isVisible())
      await num.fill(String(v))
      await num.press('Enter')
      await page.waitForFunction(([k,v])=>lab.c[k]===v,[key,v])
    }
    await page.reload()
    await page.waitForFunction(()=>window.lab?.c?.sideTurn===1.72&&lab.c.turnStart===-2.7)
    for(const [view,angle] of [['face',0],['profil',87]]){
      await page.goto(url+'?lab=relief&zone=courbure&view='+view+'&material=clay')
      await page.waitForFunction(()=>window.lab?.c.mode==='clay')
      const a=await page.evaluate(()=>lab.controls.getAzimuthalAngle()*180/Math.PI)
      assert.ok(Math.abs(a-angle)<.1)
    }
  }
  if(!variants){
    const mobile=await browser.newPage({offline:true,viewport:{width:390,height:844},hasTouch:true})
    mobile.on('pageerror',e=>errors.push(String(e)))
    await mobile.goto(url+'?profile=Nova&lab=relief&zone=courbure')
    await mobile.waitForFunction(()=>window.lab)
    const button=mobile.locator('#beforeTurn')
    await button.scrollIntoViewIfNeeded()
    assert.ok(await button.isVisible())
    await mobile.screenshot({path:'dist/etude14/mobile.png'})
    await button.tap()
    assert.equal(await button.getAttribute('aria-pressed'),'false')
    assert.equal(await mobile.evaluate(()=>lab.c.sideTurn),1)
    await mobile.close()
  }
  assert.deepEqual(errors,[])
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica, sans-serif" fill="#efe9e2" font-size="15"><text x="12" y="33" font-size="22" fill="#f3bf8b">EYESEEYOU    /    14    ·    Du coin de l’œil à la tempe</text>'+labels.join('')+'</g></svg>'
  await sharp({create:{width,height,channels:3,background:'#191a1d'}}).composite([...images,{input:Buffer.from(svg)}]).png().toFile(variants?'dist/etude14/variants.png':'dist/etude14/Courbure-14.png')
}finally{await browser.close()}
