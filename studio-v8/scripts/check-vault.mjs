// npm run build && node scripts/check-vault.mjs [http://127.0.0.1:5189/]
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {vaultLooks,vaultDefaults,vault16} from '../src/vault.js'

const url=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(url.protocol==='file:'||['localhost','127.0.0.1'].includes(url.hostname))
url.search='?profile=Nova&lab=relief&zone=crane'
const dir='dist/etude17',errors=[]
await mkdir(dir,{recursive:true})
const w=338,h=332,g=6,top=92,bottom=62,cols=3,rows=2
const W=cols*(w+g)+g,H=top+rows*(h+bottom+g)+g
const images=[],labels=[]
const text=(x,y,s,size,col='#f4eee8')=>labels.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+col+'">'+s+'</text>')
text(20,33,'EYESEEYOU     /     ÉTUDE   17',14,'#f4c597')
text(20,68,'Boîte crânienne     ·     Nova',26)
text(635,64,'Largeur   ×   hauteur   ×   longueur osseuses    /    mm',15,'#bebdc1')

const browser=await chromium.launch({channel:'chrome'})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900}
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,offline:url.protocol==='file:'})
    page.setDefaultTimeout(45000)
    page.on('pageerror',err=>errors.push(String(err)))
    const load=()=>page.waitForFunction(()=>window.lab?.rig.dimensions&&document.querySelector('#vaultMeasure'))
    const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const press=async selector=>{
      const el=page.locator(selector)
      if(mobile)await el.tap()
      else await el.click()
      await wait()
    }
    const read=()=>page.evaluate(()=>{
      const {face,c,rig,controls}=lab
      const p=face.geometry.attributes.position.array
      const hash=new Uint32Array(p.buffer,p.byteOffset,p.length).reduce((a,v)=>Math.imul(a^v,16777619),2166136261)
      return {hash,d:rig.dimensions,measure:document.getElementById('vaultMeasure').innerText,
        camera:[...controls.object.position,...controls.target,c.focal],mode:c.mode,
        saved:localStorage.getItem('eyeseeyou-v6.personnage.1')}
    })
    await page.goto(url.href)
    await load()
    await page.waitForTimeout(170)
    await page.screenshot({path:dir+'/atelier-'+viewport.width+'.png'})
    assert.equal(await page.locator('.vault-fields input[type=number]').count(),17)
    const original=await read()
    assert.equal(original.mode,'clay')
    await page.evaluate(p=>lab.refresh(p),vault16)
    const legacy=await read()
    assert.notEqual(legacy.hash,original.hash)
    await page.evaluate(p=>lab.refresh(p),vaultDefaults)
    const seen=new Set()
    for(const [i,name] of Object.keys(vaultLooks).entries()){
      await press('[data-vault-look="'+name+'"]')
      const now=await read()
      assert.deepEqual(now.camera,original.camera)
      assert.ok(now.measure.includes(now.d.length.toFixed(1).replace('.',',')))
      assert.equal(await page.locator('[data-vault-look].active').innerText(),name)
      seen.add(now.hash)
      if(mobile)continue
      const left=g+(i%cols)*(w+g),y=top+Math.floor(i/cols)*(h+bottom+g)
      const png=await page.evaluate(()=>{
        lab.draw()
        return lab.canvas.toDataURL('image/png').split(',')[1]
      })
      const input=await sharp(Buffer.from(png,'base64')).extract({left:145,top:58,width:766,height:752})
        .resize(w,h).flatten({background:'#303136'}).png().toBuffer()
      images.push({input,top:y,left})
      text(left+15,y+h+24,name,18)
      text(left+15,y+h+46,[now.d.width,now.d.height,now.d.length].map(v=>v.toFixed(1).replace('.',',')).join('   ×   '),14,'#c7c7cb')
    }
    assert.equal(seen.size,6)
    const after=await read()
    assert.ok(after.d.spacing>original.d.spacing)
    const compare=page.locator('#beforeVault')
    if(mobile)await compare.tap()
    else{
      await compare.hover()
      await page.mouse.down()
      const before=await read()
      assert.deepEqual(before,{...legacy,saved:after.saved})
      await page.mouse.move(10,10)
      await page.mouse.up()
    }
    assert.deepEqual(await read(),after)
    for(const name of ['face','angle','dessus','dos','profil']){
      await press('[data-vault-view="vault-'+name+'"]')
      assert.equal(await page.locator('[data-vault-view].active').count(),1)
      assert.equal((await read()).hash,after.hash)
    }
    for(const mode of ['skull','muscle','split','skin','clay']){
      await press('[data-mode="'+mode+'"]')
      assert.equal((await read()).mode,mode)
    }
    for(const key of ['Liaison','Voûte','Front','Occiput','Taille']){
      await press('.vault-sections button:text-is("'+key+'")')
      const controls=page.locator('.vault-fields:not([hidden]) input[type=number]')
      assert.ok(await controls.count()>=2)
      for(const field of await controls.all()){
        const box=await field.boundingBox()
        assert.ok(box.x>0&&box.x+box.width<=viewport.width)
      }
    }
    if(!mobile){
      const layers=[]
      const width=330,height=392
      const names=['Ronde','Base','Allongée']
      await press('[data-vault-view="vault-dessus"]')
      for(const [row,mode] of ['skull','clay'].entries()){
        await press('[data-mode="'+mode+'"]')
        for(const [col,name] of names.entries()){
          await press('[data-vault-look="'+name+'"]')
          const png=await page.evaluate(()=>{
            if(lab.c.mode==='skull'){
              const g=lab.rig.groups.find(g=>g.mesh.name==='Occipital bone')
              if(!g.mesh.visible||!g.attr.array.every((v,i)=>v===g.rest[i]))throw Error('Occiput non synchronisé')
            }
            lab.draw()
            return lab.canvas.toDataURL('image/png').split(',')[1]
          })
          const input=await sharp(Buffer.from(png,'base64')).extract({left:211,top:34,width:644,height:765})
            .resize(width,height).flatten({background:'#303136'}).png().toBuffer()
          layers.push({input,top:48+(height+g)*row,left:g+col*(width+g)})
        }
      }
      const title='<svg xmlns="http://www.w3.org/2000/svg" width="1020" height="48"><g text-anchor="middle" fill="#f4eee8" font-family="Helvetica, sans-serif" font-size="18">'+
        names.map((name,i)=>'<text x="'+(g+width/2+(width+g)*i)+'" y="31">'+name+'</text>').join('')+'</g></svg>'
      await sharp({create:{width:1020,height:48+2*(height+g),channels:3,background:'#191a1d'}})
        .composite([...layers,{input:Buffer.from(title),left:0,top:0}]).png().toFile(dir+'/Voute-17.png')
      await press('[data-vault-view="vault-profil"]')
    }
    await press('.vault-sections button:text-is("Liaison")')
    const link=page.locator('#num-vaultLink')
    await link.fill('0')
    await link.press('Enter')
    await press('[data-vault-look="Ronde"]')
    assert.equal((await read()).d.spacing,original.d.spacing)
    await link.fill('1')
    await link.press('Enter')
    await press('.vault-sections button:text-is("Taille")')
    await press('[data-vault-look="Base"]')
    assert.equal((await read()).hash,original.hash)
    const num=page.locator('#num-vaultHeight')
    await num.fill('27.125')
    await num.press('Enter')
    await wait()
    const custom=await read()
    assert.ok(custom.d.height>original.d.height+18)
    assert.equal(await page.locator('[data-vault-look].active').count(),0)
    assert.equal(JSON.parse(custom.saved).values.vaultHeight,27.125)
    await page.reload()
    await load()
    assert.equal(await num.inputValue(),'27.125')
    assert.deepEqual((await read()).d,custom.d)
    await press('[data-style="Eliott"]')
    assert.equal(await num.inputValue(),'27.125')
    assert.equal((await read()).mode,'clay')
    await press('#vaultExit')
    await page.locator('#num-spacing').fill('61.2')
    await page.locator('#num-spacing').press('Enter')
    await press('#vaultOpen')
    await press('[data-vault-look="Ronde"]')
    assert.equal(await page.evaluate(()=>lab.c.spacing),61.2)
    assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,lab.c[k]])),Object.keys(vaultDefaults)),vaultLooks.Ronde)
    await press('#vaultExit')
    await page.selectOption('#choice-subject','cyclops')
    assert.equal(await page.locator('#vaultOpen').count(),0)
    await page.close()
    console.log(viewport.width+' px · 6 silhouettes, 5 angles, 5 matières, comparaison, saisie et relecture')
  }
  assert.deepEqual(errors,[])
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><g font-family="Helvetica, sans-serif">'+labels.join('')+'</g></svg>'
  await sharp({create:{width:W,height:H,channels:3,background:'#191a1d'}})
    .composite([...images,{input:Buffer.from(svg),left:0,top:0}]).png().toFile(dir+'/Boite-17.png')
}finally{await browser.close()}
