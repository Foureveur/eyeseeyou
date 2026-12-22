import {readFile, mkdir, writeFile, copyFile} from 'node:fs/promises'
import {dirname, join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [base,output] = process.argv.slice(2).map(p=>resolve(p))
const root = join(output, 'v8-ui')
const get = name=>readFile(join(base,name),'utf8')
const sum = bytes=>createHash('sha256').update(bytes).digest('hex')
assert.equal(sum(await readFile(join(base,'dist/app.js'))),'5fb775a9de8ee2153002f923edf4827e1ba55b7e22e1e260178cb7a33b7cce8b')
await mkdir(root)
const files=['assets/head.json','assets/ao.bin','assets/atlas.bin','assets/iris.webp','assets/studio.png','assets/skin.webp',
  'assets/fonts/space-mono-latin-400-normal.woff2','assets/vision/vision_bundle.js','assets/vision/wasm/vision_wasm_internal.js',
  'assets/vision/wasm/vision_wasm_internal.wasm','assets/vision/face_landmarker.task','src/style.css','src/sequence.css',
  'dist/app.js','src/mirror-worker.js']
for(const name of files){
  await mkdir(join(root,dirname(name)),{recursive:true})
  await copyFile(join(base,name),join(root,name))
}
const credits=['src/ref515/assets/skull/CREDITS.md','assets/LICENSE-THREE.txt','assets/fonts/LICENSE','assets/vision/LICENSE','assets/vision/NOTICE']
await writeFile(join(root,'licences.txt'),(await Promise.all(credits.map(async name=>name+'\n\n'+await get(name)))).join('\n\n'))
const policy=(await get('scripts/public.mjs')).match(/const policy="([^"]+)"/)[1]
const page=(await get('index.html')).replace('<meta charset="UTF-8">','<meta charset="UTF-8">\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  .replace('Three.js MIT · Space Mono OFL.', 'Three.js MIT · Space Mono OFL · MediaPipe Tasks Vision et Face Landmarker Apache 2.0. <a target="_blank" rel="noopener" href="licences.txt">Licences et notices</a>.')
assert(page.includes('licences.txt') && page.includes('Content-Security-Policy'))
await writeFile(join(root,'index.html'),page)
files.push('index.html','licences.txt')
const manifest=await Promise.all(files.sort().map(async name=>sum(await readFile(join(root,name)))+'  '+name))
await writeFile(join(output,'public.sha256'),manifest.join('\n')+'\n')
console.log('Fichiers en ligne prévus',files.length)
const home=page.replace('<meta name="viewport"', '<base href="/v8-ui/">\n<meta name="viewport"')
assert.ok(home.includes('<base href="/v8-ui/">')&&home.includes('EyeSeeYou · V8'))
await writeFile(join(output,'index-home.html'),home)
