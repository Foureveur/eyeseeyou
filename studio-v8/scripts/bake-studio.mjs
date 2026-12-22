// Rebuild the corneal reflection map from the CC0 panorama. See docs/STUDIO.md.
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {FloatType} from 'three'
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js'
import sharp from 'sharp'

const file=await readFile(process.argv[2]??'dist/studio_small_08_1k.hdr')
const sha256=createHash('sha256').update(file).digest('hex')
if(sha256!=='f6a989f89432eb4eee3191364a9c1ceed195c4ec3544173a3c04fd96cb91d0ba')
  throw Error('Panorama inattendu. Voir docs/STUDIO.md.')
const hdr=new RGBELoader().setDataType(FloatType).parse(
  file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength))
const width=512,height=256,range=112
if(hdr.width!==2*width||hdr.height!==2*height)throw Error('Dimensions HDRI inattendues')
const rgba=Buffer.alloc(width*height*4)
let peak=0,error=0,energy=0
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const out=4*(y*width+x),i=8*(y*hdr.width+x),j=i+4*hdr.width
  // Box filter in linear light, before packing. The first row is the zenith.
  const rgb=[0,1,2].map(c=>(hdr.data[i+c]+hdr.data[i+c+4]+hdr.data[j+c]+hdr.data[j+c+4])*.25)
  const max=Math.max(...rgb)
  peak=Math.max(peak,max)
  if(!Number.isFinite(max)||max>range)throw Error('Dépassement du domaine RGBM')
  // Square-root multiplier reduces losses from browser PNG alpha round trips.
  const a=rgba[out+3]=Math.max(1,Math.ceil(255*Math.sqrt(max/range)))
  const scale=range*(a/255)**2
  for(let c=0;c<3;c++){
    const v=rgba[out+c]=Math.round(255*rgb[c]/scale)
    energy+=rgb[c]
    error+=Math.abs(rgb[c]-scale*v/255)
  }
}
const target='assets/studio.png'
const {size}=await sharp(rgba,{raw:{width,height,channels:4}})
  .png({compressionLevel:9,palette:false}).toFile(target)
const decoded=await sharp(target).raw().toBuffer()
if(!rgba.equals(decoded))throw Error('Le PNG altère les composantes RGBM')
console.log({target,size,peak,relativeError:error/energy})
