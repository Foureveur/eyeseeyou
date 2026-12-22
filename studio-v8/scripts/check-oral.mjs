// Feed posed oral geometry to mesure-langue.py. Only the tongue changes
// across the nine control combinations for a fixed portrait, pose and gum shape.
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import * as THREE from 'three'
import {createRig} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {createTongue} from '../src/tongue.js'
import {createGingiva} from '../src/gingiva.js'
import {Presence} from '../src/presence/index.js'
import {profiles} from '../src/panel.js'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'

if(process.argv[2]!=='--stream'||process.stdout.isTTY){
  console.error('Utiliser python3 scripts/mesure-langue.py')
  process.exit(1)
}

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),engine=new Presence()
const raw=readFileSync('assets/atlas.bin')
const atlas=attachAtlas(THREE,new THREE.Group(),rig.groups,data,
  raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const material=new THREE.MeshBasicMaterial()
const gum=createGingiva(THREE,rig.groups,material)
const tongue=createTongue(THREE,material)
const selected=rig.groups.filter(g=>g.layer==='teeth'||
  /^(Mandible|Maxilla\.[lr]|Palatine bone\.[lr])$/.test(g.mesh.name))
const meshes=[...selected.map(g=>g.mesh),gum.upper,gum.lower]
const portraits=['Nova','Eliott','Nacre','Silex']
const poses={repos:{},franc:frankSmile,large:broadSmile,
  mandibule:{jawOpen:.95},combine:{...broadSmile,jawOpen:.7}}
const levels=process.argv.includes('--defaults')?[0]:[0,-1,1]
const settings=levels.flatMap(tongueLift=>levels.map(tongueReach=>({tongueLift,tongueReach})))
const gumLevels=process.argv.includes('--gums')?[0,-1,1]:[0]
const gums=gumLevels.flatMap(gumHeight=>gumLevels.map(gumFullness=>({gumHeight,gumFullness})))

async function send(chunk){
  if(!process.stdout.write(chunk))await once(process.stdout,'drain')
}
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)
const source=[['skin',data.tri],...meshes.map(m=>[m.name,m.geometry.index.array]),
  ['tongue',tongue.mesh.geometry.index.array]]
const topology=source.map(([name,indices])=>[name,indices.length/3])
await send(JSON.stringify({profiles:portraits,poses,gums,settings,topology})+'\n')
await send(Buffer.concat(source.map(([,idx])=>bytes(Uint32Array.from(idx)))))

for(const name of portraits){
  for(const pose of Object.values(poses)){
    const c={...profiles[name],...pose,mode:'split'}
    const frame=engine.snapshot(c)
    const {positions,changed}=rig.pose(c,frame)
    atlas(c,changed,frame,rig.eyes,positions)
    for(const [i,shape] of gums.entries()){
      const subject={...c,...shape},refit=changed&&i===0
      gum.update(subject,refit)
      const surfaces=[positions,...meshes.map(m=>m.geometry.attributes.position.array)]
      const counts=Uint32Array.from(surfaces,p=>p.length/3)
      await send(Buffer.concat([bytes(counts),...surfaces.map(bytes)]))
      for(const [index,patch] of settings.entries()){
        tongue.update({...subject,...patch},index===0&&refit)
        const p=tongue.mesh.geometry.attributes.position.array
        await send(Buffer.concat([bytes(Uint32Array.of(p.length/3)),bytes(p)]))
      }
    }
  }
}
