import { readFile,writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { fixture,output,checkFiles } from './files.mjs'

const verify=process.argv.includes('--verify')
assert.ok(process.argv.slice(2).every(arg=>arg==='--verify'),'node reference/landmarks.mjs [--verify]')
const manifest=await checkFiles()
const byPath=id=>import(fixture(id))
const [{defaults},{outline,samples},{createVolume},{deformBrow}]=await Promise.all([
  'src/config.js','src/render/contour.js','src/render/volume.js','src/render/brow-motion.js'
].map(byPath))
const {width,height}=manifest.viewport
const round=x=>Math.round(x*1e3)/1e3
const ramp=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)}
const result={}
for(const [name,{viewport,frame,camera}] of Object.entries(manifest.poses)){
  const c={...defaults,...camera}
  const [w,h,x0,y0]=viewport
  const toX=x=>width*(.5+(x-x0)/w)
  const toY=y=>height*(.5-(y-y0)/h)
  const volume=createVolume(deformBrow)
  volume.update(frame,c)
  const eyes=result[name]={}
  for(const s of (name==='pair'?[-1,1]:[1])){
    const {at,cx,cy,mid,half}=outline(c,frame,s)
    function column(t){
      const {x,up,low}=at(t)
      // Additional motion applied on the GPU by shape.glsl near both canthi.
      const dy=volume.tips[(s>0?2:0)+(t>0?1:0)]*ramp((Math.abs(t)-.54)/.46)
      return [toX(x),toY(up+dy),toY(low+dy)].map(round)
    }
    const contour=Array.from({length:samples},(_,i)=>column(2*i/(samples-1)-1))
    assert.equal(contour.length,1025)
    assert.ok(contour.every(p=>p.every(Number.isFinite)&&p[1]<=p[2]),name)
    eyes[s===1?'right':'left']={axis:[toX(cx),toY(cy)].map(round),throughAxis:column(-mid/half),
      nasal:contour.at(0),temporal:contour.at(-1),contour}
    console.log(name,s,'nasal, axis, temporal',contour.at(0),column(-mid/half),contour.at(-1))
  }
}
const path=output('landmarks.json')
if(verify){
  const expected=JSON.parse(await readFile(path,'utf8'))
  assert.deepEqual(Object.keys(result),Object.keys(expected))
  for(const [pose,eyes] of Object.entries(result)){
    assert.deepEqual(Object.keys(eyes),Object.keys(expected[pose]))
    for(const [side,{contour,...landmarks}] of Object.entries(eyes)){
      const {contour:reference,...other}=expected[pose][side]
      assert.deepEqual(landmarks,other,pose+' '+side)
      assert.equal(contour.length,reference.length)
      contour.forEach((point,i)=>assert.deepEqual(point,reference[i],pose+' '+side+' #'+i))
    }
  }
  console.log('5 contours et leurs repères correspondent à la référence.')
}else await writeFile(path,JSON.stringify(result)+'\n')
