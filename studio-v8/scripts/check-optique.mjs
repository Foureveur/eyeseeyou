// npm run build && node scripts/check-optique.mjs [http://127.0.0.1:5189/]
// Focus follows a moving surface, whereas a click locks the lens in mm.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {millimeters} from '../src/optics/lens.js'

const url=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(url.protocol==='file:'||['localhost','127.0.0.1'].includes(url.hostname))
url.search='?lab=optique&bokeh=1'
const dir='dist/etude17',errors=[]
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const near=(a,b,tol=.01)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
async function plate(shots){
  const w=1040,h=298,pad=14,heading=63,stride=h+52
  const frames=[],labels=[]
  const text=(x,y,font,colour,s)=>labels.push('<text x="'+x+'" y="'+y+'" font-size="'+font+'" fill="'+colour+'">'+s+'</text>')
  text(pad,28,14,'#f4c597','EYESEEYOU   /   ÉTUDE   17')
  text(pad,59,25,'#f4eee8','Profondeur de champ')
  text(w-295,56,15,'#bbbcc3','Nova     ·     59 mm     ·     28°     ·     Cadre fixe')
  for(const [index,s] of shots.entries()){
    const top=heading+stride*index
    const input=await sharp(Buffer.from(s.png,'base64')).resize({width:w})
      .extract({left:0,top:Math.round(s.h/s.w*w*.47-h/2),width:w,height:h})
      .flatten({background:'#292b30'}).png().toBuffer()
    frames.push({input,top:top+40,left:pad})
    text(pad,top+29,17,'#f4eee8',['Bokeh désactivé','Mise au point à gauche','Mise au point à droite'][index])
    if(index)text(w-195,top+29,16,'#f4c597','ƒ/'+s.lens.fStop+'     ·     '+s.lens.focus.toFixed(1).replace('.',',')+' mm')
  }
  const width=w+2*pad,height=heading+3*stride+3
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica, sans-serif">'+labels.join('')+'</g></svg>'
  await sharp({create:{width,height,channels:3,background:'#191a1d'}})
    .composite([...frames,{input:Buffer.from(svg),left:0,top:0}]).png().toFile(dir+'/Optique-17.png')
}
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900}
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,offline:url.protocol==='file:'})
    page.setDefaultTimeout(45000)
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{
      if(m.type()==='error'||/INVALID_(OPERATION|ENUM|FRAMEBUFFER)|GL_INVALID|Shader Error/.test(m.text()))errors.push(m.text().slice(0,1200))
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>window.lab?.lens)
    const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const press=async sel=>{
      const b=page.locator(sel)
      if(mobile)await b.tap()
      else await b.click()
      await wait()
    }
    const select=async(id,value)=>{
      await page.selectOption('#choice-'+id,value)
      await wait()
    }
    const enter=async(id,value)=>{
      const el=page.locator('#num-'+id)
      await el.fill(String(value))
      await el.press('Enter')
      await wait()
    }
    const capture=async (png=false)=>page.evaluate(png=>{
      const {renderer,canvas,controls,rig,face}=lab
      const camera=controls.object,w=canvas.width,h=canvas.height
      lab.draw()
      const out=document.createElement('canvas')
      out.width=w;out.height=h
      const ctx=out.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(canvas,0,0)
      const eyes=rig.eyes.map(e=>{
        const pt=controls.target.clone().fromArray(e.center).applyMatrix4(face.matrixWorld)
        const depth=-pt.clone().applyMatrix4(camera.matrixWorldInverse).z-e.radius
        pt.z+=e.radius
        pt.project(camera)
        const x=(pt.x+1)*w/2,y=(1-pt.y)*h/2
        // Mean absolute pixel derivative over the whole iris and lashes,
        // compared at the same projection, lighting and animation time.
        const r=Math.floor(13*h/(2*depth*Math.tan(camera.fov*Math.PI/360)))
        const size=2*r
        const data=ctx.getImageData(Math.round(x)-r,Math.round(y)-r,size,size).data
        let edges=0
        for(let j=1;j<size;j++)for(let i=1;i<size;i++){
          const k=4*(i+j*size)+1
          edges+=Math.abs(data[k]-data[k-4])+Math.abs(data[k]-data[k-size*4])
        }
        return {depth,x,y,contrast:edges/((size-1)**2)}
      })
      const alpha=ctx.getImageData(0,0,1,1).data[3]
      return {w,h,alpha,eyes,lens:lab.lens,textures:renderer.info.memory.textures,
        atScreen:renderer.getRenderTarget()===null,gl:renderer.getContext().getError(),
        png:png?canvas.toDataURL('image/png').split(',')[1]:null}
    },png)
    const demo=await capture()
    assert.equal(demo.lens.amount,1)
    near(demo.lens.focus,demo.eyes[1].depth)
    assert.equal(demo.lens.fStop,2.8)
    assert.equal(await page.inputValue('#choice-focusTarget'),'right')
    assert.ok(await page.locator('#pickFocus').isVisible())
    await press('[data-tab="Forme"]')
    await press('[data-tab="Optique"]')
    await press('[data-mm="85"]')
    near(millimeters(await page.evaluate(()=>lab.c.focal)),85)
    await enter('mm',71.5)
    near(millimeters(await page.evaluate(()=>lab.c.focal)),71.5)
    await press('#lensReset')
    await page.evaluate(()=>lab.setView(28,'eyes'))
    await enter('fStop',mobile?1:4)
    await select('focusTarget','left')
    const off=await capture(!mobile)
    assert.equal(off.lens.amount,0)
    await press('#bokehToggle')
    const left=await capture(!mobile)
    near(left.lens.focus,left.eyes[0].depth)
    await select('focusTarget','right')
    const right=await capture(!mobile)
    near(right.lens.focus,right.eyes[1].depth)
    assert.ok(left.lens.focus-right.lens.focus>20)
    const shots=[off,left,right]
    if(!mobile)await plate(shots)
    console.log(viewport.width+' px · contraste des iris, gauche puis droite',shots.map(s=>s.eyes.map(e=>+e.contrast.toFixed(2))))
    assert.deepEqual(errors,[])
    for(const s of shots)assert.ok(s.atScreen&&s.gl===0)
    assert.ok(left.eyes[0].contrast>right.eyes[0].contrast*1.35)
    assert.ok(right.eyes[1].contrast>left.eyes[1].contrast*1.35)
    await select('focusTarget','eyes')
    const eyes=await capture()
    near(eyes.lens.focus,(left.lens.focus+right.lens.focus)/2)
    await select('focusTarget','nose')
    await select('apertureBlades','six')
    await enter('focusBand',6)
    const nose=await capture()
    assert.equal(nose.lens.blades,6)
    assert.equal(nose.lens.band,6)
    await enter('focusOffset',5)
    near((await capture()).lens.focus,nose.lens.focus+5)
    await page.evaluate(()=>lab.setView(0))
    const full=await capture()
    assert.ok(full.lens.focus>nose.lens.focus+150)
    assert.equal(full.alpha,0)
    await press('#pickFocus')
    const rect=await page.locator('main > canvas').boundingBox()
    const hit=[rect.x+rect.width/2,rect.y+rect.height/2]
    if(mobile)await page.touchscreen.tap(...hit)
    else await page.mouse.click(...hit)
    await wait()
    assert.equal(await page.inputValue('#choice-focusTarget'),'manual')
    assert.equal(await page.inputValue('#num-focusOffset'),'0')
    const mm=Number(await page.inputValue('#num-focusDistance'))
    assert.ok(mm>400&&mm<1200)
    await page.evaluate(()=>lab.setView(34,'portrait'))
    near((await capture()).lens.focus,mm)
    await press('#pickFocus')
    await page.keyboard.press('Escape')
    assert.equal(await page.getAttribute('#pickFocus','aria-pressed'),'false')
    await press('#lensReset')
    await page.evaluate(()=>lab.setView(28,'eyes'))
    const restored=await capture()
    assert.equal(restored.lens.amount,0)
    assert.ok(restored.textures<left.textures)
    for(const i of [0,1])near(restored.eyes[i].contrast,off.eyes[i].contrast,.05)
    assert.equal(restored.gl,0)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
