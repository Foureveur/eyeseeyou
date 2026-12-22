// npm run build && node scripts/check-clay.mjs [http://127.0.0.1:5189/]
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||'../EyeSeeYou.html',import.meta.url)
assert.ok(url.protocol==='file:'||['localhost','127.0.0.1'].includes(url.hostname))
url.search='?profile=Nova&lab=relief&zone=arcade'
const dir='dist/etude18'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900}
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,offline:url.protocol==='file:'})
    page.setDefaultTimeout(45000)
    const errors=[]
    page.on('pageerror',err=>errors.push(String(err)))
    page.on('console',m=>{
      if(m.type()==='error'||/GL_INVALID|INVALID_(OPERATION|ENUM|FRAMEBUFFER|VALUE)|Shader Error|CONTEXT_LOST/.test(m.text()))
        errors.push(m.text().slice(0,1200))
    })
    const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const press=async selector=>{
      const el=page.locator(selector)
      if(mobile)await el.tap()
      else await el.click()
      await wait()
    }
    const switchTo=mode=>press('[data-mode="'+mode+'"]')
    const screenshot=name=>page.screenshot({path:dir+'/Argile-'+name+'-'+viewport.width+'.png'})
    const read=()=>page.evaluate(()=>{
      const {renderer,hairs,face,rig,controls,anchorEditor}=lab
      const brows=hairs.getObjectByName('Sourcils')
      const hash=mesh=>{
        const p=mesh.geometry.attributes.position.array
        return new Uint32Array(p.buffer,p.byteOffset,p.length).reduce((a,v)=>Math.imul(a^v,16777619),2166136261)
      }
      const gl=renderer.getContext()
      return {
        mode:lab.c.mode,gl:gl.getError(),lost:gl.isContextLost(),
        brows:hairs.visible&&brows.visible&&brows.material.visible,
        tint:brows.material.vertexColors,
        eyes:rig.eyes.map(({mesh,nova})=>mesh.visible&&mesh.material.visible?mesh.material===nova:null),
        geometry:{
          face:hash(face),brows:hash(brows),
          eyes:rig.eyes.map(({mesh})=>[...mesh.position,...mesh.scale]),
          camera:[...controls.object.position,...controls.target,lab.c.focal],
          pins:anchorEditor?.active?[...document.querySelectorAll('#faceAnchors button')].map(b=>{
            const {x,y}=b.getBoundingClientRect()
            return [x,y]
          }):[]
        }
      }
    })
    // Compare the rendered materials independently from their UI state.
    // The full face and brow vertex buffers must be bit-identical.
    const check=async(mode,eyes,brows,geometry)=>{
      const state=await read()
      assert.deepEqual(errors,[])
      assert.equal(state.gl,0)
      assert.equal(state.lost,false)
      assert.equal(state.mode,mode)
      assert.equal(state.brows,true)
      assert.equal(state.tint,brows)
      assert.deepEqual(state.eyes,[eyes,eyes])
      if(geometry)assert.deepEqual(state.geometry,geometry)
      for(const [selector,enabled] of [['#clayEyes',eyes],['#clayBrows',brows]]){
        const button=page.locator(selector)
        assert.equal(await button.isVisible(),mode==='clay',selector+' · '+mode)
        if(mode==='clay'){
          assert.equal(await button.getAttribute('aria-pressed'),String(enabled),selector)
          const b=await button.boundingBox()
          assert.ok(b.x>=0&&b.x+b.width<=viewport.width+1&&b.y>=0&&b.y+b.height<=viewport.height+1,selector+' hors champ')
        }
      }
      return state.geometry
    }
    await page.goto(url.href)
    await page.waitForFunction(()=>window.lab?.hairs.getObjectByName('Sourcils'))
    await wait()
    const base=await check('skin',true,true)
    await switchTo('clay')
    await check('clay',false,false,base)
    await screenshot('unie')
    await press('#clayEyes')
    await check('clay',true,false,base)
    await screenshot('iris')
    await press('#clayBrows')
    await check('clay',true,true,base)
    await screenshot('couleurs')
    await press('#clayEyes')
    await check('clay',false,true,base)
    await screenshot('sourcils')
    await switchTo('skin')
    await check('skin',true,true,base)
    await switchTo('clay')
    await check('clay',false,true,base)

    // The anchor editor changes framing and holds the face at rest.
    // Check an edited, asymmetric brow with its own position baseline.
    await press('#anchorsOpen')
    const pins=await check('clay',false,true)
    assert.equal(pins.pins.length,12)
    await page.fill('#num-browTiltL','4.5')
    await page.press('#num-browTiltL','Enter')
    await wait()
    const edited=await check('clay',false,true)
    assert.notEqual(edited.brows,pins.brows)
    await press('#clayBrows')
    await check('clay',false,false,edited)
    await press('#clayEyes')
    await check('clay',true,false,edited)
    await screenshot('ancrages')
    await switchTo('skin')
    await check('skin',true,true,edited)
    await switchTo('clay')
    await check('clay',true,false,edited)
    await press('#vaultExit')
    await check('clay',true,false)
    await page.close()
    console.log(viewport.width+' px · 4 combinaisons, retour de Peau, ancrages asymétriques, géométrie inchangée')
  }
}finally{await browser.close()}
