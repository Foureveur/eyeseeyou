// Send the rigged triangle buffers to mesure-dents.py. The topology only
// travels once, followed by one frame per combination of controls.
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import * as THREE from 'three'
import {createRig} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {profiles} from '../src/panel.js'
import {frankSmile,broadSmile} from '../src/smile-cycle.js'
import {Presence} from '../src/presence/index.js'

if(process.argv[2]!=='--stream'||process.stdout.isTTY){
  console.error('Utiliser python3 scripts/mesure-dents.py')
  process.exit(1)
}

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),engine=new Presence()
const buf=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,
  buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length))
const teeth=rig.groups.filter(g=>g.layer==='teeth')
const poses={repos:{},franc:frankSmile,large:broadSmile}
const settings=[[-1,1],[0,.5],[1,1],[-1,0],[1,0]].map(
  ([toothLength,toothVariation])=>({toothLength,toothVariation}))

async function send(chunk){
  if(!process.stdout.write(chunk))await once(process.stdout,'drain')
}
const bytes=array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)
const pieces=[['skin',data.tri],...teeth.map(g=>[g.mesh.name,g.mesh.geometry.index.array])]
const topology=pieces.map(([name,indices])=>[name,indices.length/3])
await send(JSON.stringify({profiles:Object.keys(profiles),poses,settings,topology})+'\n')
await send(Buffer.concat(pieces.map(([,idx])=>bytes(Uint32Array.from(idx)))))

for(const profile of Object.values(profiles)){
  for(const pose of Object.values(poses)){
    for(const setting of settings){
      const cfg={...profile,...pose,...setting,mode:'split'}
      const frame=engine.snapshot(cfg)
      const {positions,changed}=rig.pose(cfg,frame)
      update(cfg,changed,frame,rig.eyes,positions)
      const arrays=[positions,...teeth.map(g=>g.attr.array)]
      const lengths=Uint32Array.from(arrays,a=>a.length/3)
      await send(Buffer.concat([bytes(lengths),...arrays.map(bytes)]))
    }
  }
}
