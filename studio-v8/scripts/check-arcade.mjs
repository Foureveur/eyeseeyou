// npm run build, then node scripts/check-arcade.mjs [earlier/EyeSeeYou.html]
// Offline render. Same lens, light, pose and seed in both columns.
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
const browser=await chromium.launch({channel:'chrome'})
const views=[
  ['Face · peau',0,'skin'],['Trois quarts · peau',32,'skin'],
  ['Face · volumes',0,'clay'],['Racine du nez · lumière rasante',-38,'clay']
]
const versions=process.argv[2]?[process.argv[2],'EyeSeeYou.html']:['EyeSeeYou.html']
const w=736,h=324,gutter=12,width=(w+gutter)*versions.length+gutter,height=56+(h+36)*views.length
const images=[],labels=[]
await mkdir('dist/etude13',{recursive:true})
try{
  for(const [col,version] of versions.entries()){
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:840}})
    await page.goto(pathToFileURL(resolve(version)).href+'?profile=Nova')
    await page.waitForFunction(()=>window.lab)
    for(const [row,[title,angle,mode]] of views.entries()){
      const png=await page.evaluate(({angle,mode})=>{
        const {controls,canvas}=lab
        lab.refresh({mode,motion:false,azimuth:mode==='clay'?-46:-22})
        const r=angle*Math.PI/180
        controls.target.set(0,-2,-18)
        controls.object.position.set(Math.sin(r)*425,0,Math.cos(r)*425).add(controls.target)
        controls.update()
        lab.draw()
        if(!lab.face.geometry.attributes.position.array.every(Number.isFinite))throw Error('Sommet non fini')
        return canvas.toDataURL('image/png').split(',')[1]
      },{angle,mode})
      const input=await sharp(Buffer.from(png,'base64')).resize(w,h,{fit:'cover'}).flatten({background:'#26272b'}).png().toBuffer()
      const left=gutter+col*(w+gutter),top=76+row*(h+36)
      const ver=col===versions.length-1?'Après':'Avant'
      labels.push('<text x="'+left+'" y="'+(top-9)+'">'+ver+'     /     '+title+'</text>')
      images.push({input,top,left})
    }
    if(col===versions.length-1){
      for(const [zone,key] of [['arcade','radixFlow'],['tempes','earPlane'],['philtrum','philtrumDepth'],['sourcils','browRoot']]){
        await page.goto(pathToFileURL(resolve(version)).href+'?lab=relief&zone='+zone)
        await page.waitForFunction(()=>window.lab)
        const num=page.locator('#num-'+key)
        if(!await num.isVisible())throw Error('Réglage introuvable '+key)
        await page.screenshot({path:'dist/etude13/'+zone+'-ui.png'})
        const saved=await num.inputValue()
        await num.fill('0.76')
        await num.press('Enter')
        await page.waitForFunction(key=>lab.c[key]===.76,key)
        await page.reload()
        await page.waitForFunction(key=>window.lab?.c?.[key]===.76,key)
        console.log(zone,key,saved)
      }
    }
    await page.close()
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica, sans-serif" fill="#efe9e2" font-size="15"><text x="12" y="31" font-size="20" fill="#f3bf8b">EYESEEYOU    /    13    ·    Arcade, racine du nez et tempes</text>'+labels.join('')+'</g></svg>'
  await sharp({create:{width,height,channels:3,background:'#191a1d'}}).composite([...images,{input:Buffer.from(svg)}]).png().toFile(versions.length>1?'docs/Arcade-13.png':'dist/etude13/arcade.png')
}finally{await browser.close()}
