// Sample the driven fat, the rendered skin and the anatomical preview.
// Local model-space displacements in mm. No conversion to subject data.
import {readFileSync,writeFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {frankSmile,microSmile,sampleSmile} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
const atlas=attachAtlas(THREE,new THREE.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const superficial=rig.groups.find(g=>g.mesh.name==='Superficial medial cheek fat.r')
const deep=rig.groups.find(g=>g.mesh.name==='Deep medial cheek fat.r')
const meanY=g=>{
  let y=0
  for(let i=1;i<g.rest.length;i+=3)y+=g.attr.array[i]-g.rest[i]
  return y/g.attr.count
}
function pose(goal,t){
  const c={...goal,...sampleSmile(goal,t),mode:'fat'}
  const frame=motor.snapshot(c)
  const {positions:p,changed}=rig.pose(c,frame)
  const {fat}=rig.tissue
  atlas(c,changed,frame,rig.eyes,p,fat)
  return {p:p.slice(),superficial:meanY(superficial),deep:meanY(deep),
    left:fat.stats.left,right:fat.stats.right}
}
function peak(a,b){
  let max=0
  for(let i=0;i<a.length;i+=3){
    const x=a[i]-b[i],y=a[i+1]-b[i+1],z=a[i+2]-b[i+2]
    max=Math.max(max,x*x+y*y+z*z)
  }
  return Math.sqrt(max)
}
const phases=[0,.12,.23,.35,.47,.59,.70,.77,.88,.94,1]
const trials=[]
for(const [name,look] of Object.entries({franc:frankSmile,micro:microSmile,coin:{...frankSmile,...muscleLooks.crooked}})){
  const sample=opts=>phases.map(t=>pose({...defaults,...look,...opts},t))
  const fixed=sample({bypassFat:true}),instant=sample({fatViscosity:0})
  for(const ms of [90,300]){
    const results=sample({fatViscosity:ms}).map(({p,...values},i)=>({
      t:phases[i],...values,vsFixed:peak(p,fixed[i].p),vsInstant:peak(p,instant[i].p)
    }))
    trials.push({name,ms,results})
    console.log(name,ms,'mm · maximum peau vs support fixe',Math.max(...results.map(r=>r.vsFixed)).toFixed(3),
      '· effet visqueux maximal',Math.max(...results.map(r=>r.vsInstant)).toFixed(3))
  }
}
const report={profile:'Nova',lengthUnit:'mm',timeUnit:'ms',definition:{
  t:'Fraction du sourire de chaque geste',superficial:'Remontée moyenne des sommets de la poche médiale superficielle à gauche de l’image',
  deep:'Même mesure en profondeur',left:'Pic du glissement tangentiel entre graisse et peau, gauche de l’image',
  right:'Même mesure à droite',vsFixed:'Distance maximale entre sommets de peau homologues, avec et sans couche mobile',
  vsInstant:'Distance maximale entre sommets de peau homologues, par rapport à une viscosité nulle'
},trials}
if(process.argv.includes('--write'))writeFileSync('docs/graisse-09.json',JSON.stringify(report,(_,v)=>
  typeof v==='number'?Number(v.toFixed(5)):v,2)+'\n')
