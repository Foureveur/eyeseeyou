import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {profiles} from '../src/panel.js'
import {createRig} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {makeEye} from '../src/optics/eye.js'
import {ocularSurface} from '../src/optics/cornea.js'
import {conjunctiva,joinStrength} from '../src/optics/conjunctiva.js'

const rig=createRig(JSON.parse(readFileSync(new URL('../assets/head.json',import.meta.url),'utf8')))
const engine=new Presence()
const natural={...profiles.Naturel,originEye:true,mode:'skin',subject:'face',corneaRelief:1}
for(const eye of rig.eyes){
  eye.surface=ocularSurface(T)
  eye.mesh=new T.Mesh(eye.surface.geometry,makeEye(T,eye.s,new T.Texture()))
  eye.nova=eye.mesh.material
  eye.fold=conjunctiva(T,eye)
}

function pose(values={},wink=false){
  const c={...natural,...values},frame=engine.snapshot(c)
  if(wink)frame.left=engine.snapshot({...c,blink:1}).left
  const p=rig.pose(c,frame).positions
  for(const eye of rig.eyes){
    const side=eye.s<0?frame.left:frame.right
    eye.surface.update(eye.cap)
    eye.mesh.material.pose({...side,iris:c.iris,radius:eye.radius,optics:c})
    eye.fold.pose(p,c,side)
  }
  return p.slice()
}

test('V8.1 · le relief de la caroncule reste derrière les deux bords de la fente',()=>{
  for(const config of [{},{y:.7},{blink:.5},{blink:1}]){
    const flat=pose({...config,tearFold:0}),p=pose({...config,tearFold:1})
    for(const eye of rig.eyes){
      for(const id of [...eye.upper,...eye.lower]){
        assert.deepEqual(p.subarray(3*id,3*id+3),flat.subarray(3*id,3*id+3))
      }
    }
    const changed=[0,0]
    for(let i=0;i<p.length;i++){
      if(p[i]===flat[i])continue
      assert.equal(i%3,2)
      const k=2*((i-2)/3)
      assert.ok(rig.medialMask[k]>4&&Math.abs(rig.medialMask[k+1])<4.75)
      assert.ok(p[i]>flat[i]&&p[i]-flat[i]<.2)
      changed[p[i-2]>0?1:0]++
    }
    if(config.blink===1)assert.deepEqual(changed,[0,0])
    else assert.ok(changed.every(n=>n>0))
  }
})

test('V8.1 · raccord nasal bilatéral, géométrie orientée et attributs finis',()=>{
  const [left,right]=rig.eyes.map(e=>e.fold.mesh.geometry)
  assert.notEqual(left.attributes.position.array,right.attributes.position.array)
  for(const config of [{},{y:.7},{x:-1,y:-1,blink:.5},{x:1,y:.7,eyeTiltL:9,eyeTiltR:-6,eyeRiseR:1.5}]){
    pose(config)
    for(const {mesh,fold,s,radius} of rig.eyes){
      assert.ok(fold.mesh.visible)
      assert.equal(fold.mesh.parent,mesh)
      assert.ok(mesh.material instanceof T.ShaderMaterial)
      assert.equal(fold.mesh.material.uniforms,mesh.material.uniforms)
      assert.equal(fold.mesh.material.defines.LID_SEGMENTS,mesh.material.defines.LID_SEGMENTS)
      assert.equal(fold.mesh.material.depthWrite,false)
      const {attributes,index}=fold.mesh.geometry
      const {position,normal,lacrimal,lacEdge}=attributes
      for(const a of [position,normal,lacrimal,lacEdge]){
        assert.equal(a.count,position.count)
        assert.ok(a.array.every(Number.isFinite))
      }
      assert.ok(index.count>0&&index.array.every(id=>id<position.count))
      let outer=0,inner=0,bridge=0
      for(let j=0;j<position.count;j++){
        const x=s*position.getX(j),y=position.getY(j),z=position.getZ(j)
        assert.ok(x<0&&normal.getZ(j)>0)
        assert.ok(lacrimal.getX(j)>=0&&lacrimal.getX(j)<=1)
        assert.ok(lacEdge.getZ(j)>=0&&lacEdge.getZ(j)<=1)
        const height=(Math.hypot(x,y,z)-1)*radius
        if(height>0){
          outer++
          // La tangente nasale à 54° passe près de X = −9,35 mm à cette hauteur.
          if(Math.abs(x*radius+9.35)<.4&&Math.abs(y*radius+1.7)<.5)bridge++
        }else inner++
      }
      assert.ok(outer>0&&inner>0)
      if(config.y===.7&&!config.x)assert.ok(bridge>0)
    }
  }
})

test('V8.1 · chaque repli suit son propre clignement et retrouve sa pose ouverte',()=>{
  const visible=()=>rig.eyes.map(e=>e.fold.mesh.visible)
  const buffers=()=>rig.eyes.map(e=>e.fold.mesh.geometry.attributes.position.array)
  pose()
  const open=buffers().map(a=>a.slice())
  pose({blink:.5})
  assert.deepEqual(visible(),[true,true])
  buffers().forEach((a,i)=>assert.notDeepEqual(a,open[i]))
  pose({},true)
  assert.deepEqual(visible(),[false,true])
  pose({blink:1})
  assert.deepEqual(visible(),[false,false])
  pose()
  assert.deepEqual(visible(),[true,true])
  assert.deepEqual(buffers(),open)
})

test('V8.1 · retour sans repli et désactivation hors du visage Naturel',()=>{
  assert.equal(joinStrength(natural),1)
  assert.equal(joinStrength({...natural,tearFold:.5}),.5)
  const off=pose({tearFold:0})
  pose()
  assert.deepEqual(pose({tearFold:0}),off)
  for(const settings of [{tearFold:0},{innerRim:0},{corneaRelief:0},{originEye:false},{subject:'cyclops'}]){
    assert.equal(joinStrength({...natural,...settings}),0)
    const p=pose(settings)
    assert.ok(rig.eyes.every(e=>!e.fold.mesh.visible))
    assert.deepEqual(p,pose({...settings,tearFold:0}))
  }
  for(const settings of [{mode:'skull'},{mode:'oral'},{strainMap:true},{slipMap:true}]){
    pose(settings)
    assert.ok(rig.eyes.every(e=>!e.fold.mesh.visible))
  }
})
