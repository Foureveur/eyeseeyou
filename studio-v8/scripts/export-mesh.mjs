import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import * as THREE from 'three'
import {createRig,defaults} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {Presence} from '../src/presence/index.js'
import {profiles} from '../src/panel.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data), engine=new Presence()
const c={...defaults,...(profiles[process.argv[3]]??JSON.parse(process.argv[3]||'{}')),mode:'split'}
const buf=readFileSync('assets/atlas.bin')
const update=attachAtlas(THREE,new THREE.Group(),rig.groups,data,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length))
const {positions}=rig.pose(c,engine.snapshot(c))
update(c,true,engine.snapshot(c),rig.eyes,positions,rig.tissue.fat)
const pieces=[['skin',positions.length/3,data.tri.length/3]]
const raw=[Buffer.from(positions.buffer),Buffer.from(data.tri.buffer)]
for(const {mesh,attr} of rig.groups){
  const idx=Uint32Array.from(mesh.geometry.index.array)
  pieces.push([mesh.name,attr.count,idx.length/3])
  raw.push(Buffer.from(attr.array.buffer),Buffer.from(idx.buffer))
}
const dir=process.argv[2]||'dist'
mkdirSync(dir,{recursive:true})
writeFileSync(join(dir,'pieces.json'),JSON.stringify(pieces))
writeFileSync(join(dir,'pieces.bin'),Buffer.concat(raw))
