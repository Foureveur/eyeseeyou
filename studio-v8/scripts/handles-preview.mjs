// node scripts/handles-preview.mjs [--motion]
// Render the offline build. Overlay only the displacement of the actual
// HM08 corners, in the same camera projection as the unmarked clay.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {frankSmile} from '../src/smile-cycle.js'

const width=468,height=408,gap=6,margin=20,header=110
const paper='#18191c',ink='#f2eee9',warm='#f4c597'
const motion=process.argv.includes('--motion')
const angles=[0,-34]
const poses=[['Repos',0,0],['Une commissure',1,0],['Deux commissures',1,1]]
const svg=(w,h,body)=>Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><g font-family="Helvetica, sans-serif" fill="${ink}">${body}</g></svg>`)

// All views share the same scale, the same lighting and the same face.
// Project the handle centres again at each new pose, including depth.
async function render(page,left,right){
  return page.evaluate(({left,right,angles,width,height})=>{
    const {canvas,controls,face,rig}=lab
    const camera=controls.object
    const ids=rig.cornerIds
    if(ids?.length!==2)throw Error('Compiler la version avec poignées avant la capture.')
    lab.handles.setPose({cornerLX:-4*left,cornerLY:5.8*left,cornerRX:4*right,cornerRY:5.8*right})
    const attr=face.geometry.attributes.position
    return angles.map(angle=>{
      const a=angle*Math.PI/180
      controls.target.set(angle?-6:0,-29,16)
      camera.position.set(Math.sin(a),.024,Math.cos(a)).multiplyScalar(260).add(controls.target)
      controls.update()
      lab.draw()
      if(lab.renderer.getContext().getError())throw Error('Erreur WebGL')
      if(Math.abs(canvas.width/canvas.height-width/height)>.002)throw Error('Cadrage inattendu')
      const points=Array.from(ids,id=>{
        const p=controls.target.clone().fromBufferAttribute(attr,id).project(camera)
        return [(1+p.x)*width/2,(1-p.y)*height/2]
      })
      return {points,png:canvas.toDataURL('image/png').split(',')[1]}
    })
  },{left,right,angles,width,height})
}

async function annotated(view,reference){
  const marks=view.points.map(([x,y],i)=>{
    const [u,v]=reference.points[i]
    const len=Math.hypot(u-x,v-y)
    assert.ok(x>10&&x<width-10&&y>10&&y<height-10)
    const trace=len>8?`
      <path d="M${u} ${v}L${x} ${y}" stroke="#462f21" stroke-opacity=".62" stroke-width="2.8"/>
      <path d="M${u} ${v}L${x} ${y}" stroke="${warm}" stroke-width="1.6"/>
      <circle cx="${u}" cy="${v}" r="2.4" fill="${warm}" stroke="#533729" stroke-width="1.1"/>`:''
    return trace+`<g transform="translate(${x} ${y})">
      <circle r="5.6" fill="#28190f" fill-opacity=".72" stroke="#291c18" stroke-width="2"/>
      <circle r="5.3" fill="none" stroke="${warm}" stroke-width="1.7"/>
      <circle r="1.85" fill="${warm}"/>
    </g>`
  }).join('')
  return sharp(Buffer.from(view.png,'base64')).resize(width,height,{fit:'fill'})
    .flatten({background:'#313236'}).composite([{input:svg(width,height,marks)}]).png().toBuffer()
}

async function board(page,rest){
  const w=2*margin+3*width+2*gap,h=header+2*height+gap+54
  const headers=poses.map(([label],i)=>`<g transform="translate(${margin+i*(width+gap)} 91)">
    <text font-size="16" fill="${warm}">0${i+1}</text><text x="35" font-size="21">${label}</text>
  </g>`).join('')
  const lettering=svg(w,h,`
    <text x="${margin}" y="41" font-size="30">Traction des commissures</text>
    <text x="${w-margin}" y="39" text-anchor="end" font-size="16" letter-spacing="3" fill="${warm}">EYESEEYOU  /  10</text>
    <path d="M${margin} 59H${w-margin}" stroke="#45464b"/>
    ${headers}
    <text x="${margin}" y="${h-19}" font-size="17" fill="#c6c6c8">Chaque commissure sollicitée se déplace de 4 mm vers l’extérieur et de 5,8 mm vers le haut.</text>
    <text x="${w-margin}" y="${h-19}" text-anchor="end" font-size="14" letter-spacing="2" fill="#c6c6c8">NOVA  /  ARGILE</text>`)
  const layers=[{input:lettering,top:0,left:0}]
  for(const [i,[,l,r]] of poses.entries()){
    const pair=i?await render(page,l,r):rest
    for(const [j,view] of pair.entries()){
      for(const [k,[x,y]] of view.points.entries()){
        const [u,v]=rest[j].points[k]
        if(k?r:l)assert.ok(y<v-9,'La commissure active doit remonter')
        else assert.ok(Math.hypot(x-u,y-v)<1,'La commissure libre dérive')
      }
      layers.push({input:await annotated(view,rest[j]),top:header+j*(height+gap),left:margin+i*(width+gap)})
    }
  }
  const file='docs/Poignees-10.png'
  await sharp({create:{width:w,height:h,channels:3,background:paper}}).composite(layers).png().toFile(file)
  console.log(file,w,h)
}

// Keep the full temporal contour in frame, even when rotated. The
// underlying smile is sampled without the interactive corner controls.
async function temples(page){
  const cellW=858,cellH=748
  const w=2*margin+2*cellW+gap,h=header+3*cellH+2*gap+54
  const headers=['Relief initial','Arrondi des tempes'].map((label,i)=>
    `<g transform="translate(${margin+i*(cellW+gap)} 91)">
      <text font-size="16" fill="${warm}">0${i+1}</text><text x="35" font-size="21">${label}</text>
    </g>`).join('')
  const lettering=svg(w,h,`
    <text x="${margin}" y="41" font-size="30">Jonction du front et des tempes</text>
    <text x="${w-margin}" y="39" text-anchor="end" font-size="16" letter-spacing="3" fill="${warm}">EYESEEYOU  /  10</text>
    <path d="M${margin} 59H${w-margin}" stroke="#45464b"/>
    ${headers}
    <text x="${margin}" y="${h-19}" font-size="17" fill="#c6c6c8">De face au repos, puis à 20° au repos et en plein sourire.</text>
    <text x="${w-margin}" y="${h-19}" text-anchor="end" font-size="14" letter-spacing="2" fill="#c6c6c8">NOVA  /  ARGILE</text>`)
  const layers=[{input:lettering,top:0,left:0}]
  for(const [j,angle] of [0,20,20].entries()){
    const pair=await page.evaluate(({angle,pose})=>{
      const {canvas,controls}=lab
      const a=angle*Math.PI/180
      controls.target.set(angle?15:0,-6,-25)
      controls.object.position.set(Math.sin(a),.012,Math.cos(a)).multiplyScalar(442).add(controls.target)
      controls.update()
      return [0,1].map(templeRound=>{
        lab.refresh({...pose,templeRound})
        if(lab.renderer.getContext().getError())throw Error('Erreur WebGL')
        return canvas.toDataURL('image/png').split(',')[1]
      })
    },{angle,pose:j===2?frankSmile:{smile:0,cheek:0,part:0,mouthOpen:0}})
    assert.ok(pair[0]!==pair[1],'Le curseur des tempes doit modifier le rendu')
    for(const [i,png] of pair.entries()){
      const input=await sharp(Buffer.from(png,'base64')).resize(cellW,cellH)
        .flatten({background:'#313236'}).png().toBuffer()
      layers.push({input,top:header+j*(cellH+gap),left:margin+i*(cellW+gap)})
    }
  }
  const file='docs/Tempes-10.png'
  await sharp({create:{width:w,height:h,channels:3,background:paper}}).composite(layers).png().toFile(file)
  console.log(file,w,h)
}

async function loop(page,rest){
  const frames=[],delay=[]
  const raw={width:2*width+gap,height,channels:3}
  const up=22,down=29,total=up+down
  for(let i=0;i<total;i++){
    const t=i<=up?i/up:(total-i)/down
    const s=t*t*t*(10+t*(-15+6*t))
    const pair=i?await render(page,s,0):rest
    const layers=await Promise.all(pair.map(async(v,j)=>({
      input:await annotated(v,rest[j]),left:j*(width+gap),top:0
    })))
    frames.push(await sharp({create:{...raw,background:paper}}).composite(layers).removeAlpha().raw().toBuffer())
    delay.push(i===0?550:i===up?475:40)
  }
  const returned=await render(page,0,0)
  assert.deepEqual(returned.map(v=>v.points),rest.map(v=>v.points))
  const file='docs/Poignees-10.webp'
  await sharp(Buffer.concat(frames),{raw:{...raw,pageHeight:height,height:height*frames.length}})
    .webp({quality:89,effort:3,delay,loop:0}).toFile(file)
  const meta=await sharp(file,{animated:true}).metadata()
  assert.ok(meta.pages>25&&meta.pageHeight===height)
  console.log(file,meta.pages,'images',meta.delay.reduce((a,b)=>a+b,0),'ms')
}

await mkdir('docs',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1265,height:816},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?profile=Nova')
  await page.waitForFunction(()=>window.lab)
  await page.evaluate(()=>{
    lab.refresh({mode:'clay',motion:false,slipMap:false,strainMap:false})
    lab.handles.enable()
  })
  const rest=await render(page,0,0)
  await board(page,rest)
  if(motion)await loop(page,rest)
  await page.evaluate(()=>lab.handles.disable())
  await temples(page)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
