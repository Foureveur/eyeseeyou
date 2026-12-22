// node scripts/check-limbus.mjs  —  mesures sur stdout, aucune capture écrite.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'

const local=path=>fileURLToPath(new URL('../'+path,import.meta.url))
const viewport={width:1152,height:720}
const angles=[52,53,54,55,56],elevation=-6
const gaze={x:0,y:.7,near:0,blink:0,pupil:.385}
const yMin=385,yMax=445,span=10,redMinusBlue=22

// À ces angles, x=460 est sur la sclère entre le pli nasal et l'iris.
// Interpoler le premier franchissement pour limiter les marches d'un pixel.
function trace(rgb){
  const xs=[]
  for(let y=yMin;y<=yMax;y++){
    const color=x=>{
      const i=3*(y*viewport.width+x)
      return rgb[i]-rgb[i+2]
    }
    let x=460
    assert.ok(color(x)<=redMinusBlue,'Départ hors de la sclère à y='+y)
    while(x<520&&color(x)<=redMinusBlue)x++
    assert.ok(x<520,'Bord coloré introuvable à y='+y)
    const a=color(x-1),b=color(x)
    xs.push(x-1+(redMinusBlue-a)/(b-a))
  }
  return xs
}

// Régression linéaire de x(y) sur les 11 points de chaque côté, centre inclus.
// Mesurer l'angle entre les tangentes en degrés.
function bends(xs){
  function slope(start){
    let num=0,den=0
    for(let i=0;i<=span;i++){
      const dy=i-span/2
      num+=dy*xs[start+i]
      den+=dy*dy
    }
    return num/den
  }
  const rows=[]
  for(let i=span;i<xs.length-span;i++){
    const above=slope(i-span),below=slope(i)
    const degrees=Math.abs(Math.atan(below)-Math.atan(above))*180/Math.PI
    rows.push({x:xs[i],y:yMin+i,above,below,degrees})
  }
  return rows
}

async function render(browser,archive){
  const base='http://127.0.0.1/',errors=[],views=[]
  const page=await browser.newPage({viewport,deviceScaleFactor:1})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const app=archive?'reference/v8/app.js':(process.argv[2]||'dist/app.js')
  const bundle=await readFile(local(app))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),path=url.pathname.slice(1)||'index.html'
    if(url.origin!==new URL(base).origin||!/^(index\.html|dist\/app\.js|src\/[\w.-]+\.css|assets\/[\w./-]+)$/.test(path))
      return route.abort()
    if(path==='dist/app.js')return route.fulfill({body:bundle,contentType:'text/javascript'})
    return route.fulfill({path:local(archive&&path==='index.html'?'reference/v8/index.html':path)})
  })
  await page.goto(base+'?profile=Naturel&frame=eye&peau=E')
  await page.waitForFunction(()=>window.lab?.quickViews?.current==='eye'&&!lab.quickViews.moving)
  for(const angle of angles){
    const {image,...state}=await page.evaluate(({angle,elevation,gaze})=>{
      lab.refresh(gaze)
      lab.quickViews.select('eye')
      const {target,object:cam}=lab.controls
      const d=cam.position.distanceTo(target),a=angle*Math.PI/180,e=elevation*Math.PI/180
      cam.position.set(d*Math.sin(a)*Math.cos(e),d*Math.sin(e),d*Math.cos(a)*Math.cos(e)).add(target)
      cam.lookAt(target)
      lab.draw()
      return {image:lab.canvas.toDataURL(),world:cam.matrixWorld.elements,projection:cam.projectionMatrix.elements,
        frame:lab.frame,stage:lab.face.material.studyStage.value,geometry:lab.rig.eyes.map(e=>[...e.center,e.radius])}
    },{angle,elevation,gaze})
    assert.equal(state.stage,4)
    const png=Buffer.from(image.split(',')[1],'base64')
    const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
    assert.deepEqual([info.width,info.height,info.channels],[viewport.width,viewport.height,3])
    const rows=bends(trace(data))
    const peak=rows.reduce((a,b)=>a.degrees>=b.degrees?a:b)
    views.push({angle,state,rows,peak})
  }
  await page.close()
  assert.deepEqual(errors,[])
  return {sha256:createHash('sha256').update(bundle).digest('hex'),views}
}

const browser=await chromium.launch({channel:'chrome'})
try{
  const a=await render(browser,true),b=await render(browser,false)
  const measures=a.views.map(({angle,state,peak},i)=>{
    const current=b.views[i]
    assert.deepEqual(current.state,state,'Caméra, pose ou éclairage différents à '+angle+'°')
    const sameRow=current.rows.find(row=>row.y===peak.y)
    return {azimuth:angle,referencePeak:peak,candidatePeak:current.peak,
      peakDeltaDegrees:current.peak.degrees-peak.degrees,candidateAtReferenceY:sameRow}
  })
  const report={browser:browser.version(),reference:a.sha256,candidate:b.sha256,
    viewport,elevation,gaze,yMin,yMax,span,redMinusBlue,measures}
  console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(4):v,2))
  for(const m of measures){
    assert.ok(m.candidatePeak.degrees<m.referencePeak.degrees*.5,
      'Le pic de pente doit au moins être divisé par deux à '+m.azimuth+'°')
  }
}finally{await browser.close()}
