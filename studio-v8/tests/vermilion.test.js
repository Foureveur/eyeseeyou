import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {furrowField} from '../src/vermilion.js'
import {finish} from '../src/materials.js'

test('Vermillon · le relief de Nova suit un champ reproductible, distinct entre les deux lèvres',()=>{
  const counts=[0,0],field=furrowField()
  assert.equal(field.length,1024*512*4)
  assert.deepEqual(field,furrowField())
  for(let i=2;i<field.length;i+=4)if(field[i]>24)counts[+(i>=field.length/2)]++
  assert.ok(counts.every(n=>n>1000&&n<90000))
  assert.notDeepEqual(field.slice(0,field.length/2),field.slice(field.length/2))
})

test('Vermillon · activation sur le visage, retour à la matière témoin et libération de la texture',()=>{
  const material=finish(THREE,new THREE.Texture(),false)
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  const {lipStudy,lipField}=shader.uniforms
  assert.equal(lipStudy.value,0)
  material.setSkin({oralFinish:'detail'})
  assert.equal(lipStudy.value,1)
  material.setSkin({oralFinish:'detail',subject:'cyclops'})
  assert.equal(lipStudy.value,0)
  material.setSkin({oralFinish:'classic'})
  assert.equal(lipStudy.value,0)
  material.setSkin({})
  assert.equal(lipStudy.value,0)
  let disposed=0
  lipField.value.addEventListener('dispose',()=>disposed++)
  material.dispose()
  assert.equal(disposed,1)
})
