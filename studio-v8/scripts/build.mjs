import {build} from 'esbuild'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import path from 'node:path'
await mkdir('dist',{recursive:true})
const {outputFiles:[js]}=await build({entryPoints:['src/app.js'],bundle:true,format:'iife',target:'es2020',minify:true,write:false,loader:{'.glsl':'text'},nodePaths:(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)})
await writeFile('dist/app.js',js.contents)
if(process.argv.includes('--dev'))process.exit(0)
const files={}
for(const file of ['head.json','atlas.bin','ao.bin','iris.webp','studio.png','skin.webp','fonts/space-mono-latin-400-normal.woff2']){
  const type=file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':file.endsWith('.woff2')?'font/woff2':'application/octet-stream'
  files[file]='data:'+type+';base64,'+(await readFile('assets/'+file)).toString('base64')
}
// Keep only the encoded copy until the visitor chooses the mirror.
for(const name of ['src/mirror-worker.js','assets/vision/vision_bundle.js','assets/vision/wasm/vision_wasm_internal.js',
  'assets/vision/wasm/vision_wasm_internal.wasm','assets/vision/face_landmarker.task'])
  files[name]=(await readFile(name)).toString('base64')
const css=(await readFile('src/style.css','utf8')).replace('../assets/fonts/space-mono-latin-400-normal.woff2',files['fonts/space-mono-latin-400-normal.woff2'])
delete files['fonts/space-mono-latin-400-normal.woff2']
const sequenceCss=await readFile('src/sequence.css','utf8')
const doc=(await readFile('index.html','utf8'))
.replace('<link rel="stylesheet" href="src/sequence.css">',()=>'<style>'+sequenceCss+'</style>')
.replace('<link rel="stylesheet" href="src/style.css">',()=>'<style>'+css+'</style>')
.replace('<script src="dist/app.js"></script>',()=>'<script>window.packed='+JSON.stringify(files)+';'+js.text.replaceAll('</script','<\\/script')+'</script>')
const credits=await readFile('src/ref515/assets/skull/CREDITS.md','utf8')+'\n'+await readFile('assets/LICENSE-THREE.txt','utf8')+'\n'+await readFile('assets/fonts/LICENSE','utf8')
const visionCredits=(await Promise.all(['LICENSE','NOTICE'].map(k=>readFile('assets/vision/'+k,'utf8')))).join('\n')
await writeFile('EyeSeeYou.html',doc.replace('</body>',()=>'<template id="licences">'+(credits+'\n'+visionCredits).replaceAll('<','&lt;')+'</template></body>'))
