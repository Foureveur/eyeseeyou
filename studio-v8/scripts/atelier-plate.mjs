// Contact sheets of WebGL frames. Only scaling, cropping and captions.
import sharp from 'sharp'
import {existsSync} from 'node:fs'
const root='dist/atelier/'
const background='#1a1b1e'
async function sheet(file,items,cols,w,h){
  const gap=8,caption=49
  const layers=[]
  for(const [i,[name,label,crop]] of items.entries()){
    const top=gap+Math.floor(i/cols)*(h+caption+gap)
    const left=gap+i%cols*(w+gap)
    let picture=sharp(root+name+'.png')
    if(crop)picture=picture.extract(crop)
    layers.push({top,left,input:await picture.resize(w,h,{fit:crop?'cover':'contain',background}).flatten({background}).png().toBuffer()})
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${caption}">
      <rect width="100%" height="100%" fill="${background}"/>
      <text x="20" y="29" font-family="Helvetica, sans-serif" font-size="18" fill="#ece6df">${label}</text>
    </svg>`
    layers.push({top:top+h,left,input:Buffer.from(svg)})
  }
  await sharp({create:{width:gap+(w+gap)*cols,height:gap+(h+caption+gap)*Math.ceil(items.length/cols),
    channels:3,background:'#0c0d0e'}}).composite(layers).png().toFile('docs/'+file+'.png')
}
await sheet('Atelier-03',[
  ['portrait','Eliott   /   Repos'],['sourire','Sourire léger'],['franc','Sourire franc'],
  ['pavillon','Pavillon'],['mono-solo','Cyclope   /   Enveloppe'],['mono-iris','Cyclope   /   Iris']
],3,454,434)
if(existsSync(root+'avant-grand.png')){
  const crop={left:303,top:533,width:400,height:252}
  await sheet('Sourire-03',[
    ['avant-sourire','Avant   /   Sourire à 72 %',crop],['apres-sourire','Après   /   Sourire à 72 %',crop],
    ['avant-grand','Avant   /   Sourire à 100 %',crop],['apres-grand','Après   /   Sourire à 100 %',crop]
  ],2,400,252)
}
