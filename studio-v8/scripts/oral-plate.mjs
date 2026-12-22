// Run after BASELINE=/path/to/04.html node scripts/visage05.mjs
import sharp from 'sharp'
import assert from 'node:assert/strict'
const dir='dist/etude05/',w=476,h=236,pad=12,header=50
const layers=[]
// Count transparent components enclosed by an opaque silhouette. Exclude
// the real background, reached from the perimeter even in oblique views.
async function holesInFace(pic){
  const {data,info:{width:w,height:h}}=await pic.clone().extractChannel(3).raw().toBuffer({resolveWithObject:true})
  const todo=new Uint32Array(w*h)
  let count=0
  function visit(k){if(data[k]<=128){data[k]=255;todo[count++]=k}}
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x)}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
  while(count){
    const k=todo[--count]
    if(k%w)visit(k-1)
    if(k%w<w-1)visit(k+1)
    if(k>=w)visit(k-w)
    if(k<w*(h-1))visit(k+w)
  }
  return data.reduce((s,v)=>s+Number(v<=128),0)
}
const views=[
  ['Eliott-franc',.5,.454,.84],
  ['Eliott-ouvert',.5,.538,.84],
  ['Nova-biais',.545,.556,.71]
]
for(const [col,tag] of ['04','05'].entries()){
  const left=pad+col*(w+pad)
  const title=col?'05    /    Lèvres et cavité buccale':'04    /    Étude précédente'
  const head=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${header}"><text x="12" y="32" font-family="Helvetica, sans-serif" font-size="18" fill="#f3e8da">${title}</text></svg>`)
  layers.push({left,top:0,input:head})
  for(const [row,[view,x,y,size]] of views.entries()){
    const pic=sharp(dir+(col?'':'old-')+view+'.png')
    const {width:W,height:H}=await pic.metadata()
    const width=Math.round(W*size),height=Math.round(width*h/w)
    const area={left:Math.round(x*W-width/2),top:Math.round(y*H-height/2),width,height}
    const holes=await holesInFace(pic)
    console.log(tag,view,holes,'pixels transparents dans le visage')
    if(col)assert.equal(holes,0)
    const crop=pic.extract(area)
    const input=await crop.resize(w,h).flatten({background:'#505765'}).png().toBuffer()
    layers.push({input,top:header+row*(h+pad),left})
  }
}
await sharp({create:{width:w*2+pad*3,height:header+views.length*(h+pad),channels:3,background:'#191a1e'}})
  .composite(layers).png().toFile('docs/Comparaison-05.png')
