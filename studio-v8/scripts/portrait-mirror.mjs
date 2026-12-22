// Lab-only render probes. No access to a webcam, the microphone or a personal profile.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {createMirrorMotion,composeMirror} from '../src/mirror-motion.js'
import {studyPose} from '../src/mirror-studies.js'
import {vowelPoses} from '../tests/vowels.js'

const rest=createMirrorMotion().sample(null,0)
const vowels=vowelPoses()
function drive({head={},l={},r={},pose=rest.pose}={}){
  return composeMirror({pose,head:{...rest.head,...head},gaze:{
    left:{...rest.gaze.left,...l},right:{...rest.gaze.right,...r}}},'face',{puff:1})
}
const look={x:.82,y:.34}
const portraits=[
  ['Au repos',drive()],
  ['Regard seul',drive({l:look,r:look})],
  ['Clin d’œil',drive({l:{blink:1},head:{browOuterR:.9,browInnerR:.6}})],
  ['Sourcils froncés',drive({l:{squint:.5},r:{squint:.5},head:{browDownL:.99,browDownR:.72,sneerL:.27}})],
  ['Tête et regard opposés',drive({head:{yaw:-.43,roll:.13,pitch:.10},l:look,r:look})],
  ['Bouche grande ouverte',drive({pose:vowels.Grande})],
  ['Bisou',drive({pose:vowels.Bisou})],
  ['Joues gonflées',drive({head:{puff:1}})]
]
const lips=[['Repos',drive()],...Object.entries(vowels).map(([k,pose])=>[k,drive({pose})])]
const reference=key=>composeMirror(studyPose(key),'face')
const details=[
  ['Repos',drive()],['Tristesse',reference('triste')],['Menton ↑',reference('menton')],['Menton ↓',reference('bas')],
  ['Nez ↑',reference('nez')],['Lèvre ↑',reference('haut')],['Avancée',reference('avance')],['Langue',reference('langue')]
]
const browser=await chromium.launch({channel:'chrome'})
const report={}
async function board(page,poses,label,name,portrait){
  const w=portrait?334:360,h=portrait?396:240,pad=16,col=4
  const W=2*pad+col*w+3*6,H=112+2*(h+38)
  const images=[],labels=[]
  for(const [i,[title,driver]] of poses.entries()){
    const x=pad+(i%col)*(w+6),y=78+Math.floor(i/col)*(h+38)
    const {png,ratio,offset,extent}=await page.evaluate(({driver,portrait,detail,title})=>{
      const {canvas,controls,face,rig}=lab
      // Replace only the UI adapter. Retain the renderer, local-space
      // transforms, lip solver, contact and iris shading used in the mirror.
      lab.mirror={drive:driver,iris:true,brows:true}
      lab.setInputSource('mirror')
      lab.refresh({})
      const wide=detail&&['Repos','Tristesse'].includes(title)
      const nose=detail&&['Nez ↑','Lèvre ↑'].includes(title)
      const angle=title==='Avancée'?.98:['Menton ↑','Menton ↓'].includes(title)?.55:0
      const distance=wide?534:detail?227:portrait?615:188
      controls.target.set(0,wide?-23:nose?-40:detail?-64:portrait?-7:-58,portrait&&!detail?-24:16)
      controls.object.position.set(distance*Math.sin(angle),0,distance*Math.cos(angle)).add(controls.target)
      controls.update()
      lab.draw()
      const a=face.geometry.attributes.position
      const [l,r]=rig.cornerIds
      const width=a.getX(r)-a.getX(l)
      if(!a.array.every(Number.isFinite)||lab.renderer.getContext().getError())throw Error('Géométrie ou WebGL')
      const at=k=>a.getY(k)
      let extent=0
      for(let j=0;j<a.count;j++)if(at(j)<-44&&at(j)>-62&&a.getZ(j)>-30)extent=Math.max(extent,a.getX(j))
      return {png:canvas.toDataURL('image/png').split(',')[1],ratio:(at(520)-at(523))/width,
        offset:(at(l)+at(r))/2,extent}
    },{driver,portrait,title,detail:name==='Details'})
    report[title]={ratio,offset,extent}
    const input=await sharp(Buffer.from(png,'base64')).resize(w,h,{fit:'cover'}).flatten({background:'#303134'}).png().toBuffer()
    images.push({input,top:y,left:x})
    labels.push('<text x="'+x+'" y="'+(y-10)+'" font-size="16">'+title+'</text>')
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><g font-family="Helvetica, sans-serif" fill="#efe9e2"><text x="16" y="29" font-size="20" fill="#f3bf8b">EYESEEYOU    /    13      ·      '+label+'</text>'+labels.join('')+'<text x="16" y="'+(H-15)+'" font-size="14" fill="#acaeb3">Partiqle Studio     /     Poses synthétiques, sans caméra     ·     Rendu du modèle en argile</text></g></svg>'
  await sharp({create:{width:W,height:H,channels:3,background:'#191a1d'}}).composite([...images,{input:Buffer.from(svg)}]).png().toFile('docs/'+name+'-13.png')
}
try{
  const page=await browser.newPage({offline:true,viewport:{width:1160,height:640}})
  page.on('pageerror',e=>console.error(e.message))
  await page.goto(pathToFileURL(resolve('EyeSeeYou.html')).href+'?lab=mirror')
  await page.waitForFunction(()=>window.lab?.mirror)
  await board(page,portraits,'Visage et regard','Visage',true)
  await board(page,lips,'Ouverture et projection','Voyelles',false)
  await board(page,details,'Expressions et commandes isolées','Details',true)
  assert.ok(report.Grande.ratio>.4&&report.Bisou.ratio<.03&&report['Joues gonflées'].extent>report.Repos.extent+1)
  await writeFile('docs/Poses-13.json',JSON.stringify(report,null,2)+'\n')
  console.log(report)
}finally{await browser.close()}
