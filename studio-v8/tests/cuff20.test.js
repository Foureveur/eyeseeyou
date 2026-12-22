import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {attachAtlas} from '../src/atlas.js'
import {createGingiva} from '../src/gingiva.js'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {jawPose,moveJaw} from '../src/jaw.js'
import {sampleSmile,brightSmile} from '../src/smile-cycle.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const raw=readFileSync('assets/atlas.bin')
attachAtlas(THREE,new THREE.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const gum=createGingiva(THREE,rig.groups,new THREE.MeshStandardMaterial())

function pose(c){
  gum.update(c,rig.pose(c,motor.snapshot(c)).changed)
  return [gum.upper,gum.lower].map(m=>m.geometry.attributes.position.array.slice())
}

test('Collet · le relief entre incisives se prolonge en profondeur et laisse le bord libre',()=>{
  for(const base of Object.values(profiles)){
    for(const settings of [{},{gumScallop:1.6,gumHeight:1,gumFullness:1},{gumScallop:1.6,gumHeight:-1,gumFullness:-1}]){
      for(const [bank,p] of pose({...base,...settings}).entries()){
        const sign=bank?-1:1
        assert.ok(p.every(Number.isFinite))
        let crest=Infinity,depth,tip=Infinity,front=Infinity
        for(let i=0;i<p.length;i+=3){
          if(Math.abs(p[i])>.4||p[i+2]<10)continue
          if(sign*p[i+1]<crest){crest=sign*p[i+1];depth=p[i+2]}
        }
        const name=(bank?'Lower':'Upper')+' medial incisor'
        for(const g of rig.groups)if(g.mesh.name.startsWith(name)){
          for(let i=1;i<g.rest.length;i+=3)tip=Math.min(tip,sign*g.rest[i])
        }
        assert.ok(Number.isFinite(crest)&&crest-tip>1)
        if(!settings.gumScallop){
          for(let i=0;i<p.length;i+=3){
            if(Math.abs(p[i])<.5&&p[i+2]>depth+1.6)front=Math.min(front,sign*p[i+1])
          }
          assert.ok(Number.isFinite(front)&&front-crest>.45)
        }
      }
    }
  }
})

test('Collet · continuité rigide de la gencive sur le cycle du sourire',()=>{
  for(const base of Object.values(profiles)){
    const c={...base,...brightSmile},[upper,lower]=pose(base)
    for(const t of [.18,.29,.45,.72,1]){
      const f={...c,...sampleSmile(c,t)}
      const [top,bottom]=pose(f)
      const jaw=jawPose(f),expected=lower.slice()
      if(jaw.angle)for(let i=0;i<expected.length;i+=3)moveJaw(expected,i,1,jaw)
      assert.deepEqual(top,upper)
      assert.deepEqual(bottom,expected)
    }
  }
})
