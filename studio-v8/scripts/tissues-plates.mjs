import sharp from 'sharp'
import {noses} from '../src/nose.js'
const dir='dist/etude07/'
const background='#1a1b1e'
function label(value,size,width,height,color='#f2efeb',weight=400){
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="0" y="${size}" font-family="Helvetica, sans-serif" font-size="${size}" fill="${color}" font-weight="${weight}">${value}</text></svg>`)
}
function plate(width,height,title,sub){
  const layers=[]
  const put=(input,left,top)=>layers.push({input,top,left})
  put(label('E Y E S E E Y O U    /    V 6      +      0 7',15,420,22,'#cdab8c'),30,23)
  put(label(title,32,780,48,'#ffffff',500),30,51)
  put(label(sub,17,width-690,28,'#ccc6bf'),682,63)
  async function shot(key,x,y,w,h,top=0,bottom=0){
    const pic=sharp(dir+key+'.png')
    const {width:W,height:H}=await pic.metadata()
    const offset=Math.round(H*top)
    const input=await pic.extract({left:0,top:offset,width:W,height:H-offset-Math.round(H*bottom)})
      .resize(w,h,{fit:'cover'}).flatten({background:'#303236'}).png().toBuffer()
    put(input,x,y)
  }
  async function save(file){
    await sharp({create:{width,height,channels:3,background}}).composite(layers).removeAlpha().png().toFile('docs/'+file+'-07.png')
  }
  return {put,shot,save}
}
for(const below of [false,true]){
  const board=plate(1360,987,below?'Face et dessous':'Six géométries de nez',below?'Nova    /    Face en argile et vue inférieure avec la peau':'Nova    /    Trois quarts avec la peau et profil en argile')
  for(const [i,name] of Object.keys(noses).entries()){
    const x=30+(i%2)*660,y=112+Math.floor(i/2)*287
    board.put(label('0'+(i+1),17,42,26,'#d7ad87'),x,y+3)
    board.put(label(name,22,400,29,'#f8f6f2',500),x+38,y)
    await board.shot(name+(below?'-face':'-peau'),x,y+39,318,225,.09,.08)
    await board.shot(name+(below?'-bas':'-profil'),x+322,y+39,318,225,below?.18:.09,below?.21:.08)
  }
  await board.save(below?'Narines':'Nez')
}
// The 06 archive is intentionally a separate executable. Refuse to
// fabricate an earlier pose with the current rig.
const pair=plate(1360,860,'Commissures et joues','Nova    /    Même éclairage, mêmes commandes, même caméra')
for(const [i,[id,title]] of [['ferme','Lèvres jointes'],['franc-argile','Sourire franc'],['coin','Sourire en coin']].entries()){
  const x=30+i*437
  pair.put(label(title,21,420,28),x,117)
  for(const [row,study] of ['06','07'].entries()){
    const top=159+row*342
    await pair.shot(study+'-Nova-'+id,x,top,426,292,.16,.08)
    pair.put(label('ÉTUDE   '+study,14,140,21,row?'#e1b690':'#bcb9b7'),x,top+300)
  }
}
await pair.save('Tissus')
