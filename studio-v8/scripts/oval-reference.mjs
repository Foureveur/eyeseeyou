import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

// Extracted from Blender Studio's Human Base Meshes 1.4.1 (CC0).
// The OBJ is centred on the two eye pivots, X right, Y up, Z forward.
export const spacing=65.70
export function loadReference(){
  const obj=gunzipSync(readFileSync(new URL('source/blender-female.obj.gz',import.meta.url)))
  assert.equal(createHash('sha256').update(obj).digest('hex'),'cddde388c44cfa0f46245e25af3ddb37cb7e67654e6c6311dc0e221fad526814')
  const pos=[],tri=[]
  for(const line of obj.toString().split('\n')){
    if(line.startsWith('v '))pos.push(...line.slice(2).split(' ').map(Number))
    if(line.startsWith('f '))tri.push(...line.slice(2).split(' ').map(n=>Number(n)-1))
  }
  return {pos,tri}
}
