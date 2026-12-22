import {chromium} from 'playwright'
import {writeFile,mkdir,readFile} from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const v6=path.resolve(process.env.V6||'../EyeSeeYou-V6')
const port=process.env.TEST_PORT||'5201'
const root='http://127.0.0.1:'+port+'/'
const errors=[],checks=[]
// The first local 6.22 archive has dry pod coordinates. The later
// build transfers the wet medial margin. Match the requested source.
const podSurface=(await readFile(path.join(v6,'src/cyclops.js'),'utf8')).includes('rig.medialMask')?'tissue':'original'
console.log('Comparaison 6.22 · surface cyclope',podSurface)
const matrix=[
  ['Nova',0],['trois quarts',34],['profil',87],['argile',0,1,{mode:'clay'}],
  ['os',0,1,{mode:'skull'}],['coupe',0,1,{mode:'split'}],
  ['regard',0,'eyes',{mode:'skin',x:.51,y:.18,blink:.21}],
  ['pupille chat',0,'eyes',{pupilShape:'cat',x:0,y:0,blink:0}],
  ['joues',0,1,{puffL:.68,puffR:.1,headYaw:4,pupilShape:'human'}],
  ['sourire','mouth',1,{headYaw:0,puffL:0,puffR:0,smile:.86,cheek:.8,mouthOpen:.6,part:.6}],
  ['sourire profil','mouthSide'],['langue','mouth',1,{tongueOut:.61,mouthOpen:.8}],
  ['base masculine',0,1,{mode:'clay',masculine:1}],
  ['cyclope',0,2.38,{subject:'cyclops',podSurface,mode:'skin',masculine:0,smile:0,cheek:0}]
]
const server=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:port},stdio:['ignore','pipe','inherit']})
let browser
try{
  await once(server.stdout,'data')
  browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
  await mkdir('dist/character',{recursive:true})
  const pages=await Promise.all([0,1].map(async i=>{
    const p=await browser.newPage({viewport:{width:1080,height:720}})
    p.on('pageerror',e=>errors.push(String(e)))
    if(!i)await p.route(root+'**',async r=>{
      const file=new URL(r.request().url()).pathname.slice(1)||'index.html'
      if(file.split('/').includes('..'))return r.abort()
      return r.fulfill({path:path.join(v6,file)})
    })
    await p.goto(root+'?profile=Nova')
    await p.waitForFunction(()=>window.lab?.rig)
    return p
  }))
  for(const entry of matrix){
    const values=await Promise.all(pages.map(async p=>p.evaluate(([name,view,zoom=1,changes={}])=>{
      lab.refresh(changes);lab.setView(view,zoom);lab.draw()
      return {data:lab.canvas.toDataURL(),pose:lab.frame.mech,eyes:lab.rig.eyes.map(e=>[...e.center,e.radius])}
    },entry)))
    assert.deepEqual(values[0].pose,values[1].pose)
    assert.deepEqual(values[0].eyes,values[1].eyes)
    const images=values.map(v=>Buffer.from(v.data.split(',')[1],'base64'))
    const [a,b]=await Promise.all(images.map(img=>sharp(img).raw().toBuffer()))
    assert.equal(a.length,b.length)
    let delta=0,peak=0
    for(let i=0;i<a.length;i+=4){
      const err=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))
      if(err){delta++;peak=Math.max(err,peak)}
    }
    const hash=buffer=>createHash('sha256').update(buffer).digest('hex')
    const row={view:entry[0],pixels:a.length/4,delta,peak,ref:hash(a),v7:hash(b)}
    checks.push(row)
    console.log(entry[0],delta,peak)
    if(delta)await Promise.all(images.map((img,i)=>writeFile('dist/character/'+entry[0]+'-'+(i+6)+'.png',img)))
  }
  await writeFile('dist/character/result.json',JSON.stringify({checks,errors},null,2))
  assert.deepEqual(errors,[])
  assert.equal(checks.filter(c=>c.delta!==0).length,0)
}finally{
  await browser?.close()
  server.kill()
}
