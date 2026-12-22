// Captures from the offline WebGL scene at a common distance in each row.
import {chromium} from 'playwright'
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
import {vault16} from '../src/vault.js'

const b=await chromium.launch({channel:'chrome'})
const dir='dist/etude17'
await mkdir(dir,{recursive:true})
const page=await b.newPage({offline:true,viewport:{width:1440,height:900}})
const w=438,h=381,g=6,labels=[],layers=[]
async function shot(name,rows){
 const height=(h+g+42)*rows.length,width=(w+g)*rows[0][2].length+g
 labels.length=layers.length=0
 for(const [row,[angle,target,cases]] of rows.entries()){
   for(const [col,[label,pose]] of cases.entries()){
     const png=await page.evaluate(({angle,target,pose})=>{
       const {controls,canvas}=lab
       window.frozen??={...lab.c}
       lab.refresh({...window.frozen,...pose})
       const a=Math.PI*angle/180
       controls.target.set(...target.slice(0,3))
       controls.object.position.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(target[3]).add(controls.target)
       controls.update()
       lab.draw()
       return canvas.toDataURL('image/png').split(',')[1]
     },{angle,target,pose})
     const input=await sharp(Buffer.from(png,'base64')).extract({left:25,top:9,width:1014,height:882})
       .resize(w,h).flatten({background:'#303238'}).png().toBuffer()
     const left=g+(g+w)*col,top=row*(h+g+42)
     labels.push('<text x="'+(left+12)+'" y="'+(top+27)+'">'+label+'</text>')
     layers.push({input,top:top+42,left})
   }
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica, sans-serif" font-size="17" fill="#f3ece7">'+labels.join('')+'</g></svg>'
 await sharp({create:{width,height,channels:3,background:'#191a1d'}}).composite([...layers,{input:Buffer.from(svg),top:0,left:0}]).png().toFile(dir+'/'+name+'.png')
}
try{
 await page.goto(new URL('../EyeSeeYou.html?profile=Nova&lab=relief&zone=crane',import.meta.url).href)
 await page.waitForFunction(()=>window.lab)
 const arc=[['Bombé et liaison à zéro',vault16],['Front · Base',{}],['Départ −3 mm · bombé 5 mm',{foreheadCurve:5,foreheadStart:-3}]]
 await shot('Profil-17',[[90,[0,15,12,249],arc],[70,[15,16,2,275],arc.map(([s,c])=>[s,{...c,mode:'skin'}])],
   [90,[0,-12,28,185],[['Dos initial',{}],['Bosse · 2,5 mm',{humpHeight:2.5}],['Plus haute · 4 mm',{humpHeight:4,humpPosition:4,humpSpan:6}]]]])
 await shot('Arcade', [0,-25,-60].map(angle=>[angle,[-16,9,13,157],[['Sans appui',{ridgeProjection:0}],['Base',{}],['Appui interne × 1,6',{ridgeInner:1.6,mode:'skin'}]]]))
 const trial=[['Avant',{lidTransition:0,innerRim:0}],['Après',{}],['Peau',{mode:'skin'}]]
 await shot('Interne',[...[0,25,-31].map(a=>[a,[-17,-2,14,57],[['Avant',{innerRim:0,mode:'skin'}],['Après',{mode:'skin'}],['Argile',{}]]])])
 await shot('Sous', [[-62,[-30,-12,10,135],trial],[-35,[-30,-12,10,135],trial],[0,[-30,-12,10,135],trial]])
}finally{await b.close()}
