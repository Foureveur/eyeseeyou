// Contact sheets of actual WebGL captures. No relighting or local reshaping.
import sharp from 'sharp'
import path from 'node:path'
import {mkdir,copyFile} from 'node:fs/promises'
const shots=process.env.SHOTS||'dist/shots'
const source=k=>k.startsWith('V5')?'docs/references/'+k+'.png':path.join(shots,k+'.png')
const bg='#08090b'
const label=(s,width)=>Buffer.from(`<svg width="${width}" height="67" xmlns="http://www.w3.org/2000/svg"><text x="30" y="44" font-size="21" fill="#ecddc9" font-family="Helvetica, sans-serif" letter-spacing="1.5">${s}</text></svg>`)
async function plate(title,items,w,h,cols,base=bg){
 const parts=[]
 for(const [i,[k,name,scale=1,y=0]] of items.entries()){
   const x=(i%cols)*(w+2), top=Math.floor(i/cols)*(h+69)
   const image=sharp(source(k)), meta=await image.metadata()
   const width=Math.round(meta.width*scale),height=Math.round(meta.height*scale)
   if(w>width||height+y>h)throw Error(k)
   const input=await image.resize(width,height,{fit:'fill'}).extract({left:Math.round((width-w)/2),top:0,width:w,height}).png().toBuffer()
   parts.push({input:label(name,w),left:x,top},{input,left:x,top:top+67+y})
 }
 const width=cols*(w+2)-2,height=Math.ceil(items.length/cols)*(h+69)
 await sharp({create:{width,height,channels:3,background:base}}).composite(parts).png().toFile('docs/'+title+'.png')
}
await mkdir('docs',{recursive:true})
const ratio=191/225
await plate('Comparaison',[
 ['V523','01   /   V5.23    ·    ARGILE'],['face','02   /   V6    ·    ARGILE',ratio,17],
 ['V523-peau','03   /   V5.23    ·    PEAU'],['live','04   /   V6    ·    PEAU',ratio,17]
],620,794,2,'#000')
await plate('Silhouette',[['face','01   /   FACE'],['angle','02   /   TROIS QUARTS'],['profile','03   /   PROFIL']],800,910,3,'#212227')
await plate('Couches',[['skull','01   /   OS ET CARTILAGES'],['muscle','02   /   MUSCLES'],['fat','03   /   GRAISSES'],['split','04   /   COUPE'],['face','05   /   ARGILE'],['look','06   /   PEAU']],700,910,3,'#1c1d21')
await plate('Expressions',[['neutral','01   /   REPOS'],['frown','02   /   FRONCEMENT'],['eyes','03   /   OUVERTURE'],['shut','04   /   FERMETURE']],920,910,2,'#1c1d21')
await plate('Profils',[['nacre','01   /   NACRE'],['face','02   /   NOVA'],['silex','03   /   SILEX']],680,910,3,'#1c1d21')
for(const k of ['lab','phone','phone-eyes','portrait','shutangle','parted','smile'])await copyFile(source(k),'docs/'+k+'.png')
