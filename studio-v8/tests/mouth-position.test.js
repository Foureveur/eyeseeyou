import test from 'node:test'
import assert from 'node:assert/strict'
import {mouthPositionControls,mouthPositionDefaults,placeMouth} from '../src/mouth-position.js'

const offset={mouthX:3,mouthY:-2,mouthZ:4}

test('Placement de bouche · les trois commandes sont neutres par défaut',()=>{
  assert.deepEqual(mouthPositionControls.map(([key,,a,b,s])=>[key,a,b,s]),
    ['mouthX','mouthY','mouthZ'].map(key=>[key,-5,5,.1]))
  assert.deepEqual(mouthPositionDefaults,{mouthX:0,mouthY:0,mouthZ:0})
  const src=Float32Array.of(0,-60,26,22,-54,18,-16,-73,19)
  for(const settings of [{},mouthPositionDefaults,{mouthX:NaN,mouthZ:Infinity}]){
    const dst=src.slice()
    assert.equal(placeMouth(dst,settings),dst)
    assert.deepEqual(dst,src)
  }
})

test('Placement de bouche · les commissures, les incisives et la pointe de langue suivent le centre à chaque morphologie',()=>{
  for(const masculine of [0,.5,1]){
    const y=-60-6*masculine
    const p=Float32Array.of(0,y,27,30,y+9,13,-30,y+9,13,0,y-14,22,6,y+5,16,0,y-6,9)
    const target=p.map((v,i)=>v+[3,-2,4][i%3])
    placeMouth(p,{...offset,masculine})
    assert.deepEqual(p,target)
  }
})

test('Placement de bouche · raccord partagé sans déplacement des points d’ancrage',()=>{
  const fixed=Float32Array.of(0,0,9,0,-38,37,63,-55,19,0,-101,10,0,-61,-48,42,-19,-58)
  const lip=Float32Array.of(0,-60,27,23,-53,18,34,-47,11)
  const skin=new Float32Array([...fixed,...lip])
  const lining=new Float32Array([...lip,0,-63,-48])
  placeMouth(skin,offset)
  placeMouth(lining,offset)
  assert.deepEqual(skin.slice(0,fixed.length),fixed)
  assert.deepEqual(skin.slice(fixed.length),lining.slice(0,lip.length))
  assert.ok(lining[6]>34&&lining[6]<37)
})

test('Placement de bouche · les déplacements simultanés extrêmes préservent l’orientation du champ',()=>{
  // The Jacobian of p + delta*w(p) has determinant 1 + grad(w)·delta.
  // Estimate its worst case over the eight shift combinations.
  const p=new Float64Array(3),step=.001,unit={mouthX:1}
  function weight(x,y,z){
    p[0]=x;p[1]=y;p[2]=z
    placeMouth(p,unit)
    return p[0]-x
  }
  for(let x=0;x<=61;x+=2)for(let y=-98;y<=-39;y+=.5)for(let z=-49;z<=24;z+=3){
    const w=weight(x,y,z)
    const worst=5*(Math.abs(weight(x+step,y,z)-w)+Math.abs(weight(x,y+step,z)-w)
      +Math.abs(weight(x,y,z+step)-w))/step
    assert.ok(1-worst>.15)
  }
})
