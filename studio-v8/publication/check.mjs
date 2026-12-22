// Rebuild the public snapshot into a fresh directory, without writing to the site.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFile, mkdir, mkdtemp, readFile, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const studio = fileURLToPath(new URL('../', import.meta.url))
const run = (name, args, cwd=studio) => execFileSync(
  process.execPath, [join(studio, name), ...args], {cwd, stdio: 'inherit'}
)
await mkdir(join(studio,'dist'), {recursive:true})
const temp = await mkdtemp(join(studio, 'dist/accueil-'))
run('scripts/build.mjs', ['--dev'])
run('publication/prepare.mjs', [studio, temp])

const files = async dir => (await readdir(dir, {recursive:true, withFileTypes:true}))
  .filter(e=>e.isFile()).map(e=>join(e.parentPath,e.name).slice(dir.length+1)).sort()
const live = join(studio, '../v8-ui')
const built = join(temp, 'v8-ui')
const names = await files(live)
assert.deepEqual(await files(built), names, 'Liste des fichiers publics')
for (const name of names) {
  assert.ok((await readFile(join(built,name))).equals(await readFile(join(live,name))),name)
}
assert.ok((await readFile(join(temp,'index-home.html'))).equals(await readFile(join(studio,'../index.html'))),'index.html')
console.log('Accueil et ressources identiques au dépôt (%d fichiers)',names.length+1)
if (process.argv.includes('--visual')) {
  for (const png of ['reference-relief.png','reference-spot.png'])
    await copyFile(join(studio,'publication',png), join(temp,png))
  run('publication/verification.mjs',['local'],temp)
}
