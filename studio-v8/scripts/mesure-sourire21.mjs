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
console.table([52,116].map(i=>{
  const [x,y,z]=[0,1,2].map(d=>finish[ring[i]*3+d]-start[ring[i]*3+d])
  return {sommet:ring[i],écart_mm:round(Math.abs(x)),levée_mm:round(y),recul_mm:round(-z),direction_deg:round(degrees(y,Math.abs(x)))}
}))

// Measure local chords from the rightmost pixel of the aperture. An
// operational definition for this camera, not a clinical protractor.
function opening(rgb){
  const cols=[]
  for(let x=85;x<716;x++){
    let hi=485,lo=-1,teeth=0
    for(let y=105;y<370;y++){
      const i=3*(800*y+x)
      if(rgb[i]<15||rgb[i+1]>125||rgb[i+2]>125){
        hi=Math.min(y,hi);lo=y
        if(rgb[i+1]>140)teeth++
      }
    }
    if(lo>hi)cols.push({x,hi,lo,teeth})
  }
  assert.ok(cols.length>250,'Ouverture introuvable')
  const tip=cols.at(-1),width=tip.x-cols[0].x,y=(tip.hi+tip.lo)/2
  assert.equal(width+1,cols.length,'Masque discontinu')
  const side=cols.at(-1-Math.round(.144*width))
  const upper=degrees(side.hi-y,tip.x-side.x),lower=degrees(side.lo-y,tip.x-side.x)
  const incisor=Math.max(...cols.slice(Math.round(width*.4),Math.round(width*.6)).map(c=>c.teeth))
  return {largeur_px:width,haut_deg:round(upper),bas_deg:round(lower),ouverture_deg:round(lower-upper),dents_centre_px:incisor}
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
      tint(face,'1.,0.,0.')
      return [0,45].map(angle=>{
        const a=angle*Math.PI/180,d=angle?141:126
        controls.target.set(0,angle?-59:-58,22)
        controls.object.position.set(d*Math.sin(a),0,d*Math.cos(a)).add(controls.target)
        controls.update()
        lab.draw()
        return canvas.toDataURL('image/png').split(',')[1]
      })
    },peak)
    const results=[]
    for(const [i,png] of images.entries()){
      const rgb=await sharp(Buffer.from(png,'base64')).resize(800,485).flatten({background:'#212224'}).raw().toBuffer()
      results.push({vue:i?'45°':'Face',...opening(rgb)})
    }
    console.log(file)
    console.table(results)
    await page.close()
  }
}finally{await browser.close()}
