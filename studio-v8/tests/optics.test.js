import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {makeEye,opticalDefaults,pupilChoices} from '../src/optics/eye.js'

test('all twenty analytic pupils can be linked or selected independently',()=>{
  const iris=new THREE.Texture()
  const left=makeEye(THREE,-1,iris),right=makeEye(THREE,1,iris)
  const shapes=Object.keys(pupilChoices)
  assert.equal(shapes.length,20)
  const version=left.version
  for(const [id,pupilShape] of shapes.entries()){
    const optics={pupilShape}
    for(const eye of [left,right]){
      eye.pose({optics})
      assert.equal(eye.uniforms.aperture.value.x,id)
      assert.equal(eye.uniforms.aperture.value.y,id===0?0:1)
    }
    optics.pupilOther='heart'
    left.pose({optics})
    right.pose({optics})
    assert.equal(left.uniforms.aperture.value.x,id)
    assert.equal(right.uniforms.aperture.value.x,shapes.indexOf('heart'))
  }
  assert.equal(left.version,version)
  left.dispose()
  right.dispose()
  iris.dispose()
})

test('iris pigmentation, limbus, sclera and specular controls reset independently of gaze',()=>{
  const iris=new THREE.Texture()
  const eye=makeEye(THREE,1,iris),u=eye.uniforms
  const optics={
    ...opticalDefaults,pupilShape:'goat',pupilAngle:90,pupilOffsetX:-.3,pupilSoft:.42,
    pupilNoise:.23,irisTint:-.82,melanin:.1,saturation:1.1,relief:1.5,
    limbusWidth:.3,limbusSoftness:0,sclera:1.2,scleraTone:-.3,veins:.25,
    glints:0,windowScale:1.4,tearSpec:2
  }
  eye.pose({optics,pupil:.8,x:.32,y:-.09})
  assert.deepEqual(u.gaze.value.toArray(),[.32,-.09])
  assert.deepEqual(u.irisTone.value.toArray(),[-.82,.1,1.1,1.5])
  assert.deepEqual(u.irisBand.value.toArray(),[.3,0])
  assert.deepEqual(u.whiteEye.value.toArray(),[.25,1.2,-.3])
  assert.deepEqual(u.highlights.value.toArray(),[0,1.4,2])
  assert.deepEqual(u.pupilOffset.value.toArray(),[-.3,0])
  assert.deepEqual(u.pupilEdge.value.toArray(),[.23,.42])
  assert.ok(u.pupilAxes.value.x<1)
  assert.equal(u.pupilAxes.value.w,1)
  eye.pose({})
  assert.deepEqual(u.aperture.value.toArray(),[0,0,0])
  assert.deepEqual(u.irisTone.value.toArray(),[0,.84,.6,1])
  assert.deepEqual(u.irisBand.value.toArray(),[.125,.76])
  assert.deepEqual(u.whiteEye.value.toArray(),[.77,1,0])
  assert.deepEqual(u.highlights.value.toArray(),[1,1,1])
  assert.deepEqual(u.pupilOffset.value.toArray(),[0,0])
  eye.dispose()
  iris.dispose()
})
