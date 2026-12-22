// npm run build && node scripts/comparer-reference.mjs
// The head-only CC0 OBJ is an offline benchmark. No reference geometry is
// fetched by EyeSeeYou or included in the live rig.
import {chromium} from 'playwright'
import {loadReference,spacing} from './oval-reference.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const {pos,tri}=loadReference()
const encode=a=>Buffer.from(a.buffer).toString('base64')
const reference={spacing,position:encode(Float32Array.from(pos)),index:encode(Uint32Array.from(tri))}
const url=new URL('../EyeSeeYou.html?profile=Nova&lab=relief&zone=largeur&material=clay',import.meta.url).href
const browser=await chromium.launch({channel:'chrome'})
const w=504,h=610,g=10,top=106,width=3*w+4*g,height=top+2*(h+g)+42
const images=[],labels=[]
const corner=process.argv.includes('--coin')
const name=corner?'docs/Orbite-16.png':process.argv[2]??'docs/Visage-15.png'
const names=corner?['Nova   /   15','Blender Studio   /   Référence','Nova   /   16']:
  ['Nova   /   14','Blender Studio   /   Référence','Nova   /   15']
try{
  const page=await browser.newPage({offline:true,viewport:{width:1540,height:1010}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  await page.goto(url)
  await page.waitForFunction(()=>window.lab)
  await page.evaluate(({position,index,spacing})=>{
    const {head,face,rig}=lab
    const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer
    const geo=new face.geometry.constructor(),Attribute=face.geometry.attributes.position.constructor
    geo.setAttribute('position',new Attribute(new Float32Array(bytes(position)),3))
    geo.setIndex(new Attribute(new Uint32Array(bytes(index)),1))
    geo.computeVertexNormals()
    const clay=new face.material.constructor({color:0xd6d5d4,roughness:.68})
    const mesh=new face.constructor(geo,clay)
    mesh.castShadow=mesh.receiveShadow=true
    // Translation to the binocular midpoint, then just ONE uniform scale.
    const [a,b]=rig.eyes.map(e=>e.mesh.position)
    mesh.scale.setScalar(a.distanceTo(b)/spacing)
    mesh.position.copy(a).lerp(b,.5)
    head.parent.add(mesh)
    mesh.visible=false
    lab.benchmark=mesh
  },reference)
  for(const [col,title] of names.entries()){
    const left=g+(g+w)*col
    labels.push('<text x="'+(left+8)+'" y="85" fill="'+(col===2?'#ffcd94':'#e5e3e1')+'">'+title+'</text>')
    for(const [row,yaw] of (corner?[-18,-34]:[0,34]).entries()){
      const png=await page.evaluate(({col,yaw,corner})=>{
        const {controls,renderer,head,face,canvas,benchmark,rig}=lab
        lab.compareSide(corner?(col===0?'15':null):(col===0?'14':'15'))
        lab.refresh({mode:'clay',motion:false,azimuth:-33,focal:23})
        const [l,r]=rig.eyes.map(e=>e.mesh.position)
        benchmark.position.copy(l).lerp(r,.5)
        const a=yaw*Math.PI/180
        if(corner){
          controls.target.copy(r)
          controls.target.x+=9
          controls.target.y+=2
          controls.target.z+=9
        }else controls.target.set(yaw?16:0,-4,-10)
        controls.object.position.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(corner?135:545).add(controls.target)
        controls.update()
        lab.draw()
        head.visible=col!==1
        benchmark.visible=!head.visible
        // Omit the baked vertex AO on both meshes.
        const old=face.material
        face.material=benchmark.material
        const eyes=rig.eyes.map(e=>e.mesh.material)
        for(const e of rig.eyes)e.mesh.material=benchmark.material
        renderer.render(head.parent,controls.object)
        const image=canvas.toDataURL('image/png').split(',')[1]
        face.material=old
        rig.eyes.forEach((e,i)=>e.mesh.material=eyes[i])
        head.visible=true
        benchmark.visible=false
        return image
      },{col,yaw,corner})
      const input=await sharp(Buffer.from(png,'base64')).resize(w,h,{fit:'cover'}).flatten({background:'#303238'}).png().toBuffer()
      images.push({input,top:top+row*(h+g),left})
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
const heading=corner?'16      •      Orbite externe':'15      •      Étude de l’ovale'
const angles=corner?'18° et 34°':'Face et 34°'
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica, sans-serif" font-size="21" fill="#e6e5e4"><text x="18" y="40" font-size="25">EYESEEYOU     /     '+heading+'</text>'+labels.join('')+'<text x="18" y="'+(height-16)+'" fill="#babdc3" font-size="17">Écartement des globes aligné    /    '+angles+'    /    Même caméra et même argile    /    Human Base Meshes 1.4.1 · CC0</text></g></svg>'
await sharp({create:{width,height,channels:3,background:'#191a1d'}}).composite([...images,{input:Buffer.from(svg)}]).png().toFile(name)
