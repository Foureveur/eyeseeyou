// Match the frontal portraits on the same cameras with identical openings.
import sharp from 'sharp'
const root='dist/etude06/',w=384,h=206,pad=10
const layers=[]
for(const [col,[name,label]] of [['coin','Gauche'],['sym','Symétrique'],['inverse','Droite']].entries()){
  const left=pad+col*(w+pad)
  layers.push({left,top:0,input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="46"><text x="${w/2}" text-anchor="middle" y="29" font-family="Helvetica, sans-serif" font-size="17" fill="#eedac8">${label}</text></svg>`)})
  for(const [row,key] of ['Eliott','Nova'].entries()){
    const data=sharp(root+key+'-'+name+'.png')
    const {width:W,height:H}=await data.metadata()
    layers.push({left,top:46+row*(h+pad),input:await data.extract({
      left:Math.round(W*.09),top:Math.round(H*.235),
      width:Math.round(W*.82),height:Math.round(H*.477)
    }).resize(w,h).flatten({background:'#222226'}).png().toBuffer()})
  }
}
await sharp({create:{width:w*3+pad*4,height:46+2*(h+pad),channels:3,background:'#191a1d'}})
  .composite(layers).png().toFile('docs/Commissures-06.png')
