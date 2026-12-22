import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {poreField,tileSize} from '../src/pores.js'
import {finish,skinLooks} from '../src/materials.js'

test('repeatable pore field has recessed centres, shoulders and unbiased slopes',()=>{
  const data=poreField()
  assert.equal(data.length,4*tileSize**2)
  assert.deepEqual(data,poreField())
  const net=[0,0],min=[0,0],max=[0,0]
  let pits=0,rims=0
  for(let i=0;i<data.length;i+=4){
    for(let k=0;k<2;k++){
      const d=data[i+k]-128
      net[k]+=d
      max[k]=Math.max(d,max[k])
      min[k]=Math.min(d,min[k])
    }
    if(data[i+2]>64)pits++
    if(data[i+3]>64)rims++
  }
  for(let k=0;k<2;k++){
    assert.ok(max[k]>50&&min[k]<-50)
    assert.ok(Math.abs(net[k]/tileSize**2)<.5)
  }
  assert.ok(pits>1000&&pits<tileSize**2/4)
  assert.ok(rims>1000&&rims<tileSize**2/2)
})

test('skin controls reuse filtered data and shader while clay stays separate',()=>{
  const texture=new THREE.Texture()
  const skin=finish(THREE,texture,false),clay=finish(THREE,texture,true)
  const compile=m=>{
    const shader={...THREE.ShaderLib.standard,uniforms:{}}
    m.onBeforeCompile(shader)
    return shader
  }
  const {uniforms,fragmentShader}=compile(skin)
  assert.match(fragmentShader,/skinShadow\( directionalShadowMap/)
  const map=uniforms.poreMap.value,version=skin.version
  assert.ok(map.generateMipmaps)
  assert.equal(map.minFilter,THREE.LinearMipmapLinearFilter)
  assert.equal(map.wrapS,THREE.RepeatWrapping)
  assert.equal(map.wrapT,THREE.RepeatWrapping)
  for(const look of Object.values(skinLooks)){
    skin.setSkin(look)
    assert.deepEqual(uniforms.skinDetail.value.toArray(),[look.grain,look.pores,look.poreSize])
    assert.equal(skin.roughness,look.roughness)
    assert.equal(skin.version,version)
  }
  assert.doesNotMatch(compile(clay).fragmentShader,/skinDetail|poreMap|skinShadow/)
  let disposed=false
  map.addEventListener('dispose',()=>{disposed=true})
  skin.dispose()
  assert.ok(disposed)
})
