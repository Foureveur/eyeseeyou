// Run from the project root after npm run build. Optional additional
// arguments are paths to older standalone builds with the same lab API.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {profiles} from '../src/panel.js'
import {broadSmile} from '../src/smile-cycle.js'
import {oralBorder} from '../src/lining.js'
import {createRig} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const rest=profiles.Nova,peak={...rest,...broadSmile,mode:'skin',motion:false,blink:0,x:0,y:0}
const pose=c=>rig.pose(c,motor.snapshot(c)).positions.slice()
const start=pose(rest),finish=pose(peak),ring=oralBorder(data.tri)
const degrees=(y,x)=>Math.atan2(y,x)*180/Math.PI
const round=n=>+n.toFixed(2)
console.log('Sources locales · déplacement au sommet depuis le repos')
// Local material landmarks. The second sample is an approximate analogue
// of Sawyer's upper mid-lateral lip, not a landmark from a subject scan.
console.table([ring[52],ring[116],63994,38011].map(id=>{
  const [x,y,z]=[0,1,2].map(d=>finish[id*3+d]-start[id*3+d])
  return {sommet:id,écart_mm:round(Math.abs(x)),levée_mm:round(y),recul_mm:round(-z),
    distance_2D_mm:round(Math.hypot(x,y)),direction_deg:round(degrees(y,Math.abs(x)))}
}))

// Measure the projected aperture and the dry material border with the
// same camera and pixel coordinates as the reference render.
function opening(rgb,profile){
  const cols=[],edge=new Array(485).fill(0)
  for(let x=85;x<715;x++){
    let hi=485,lo=-1,dry=-1
    for(let y=85;y<430;y++){
      const i=3*(800*y+x)
      if(rgb[i]<20||rgb[i+2]>128){
        hi=Math.min(y,hi)
        lo=y
      }else if(rgb[i]>180){
        edge[y]=x
        if(rgb[i+1]>127)dry=y
      }
    }
    if(lo>hi)cols.push({x,hi,lo,dry})
  }
  assert.ok(cols.length>140,'Ouverture introuvable')
  if(profile){
    // Leftmost open column to upper lip silhouette. Chord lengths are
    // fixed fractions of this projected span, chosen from the sketch.
    const tip=cols[0],y=(tip.hi+tip.lo)/2
    const width=Math.max(...edge.slice(120,226))-tip.x
    const read=(k,field)=>{
      const dx=Math.round(k*width)
      return round(degrees(cols.find(c=>c.x===tip.x+dx)[field]-y,dx))
    }
    return {coin_x:tip.x,coin_y:y,portée_px:width,haut_deg:read(.29,'hi'),bas_deg:read(.165,'lo')}
  }
  const width=cols.at(-1).x-cols[0].x
  const thickness=t=>{
    const col=cols.find(c=>c.x===cols[0].x+Math.floor((1+t)*width*.5))
    assert.ok(col.dry>col.lo,'Bord inférieur absent')
    return round(172*(col.dry-col.lo)/width)
  }
  return {largeur_px:width,centre:thickness(0),'50%':thickness(.5),'75%':thickness(.75),'85%':thickness(.85)}
}

const browser=await chromium.launch({channel:'chrome'})
try{
  for(const file of [...process.argv.slice(2),'EyeSeeYou.html']){
    const page=await browser.newPage({offline:true,viewport:{width:1540,height:742}})
    await page.goto(pathToFileURL(file).href+'?profile=Nova&lab=relief&zone=arcades&material=skin')
    await page.waitForFunction(()=>window.lab)
    const images=await page.evaluate(goal=>{
      const {controls,canvas,face,oral,rig}=lab
      lab.refresh(goal)
      const tint=(obj,target)=>{
        const m=face.material.clone()
        m.onBeforeCompile=shader=>{shader.fragmentShader='void main(){gl_FragColor=vec4('+target+',1.);}'}
        m.customProgramCacheKey=()=>target
        obj.material=m
      }
      for(const g of rig.groups)if(g.layer==='teeth')tint(g.mesh,g.mesh.name.startsWith('Upper')?'0.,1.,0.':'0.,0.,1.')
      oral.root.traverse(m=>{if(m.isMesh)tint(m,'0.,0.,0.')})
      const mat=face.material,compile=mat.onBeforeCompile
      mat.onBeforeCompile=function(shader,...args){
        compile.call(this,shader,...args)
        if(!shader.fragmentShader.includes('float transition='))throw Error('Matériau incompatible')
        const end=shader.fragmentShader.lastIndexOf('}')
        shader.fragmentShader=shader.fragmentShader.slice(0,end)+
          'gl_FragColor=vec4(1.,step(0.,transition)*step(.3,coverage),0.,1.);}'
      }
      mat.customProgramCacheKey=()=>'lip-mask'
      mat.needsUpdate=true
      return [0,-78].map(angle=>{
        const a=angle*Math.PI/180,d=angle?141:126
        controls.target.set(0,angle?-59:-58,22)
        controls.object.position.set(d*Math.sin(a),angle?d*Math.tan(7*Math.PI/180):0,d*Math.cos(a)).add(controls.target)
        controls.update()
        lab.draw()
        return canvas.toDataURL('image/png').split(',')[1]
      })
    },peak)
    const results=[]
    for(const [i,png] of images.entries()){
      const rgb=await sharp(Buffer.from(png,'base64')).resize(800,485).flatten({background:'#212224'}).raw().toBuffer()
      results.push({vue:i?'Profil':'Face',...opening(rgb,i===1)})
    }
    console.log(file)
    for(const row of results)console.log(JSON.stringify(row))
    await page.close()
  }
}finally{await browser.close()}
