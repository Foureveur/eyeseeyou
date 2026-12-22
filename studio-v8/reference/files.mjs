import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'

export const output=name=>new URL(name,import.meta.url)
export const fixture=name=>new URL('../tests/fixtures/515/'+name,import.meta.url)
export const input=name=>name.endsWith('.webp')?new URL('../'+name,import.meta.url):fixture(name)
export const hash=data=>createHash('sha256').update(data).digest('hex')

// The fixtures contain the renderer, shaders and four skull fields.
// The two immutable textures are shared with the rest of the project.
export async function checkFiles(){
  const baseline=JSON.parse(await readFile(output('naturel-515.json'),'utf8'))
  for(const [name,digest] of Object.entries(baseline.inputs)){
    assert.equal(hash(await readFile(input(name))),digest,name)
  }
  const names=['open','pair','half','closed']
  for(const name of names){
    const {file,sha256}=baseline.poses[name]
    assert.equal(file,'naturel-515-'+name+'.png')
    const png=await readFile(output(file))
    assert.equal(hash(png),sha256,file)
    assert.equal(png.readUInt32BE(16),1152,file)
    assert.equal(png.readUInt32BE(20),720,file)
  }
  console.log(Object.keys(baseline.inputs).length,'entrées et 4 PNG vérifiés.')
  return baseline
}
