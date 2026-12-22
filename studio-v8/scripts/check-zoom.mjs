// Re-render every pose from a fresh page. Compare the WebGL framebuffer
// before any CSS, captions or HTML controls. Never register or warp a frame.
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'
const ref=JSON.parse(await readFile('reference/naturel-515.json','utf8'))
const upper=JSON.parse(await readFile('reference/landmarks.json','utf8')).open.right.contour
const withFade=process.argv.includes('--fondu')
const prefix=withFade?'fondu-':'continu-'
const reportFile=withFade?'mesures-fondu.json':'mesures.json'
const base='http://127.0.0.1/'
const local=path=>fileURLToPath(new URL('../'+path,import.meta.url))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const areas={image:[0,0,1152,720],orbite:[90,86,904,550],pli:[160,97,690,161],
  arcade:[490,65,205,90],hautExterne:[863,116,132,112],coinExterne:[937,366,80,93],tempe:[1030,145,108,435],
  coinInterne:[92,374,143,147],cilsSuperieurs:[240,171,700,236],cilsFermes:[200,456,765,173],
  iris:[391,274,333,268],bordHumide:[190,466,627,98],grainInterne:[12,12,100,174],
  grainExterne:[880,132,100,124],grainSousOeil:[556,613,225,100],angleSombre:[1090,2,60,117],frange:[700,230,180,73]}
// Detail magnitude is independent of exact registration. A match does
// not imply that individual marks occupy the same image coordinates.
function luminance(bytes,p){return .2126*bytes[p]+.7152*bytes[p+1]+.0722*bytes[p+2]}
function lashShadow(bytes){
  const pixelsPerMM=ref.viewport.height/ref.poses.open.viewport[1]
  const samples=upper.filter(([x])=>x>=731&&x<920)
  const total=samples.reduce((sum,[x,y])=>sum+luminance(bytes,
    3*(ref.viewport.width*Math.floor(y+.75*pixelsPerMM)+Math.floor(x))),0)
  return +(total/samples.length).toFixed(2)
}
function metrics(ref,frame,[x,y,w,h]){
  let sum=0,square=0,plus=0,total=w*h*3,yRef=0,yFrame=0,gradientRef=0,gradient3D=0
  const bins=new Uint32Array(256)
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const p=(j*1152+i)*3
    const a=luminance(ref,p),b=luminance(frame,p)
    yRef+=a
    yFrame+=b
    if(j>y){
      gradientRef+=(a-luminance(ref,p-3*1152))**2
      gradient3D+=(b-luminance(frame,p-3*1152))**2
    }
    for(let k=p;k<p+3;k++){
      const d=Math.abs(ref[k]-frame[k])
      sum+=d;square+=d*d;bins[d]++
    }
  }
  let n=0
  while((n+=bins[plus])<total*.95)plus++
  return {mae:+(sum/total).toFixed(3),rmse:+Math.sqrt(square/total).toFixed(3),p95:plus,yRef:+(yRef/(w*h)).toFixed(2),y3D:+(yFrame/(w*h)).toFixed(2),
    rmsDyRef:+Math.sqrt(gradientRef/(w*(h-1))).toFixed(2),rmsDy3D:+Math.sqrt(gradient3D/(w*(h-1))).toFixed(2)}
}
const report={mode:withFade?'5.15 avec fondu et F avec spot 3D':'5.15 et E sans fondu',description:'Écarts absolus par canal sRGB sur 255. RMS vertical de luminance entre pixels voisins pour le détail local. Poses indépendantes. Aucun recalage.',viewport:ref.viewport,areas,poses:{}}
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  report.browser=browser.version()
  await mkdir('dist/review',{recursive:true})
  const errors=[]
  for(const name of ['open','half','closed']){
    const pose=ref.poses[name]
    const orig=await readFile(withFade?'reference/'+pose.file:'comparaison/sans-fondu-'+name+'.png')
    if(withFade)assert.equal(sha(orig),pose.sha256)
    const page=await browser.newPage({viewport:ref.viewport,deviceScaleFactor:1})
    page.on('pageerror',e=>errors.push(String(e))).on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),path=url.pathname.slice(1)||'index.html'
      if(url.origin!==new URL(base).origin||!/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/.test(path))
        return route.abort()
      return route.fulfill({path:local(path)})
    })
    await page.goto(base+(withFade?'':'?profile=Naturel&frame=eye&peau=E'))
    await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye')
    assert.equal(await page.evaluate(()=>lab.face.material.studyStage.value),withFade?5:4)
    const data=await page.evaluate(pose=>{
      const first=lab.canvas.toDataURL()
      lab.refresh(pose)
      const png=lab.canvas.toDataURL()
      return {first:first===png,png,frame:lab.frame,origin:lab.c.originEye,geometry:lab.rig.eyes.map(e=>({center:[...e.center],radius:e.radius}))}
    },pose.pose)
    await page.close()
    assert.equal(data.origin,true)
    if(name==='open')assert.ok(data.first,'Le premier rendu ne correspond pas au neutre')
    for(const key of ['time','x','y','pupil','blink','near','breath','wetness','left','right']){
      assert.deepEqual(data.frame[key],pose.frame[key],name+' '+key)
    }
    const candidate=Buffer.from(data.png.split(',')[1],'base64')
    const [a,b]=await Promise.all([orig,candidate].map(png=>sharp(png).removeAlpha().raw().toBuffer()))
    assert.equal(a.length,1152*720*3)
    assert.equal(a.length,b.length)
    const results=Object.fromEntries(Object.entries(areas).map(([k,v])=>[k,metrics(a,b,v)]))
    const entry=report.poses[name]={pose:pose.pose,left:data.frame.left,right:data.frame.right,geometry:data.geometry,
      original:sha(orig),candidate:sha(candidate),regions:results}
    for(const k of ['arcade','hautExterne','coinExterne','tempe']){
      const {y3D,yRef}=results[k]
      assert.ok(Math.abs(y3D-yRef)<5,name+' '+k+' écart de luminance '+(y3D-yRef))
    }
    if(name==='open'){
      entry.ombreCils={distanceMM:.75,yRef:lashShadow(a),y3D:lashShadow(b)}
      assert.ok(Math.abs(entry.ombreCils.yRef-entry.ombreCils.y3D)<3,'Ombre près du bord externe')
      for(const k of ['grainInterne','grainExterne','grainSousOeil','tempe','frange']){
        const {rmsDy3D,rmsDyRef}=results[k]
        assert.ok(Math.abs(rmsDy3D/rmsDyRef-1)<.20,'Perte ou excès de grain '+k)
      }
      if(withFade)assert.ok(results.angleSombre.y3D<9,'Pénombre du coin supérieur droit')
    }
    console.log(name,Object.entries(results).map(([k,v])=>k+' '+v.mae).join(' · '))
    await writeFile('dist/review/'+prefix+name+'.png',candidate)
    // Guardrails on *change*, not an automatic judgement of realism.
    const expected=await readFile('comparaison/'+prefix+name+'.png').catch(()=>null)
    if(!process.argv.includes('--update')&&expected){
      const c=await sharp(expected).removeAlpha().raw().toBuffer()
      entry.regression=metrics(c,b,areas.image)
      assert.ok(entry.regression.mae<1.5&&entry.regression.p95<=5,'Rendu modifié. Examiner les trois poses avant de changer les témoins.')
    }
  }
  assert.deepEqual(errors,[])
  await writeFile('dist/review/'+reportFile,JSON.stringify(report,null,2))
  if(process.argv.includes('--update')){
    for(const name of ['open','half','closed']){
      const file=prefix+name+'.png'
      await writeFile('comparaison/'+file,await readFile('dist/review/'+file))
    }
    await writeFile('comparaison/'+reportFile,JSON.stringify(report,null,2)+'\n')
  }
}finally{await browser.close()}
