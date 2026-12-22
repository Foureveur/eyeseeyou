// Compare identical cameras and expression controls on the two builds.
import sharp from 'sharp'
const root='dist/etude04/',w=465,h=252,margin=10
const layers=[]
for(const [n,prefix] of ['old-',''].entries()){
  const left=margin+n*(w+margin)
  const title=n?'04    /    Mâchoire articulée':'03    /    Version précédente'
  const caption=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="52"><text x="12" y="33" font-family="Helvetica, sans-serif" font-size="18" fill="#f3e8da">${title}</text></svg>`)
  layers.push({left,top:0,input:caption})
  for(const [row,key] of ['Eliott-franc','Nova-grand'].entries()){
    const data=sharp(root+prefix+key+'.png')
    const {width,height}=await data.metadata()
    layers.push({left,top:52+row*(h+margin),input:await data.extract({
      left:Math.round(width*.07),top:Math.round(height*.177),
      width:Math.round(width*.86),height:Math.round(height*.492)
    }).resize(w,h).png().toBuffer()})
  }
}
await sharp({create:{width:2*w+3*margin,height:52+2*(h+margin),channels:3,background:'#1c1c20'}})
  .composite(layers).png().toFile('docs/Comparaison-04.png')
