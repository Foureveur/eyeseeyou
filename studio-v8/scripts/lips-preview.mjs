// node scripts/lips-preview.mjs [--motion]
// Render the standalone build only. Capture the WebGL surface directly so
// the rig stays active without compositing its DOM controls onto the clay.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'

const width=468,height=268,gap=6,margin=20,header=59,caption=47,footer=54
const paper='#18191c',ink='#f2eee9',warm='#f4c597',grey='#c6c6c8'
const front={angle:0,x:0,z:24,distance:177}
const oblique={angle:-34,x:-4,z:21,distance:187}
const profile={angle:-88,x:-4,z:13,distance:146}
const left={cornerLX:-4,cornerLY:5.8}
const rows=[
  [front,[
    ['Repos','Face',{}],
    ['Lèvre supérieure','+4 mm',{lipUpperY:4}],
    ['Lèvre inférieure','−5 mm',{lipLowerY:-5}]
  ]],
  [front,[
    ['Glissement opposé','−2 / +2 mm',{lipUpperX:-2,lipLowerX:2}],
    ['Ouverture à gauche','+2,5 / −3 mm',{lipUpperL:2.5,lipLowerL:-3}],
    ['Rotation des commissures','+32° / −25°',{cornerLTilt:32,cornerRTilt:-25}]
  ]],
  [oblique,[
    ['Repos','Trois quarts',{}],
    ['Une commissure','4 / 5,8 mm',left],
    ['Deux commissures','4 / 5,8 mm',{...left,cornerRX:4,cornerRY:5.8}]
  ]],
  [profile,[
    ['Repos','Profil',{}],
    ['Projection des lèvres','+3 mm chacune',{lipUpperZ:3,lipLowerZ:3}],
    ['Avancée de la bouche','+5 mm',{lipAdvance:5}]
  ]]
]

async function capture(page,view,pose){
  const png=await page.evaluate(({view,pose})=>{
    const {canvas,controls,handles}=lab
    if(!handles.active)throw Error('Le mode de manipulation doit être actif.')
    handles.setPose(pose)
    for(const key in pose){
      if(handles.values[key]!==pose[key])throw Error('Commande absente ou modifiée dans le fichier autonome — '+key)
    }
    const a=view.angle*Math.PI/180
    controls.target.set(view.x,-60,view.z)
    controls.object.position.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(view.distance).add(controls.target)
    controls.update()
    lab.draw()
    if(lab.renderer.getContext().getError())throw Error('Erreur WebGL')
    return canvas.toDataURL('image/png').split(',')[1]
  },{view,pose})
  return sharp(Buffer.from(png,'base64')).resize(width,height,{fit:'cover',position:'centre'})
    .flatten({background:'#313236'}).png().toBuffer()
}

async function board(page){
  const w=2*margin+3*width+2*gap,h=header+rows.length*(caption+height)+footer
  const images=[],labels=[],references=new Map()
  for(const [j,[view,poses]] of rows.entries()){
    for(const [i,[name,value,pose]] of poses.entries()){
      const input=await capture(page,view,pose)
      if(!Object.keys(pose).length)references.set(view,input)
      else assert.ok(!input.equals(references.get(view)),'Pose sans effet — '+name)
      const left=margin+i*(width+gap),top=header+j*(caption+height)+caption
      images.push({input,top,left})
      labels.push(`<g transform="translate(${left} ${top-15})">
        <text font-size="16" fill="${warm}">${String(1+j*3+i).padStart(2,'0')}</text>
        <text x="34" font-size="20">${name}</text>
        <text x="${width-10}" text-anchor="end" font-size="16" fill="${grey}">${value}</text>
      </g>`)
    }
  }
  const lettering=Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
    <g font-family="Helvetica, sans-serif" fill="${ink}">
      <text x="${margin}" y="41" font-size="30">Mouvement des lèvres</text>
      <text x="${w-margin}" y="39" text-anchor="end" font-size="16" letter-spacing="3" fill="${warm}">EYESEEYOU  /  11</text>
      <path d="M${margin} 59H${w-margin}" stroke="#45464b"/>
      ${labels.join('')}
      <text x="${margin}" y="${h-19}" font-size="17" fill="${grey}">Chaque geste part du repos. Les valeurs indiquent les déplacements ou rotations demandés aux poignées.</text>
      <text x="${w-margin}" y="${h-19}" text-anchor="end" font-size="14" letter-spacing="2" fill="${grey}">NOVA  /  ARGILE</text>
    </g></svg>`)
  const file='docs/Levres-11.png'
  await mkdir('docs',{recursive:true})
  await sharp({create:{width:w,height:h,channels:3,background:paper}})
    .composite([{input:lettering,top:0,left:0},...images]).png().toFile(file)
  console.log(file,w,h)
}


// Four overlapping gestures. The lower lip starts a little later and
// relaxes into a unilateral smile before the final forward motion.
async function loop(page){
  const frames=[],delay=[]
  const raw={width:2*width+gap,height,channels:3}
  const fps=25,seconds=6
  const ease=t=>t<=0?0:t>=1?1:t*t*t*(10+t*(-15+6*t))
  for(let i=0;i<seconds*fps;i++){
    const t=i/fps
    const gesture=(a,b,c,d)=>ease((t-a)/(b-a))*ease((d-t)/(d-c))
    const up=gesture(.16,.76,.95,1.66)
    const down=gesture(1.22,1.84,2.01,2.65)
    const smile=gesture(2.31,3.10,3.46,4.23)
    const cheek=gesture(2.4,3.18,3.55,4.33)
    const advance=gesture(4.14,4.86,5.08,5.88)
    const pose={
      lipUpperY:3.3*up+.5*smile,lipLowerY:-3.1*down-.35*up,
      lipUpperL:.64*cheek,lipUpperR:.25*up,
      cornerLX:-3.45*smile+.55*advance,cornerLY:4.45*cheek,cornerLTilt:12*smile,
      cornerRX:.55*cheek-.55*advance,cornerRY:.45*cheek,
      lipAdvance:4.25*advance,lipLowerZ:.45*advance
    }
    const pair=[]
    for(const view of [front,profile])pair.push(await capture(page,view,pose))
    const layers=pair.map((input,j)=>({input,left:j*(width+gap),top:0}))
    const frame=await sharp({create:{...raw,background:paper}})
      .composite(layers).removeAlpha().raw().toBuffer()
    frames.push(frame)
    delay.push(1000/fps)
  }
  assert.ok(frames[0].equals(frames.at(-1)),'Le retour au repos doit être exact')
  const file='docs/Levres-11.webp'
  await sharp(Buffer.concat(frames),{raw:{...raw,pageHeight:height,height:height*frames.length}})
    .webp({quality:100,effort:3,delay,loop:0,lossless:true}).toFile(file)
  const info=await sharp(file,{animated:true}).metadata()
  const duration=info.delay.reduce((a,b)=>a+b,0)
  assert.ok(info.pages>100&&info.loop===0&&info.pageHeight===height&&duration===seconds*1000)
  console.log(file,info.pages,'images',duration,'ms')
}

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1265,height:816},offline:true,permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?lab=rig&profile=Nova')
  await page.waitForFunction(()=>window.lab?.handles?.active)
  await page.evaluate(()=>lab.refresh({mode:'clay',motion:false,slipMap:false,strainMap:false,focal:23}))
  await board(page)
  if(process.argv.includes('--motion'))await loop(page)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
