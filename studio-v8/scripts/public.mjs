// Construct a minimal, static tree. It can be served from any subdirectory.
// Never copy the development folder, extractions, local photos or test output.
import {build} from 'esbuild'
import {readFile,mkdir,copyFile,writeFile,mkdtemp} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'
await mkdir('dist',{recursive:true})
const root=await mkdtemp('dist/site-')
const files=[
  'assets/head.json','assets/ao.bin','assets/atlas.bin','assets/iris.webp',
  'assets/studio.png','assets/skin.webp','assets/fonts/space-mono-latin-400-normal.woff2',
  'assets/vision/vision_bundle.js','assets/vision/wasm/vision_wasm_internal.js',
  'assets/vision/wasm/vision_wasm_internal.wasm','assets/vision/face_landmarker.task',
  'src/style.css'
]
const text=name=>readFile(name,'utf8')
for(const name of files){
  await mkdir(dirname(root+'/'+name),{recursive:true})
  await copyFile(name,root+'/'+name)
}
// A blob worker inherits the page's network policy. Its resources are
// absolute same-origin URLs resolved against the V6 document, on demand.
await build({entryPoints:['src/app.js'],bundle:true,format:'iife',target:'es2020',minify:true,
  loader:{'.glsl':'text'},define:{PUBLIC_WORKER:JSON.stringify(await text('src/mirror-worker.js'))},
  outfile:root+'/dist/app.js'})
const licences=['assets/LICENSE-THREE.txt','assets/fonts/LICENSE','assets/vision/LICENSE','assets/vision/NOTICE']
await writeFile(root+'/licences.txt',(await Promise.all(licences.map(async f=>f+'\n\n'+await text(f)))).join('\n\n'))
const policy="default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:"
const page=(await text('index.html'))
  .replace('<meta charset="UTF-8">','<meta charset="UTF-8">\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  .replace('Three.js MIT · Space Mono OFL.', 'Three.js MIT · Space Mono OFL · MediaPipe Tasks Vision et Face Landmarker Apache 2.0. <a target="_blank" rel="noopener" href="licences.txt">Licences et notices</a>.')
await writeFile(root+'/index.html',page)
const hashes=[]
for(const name of [...files,'dist/app.js','index.html','licences.txt']){
  const buf=await readFile(root+'/'+name)
  hashes.push(createHash('sha256').update(buf).digest('hex')+'  '+name)
}
await writeFile(root+'.sha256',hashes.join('\n')+'\n')
console.log(root)
