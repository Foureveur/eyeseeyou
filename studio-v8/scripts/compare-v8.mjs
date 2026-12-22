// Fixed pose and camera. Render the archived Continu bundle and each candidate
// in isolated browser contexts. Compare raw pixels, not screenshots of the UI.
import {chromium} from 'playwright'
import sharp from 'sharp'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const ref='ccb92b04a6888d44233fa82f1b3d412b74fbe464d9104da8845b62d5362f2b17'
const pass=process.argv[2]||'v8'
assert.ok(['initial','cils','v8','essai','retour','coin'].includes(pass))
const coin=pass==='coin',regression=pass==='v8'||pass==='retour'
const lifted=angle=>({angle,elevation:-6,y:.7})
const poses=coin?{
  repro:lifted(54),angle52:lifted(52),angle56:lifted(56),
  front:{},'spot-front':{},mi:{blink:.5},clos:{blink:1},haut:{y:1},bas:{y:-1},
  nasal:{x:-1},tempe:{x:1},trois:{angle:45},profil:{angle:78},regard:{frame:'pair'}
}:{
  open:{},down:{y:-1},up:{y:1},half:{blink:.5},closed:{blink:1},side:{x:1},
  oblique:{angle:45},profil:{angle:78},'profil-bas':{angle:78,y:-1},
  pair:{frame:'pair'},head:{frame:'head'},'spot-open':{},'spot-half':{blink:.5},'spot-closed':{blink:1},
  'profil-ferme':{angle:78,blink:1},'profil-mi':{angle:78,blink:.5},'profil-regard':{angle:78,x:.65},
  'profil-oppose':{angle:78,x:-.65},'pair-bas':{frame:'pair',y:-1},'retour':{}
}
const out=pass==='essai'?'dist/essai':coin||regression?'revue/coin':'revue'
await mkdir(out,{recursive:true})
if(pass!=='essai')assert.equal(process.argv.length<=3,true,'Pour une sélection de vues, utiliser essai')
const proof=pass==='essai'?null:await readFile('revue/initial.json','utf8').then(JSON.parse).catch(e=>{
  if(pass==='initial'&&e.code==='ENOENT')return null
  throw e
})
const app='reference/continu/app.js'
assert.equal(hash(await readFile(app)),ref)
const lashes='reference/continu/cils.js'
const candidate=hash(await readFile(pass==='cils'?lashes:'dist/app.js'))
const original='reference/v8/app.js'
const previous=JSON.parse(await readFile('revue/v8.json','utf8')).candidate
assert.equal(hash(await readFile(original)),previous)
if(pass==='cils')assert.equal(candidate,'80c8d416b76401c2e1bc27307cb9f84c96e6de5bda16a788e529cc105b040af6')
if(pass==='initial')assert.equal(candidate,ref)
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function render(stage){
  const frames={}
  const dir=regression||stage==='initial'||(stage==='continu'&&pass==='cils')?null:out+'/'+stage
  if(dir)await mkdir(dir,{recursive:true})
  const base='http://127.0.0.1/'
  for(const light of ['E','F']){
    const list=Object.entries(poses).filter(([id])=>id.startsWith('spot-')===(light==='F')&&(!process.argv[3]||process.argv.slice(3).includes(id)))
    if(!list.length)continue
    const page=await browser.newPage({viewport:{width:1152,height:720},deviceScaleFactor:1})
    page.on('pageerror',e=>errors.push(String(e))).on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),path=url.pathname.slice(1)||'index.html'
      if(url.origin!==new URL(base).origin||!/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/.test(path))return route.abort()
      if(coin&&stage==='v8'&&(path==='dist/app.js'||path==='index.html'))
        return route.fulfill({path:resolve(path==='dist/app.js'?original:'reference/v8/index.html')})
      const archive=stage==='continu'||stage==='cils'
      const file=archive&&path==='dist/app.js'?(stage==='cils'?lashes:app):archive&&path==='index.html'?'reference/continu/index.html':path
      return route.fulfill({path:resolve(file)})
    })
    await page.goto(base+'?profile=Naturel&frame=eye&peau='+light)
    await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
    for(const [id,pose] of list){
      // Check the original frontal budget on the optics alone. The extra
      // geometry gets a separate, stricter spatial check below.
      const settings=stage==='retour'?{corneaRelief:0,lashFollow:0}:
        stage==='limbe'||(stage==='v8'&&!coin)?{tearFold:0}:{}
      const result=await page.evaluate(({angle=0,elevation=0,frame='eye',...pose})=>{
        lab.refresh({x:0,y:0,near:0,blink:0,pupil:.385,...pose})
        lab.quickViews.select(frame)
        const {target,object:cam}=lab.controls
        if(angle){
          const d=cam.position.distanceTo(target),a=angle*Math.PI/180
          const b=elevation*Math.PI/180
          cam.position.set(d*Math.sin(a)*Math.cos(b),d*Math.sin(b),d*Math.cos(a)*Math.cos(b)).add(target)
          cam.lookAt(target)
        }
        lab.draw()
        return {image:lab.canvas.toDataURL(),world:cam.matrixWorld.elements,projection:cam.projectionMatrix.elements,
          frame:lab.frame,stage:lab.face.material.studyStage.value,geometry:lab.rig.eyes.map(e=>[...e.center,e.radius])}
      },{...pose,...settings})
      const {image,...state}=result
      assert.equal(state.stage,light==='F'?5:4)
      const png=Buffer.from(image.split(',')[1],'base64')
      const pixels=await sharp(png).ensureAlpha().raw().toBuffer()
      assert.equal(pixels.length,1152*720*4)
      // Keep the accepted evidence intact on a different GPU or if the
      // scene, settings or input assets have changed since validation.
      if(stage==='continu'&&proof)assert.equal(hash(pixels),proof.poses[id].reference,'Continu · '+id)
      if(dir)await writeFile(dir+'/'+id+'.png',png)
      frames[id]={state,pixels,sha256:hash(pixels)}
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
  return frames
}
function compare(a,b){
  assert.deepEqual(a.state,b.state)
  let changed=0,max=0,sum=0,rgb=0,over5=0
  for(let i=0;i<a.pixels.length;i+=4){
    let diff=0
    for(let k=i;k<i+4;k++){
      const d=Math.abs(a.pixels[k]-b.pixels[k])
      if(k<i+3)rgb+=d
      sum+=d;diff=Math.max(diff,d)
    }
    if(diff)changed++
    if(diff>5)over5++
    max=Math.max(max,diff)
  }
  return {changed,max,mae:sum/a.pixels.length,maeRGB:rgb/(a.pixels.length*.75),over5}
}
async function reviewCorner(){
  const old=await render('v8'),limbus=await render('limbe'),full=await render('affine')
  const report={browser:browser.version(),reference:previous,candidate,poses:{}}
  for(const [id,pose] of Object.entries(poses)){
    const a=old[id],b=limbus[id],c=full[id]
    const optics=compare(a,b),fold=compare(b,c)
    report.poses[id]={pose,v8:a.sha256,limbe:b.sha256,affine:c.sha256,optics,fold}
    console.log(id, 'limbe',optics.changed, 'coin',fold.changed)
    if(id==='clos')assert.equal(c.sha256,a.sha256,'Œil fermé modifié')
    if(id==='front'||id==='spot-front'){
      assert.equal(optics.changed,0,'Dérive du limbe de face')
      const box=[1152,720,0,0]
      for(let i=0;i<c.pixels.length;i+=4){
        if(c.pixels.readUInt32LE(i)===a.pixels.readUInt32LE(i))continue
        const x=i/4%1152,y=Math.floor(i/4/1152)
        box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y)
        box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y)
      }
      report.poses[id].changedBox=box
      assert.ok(fold.changed>0&&box[0]>=100&&box[1]>=300&&box[2]<330&&box[3]<550,
        'Changement hors du coin interne de face · '+box.join(','))
      console.log(id,box)
    }
  }
  await writeFile(out+'/mesures.json',JSON.stringify(report,null,2)+'\n')
}
async function reviewOriginal(){
  const a=await render('continu'),b=await render(pass)
  const report={browser:browser.version(),reference:ref,candidate,pass,poses:{}}
  for(const id in a){
    const metric=compare(a[id],b[id])
    report.poses[id]={reference:a[id].sha256,candidate:b[id].sha256,...metric}
    console.log(id,metric.changed,'px, max',metric.max)
    if(pass==='initial'||pass==='retour'||(pass==='cils'&&!poses[id].y))assert.equal(metric.changed,0,id)
    if(pass==='v8'&&['open','spot-open'].includes(id)){
      assert.ok(metric.maeRGB<.25&&metric.over5<830,'Dérive du rendu de face')
    }
  }
  if(a.retour&&a.open)assert.equal(b.retour.sha256,b.open.sha256)
  await writeFile(out+'/'+pass+'.json',JSON.stringify(report,null,2)+'\n')
}
try{
  if(coin)await reviewCorner()
  else await reviewOriginal()
}finally{await browser.close()}
