import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright')
// node image.mjs <préfixe> <port> <angles en radians…> ; Q='structure=2&jawY=1' ajoute des réglages, VUE=0 donne la peau, 1 l'argile.
const S=process.cwd()+'/',[,,pre,port,...yaws]=process.argv,b=await chromium.launch(process.env.GPU?{}:{args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const p=await b.newPage({viewport:{width:720,height:760},deviceScaleFactor:+(process.env.DPR??2)});p.on('pageerror',e=>console.log(e.message))
await p.goto(`http://127.0.0.1:${port}/v9/?still&view=${process.env.VUE??1}&shot=visage&light=${process.env.L||'studio'}${process.env.VUE==='0'?'':'&hairStyle=rase'}&depth=0&grain=0&headFollow=0&${process.env.Q||''}`);await p.waitForSelector('body.ready',{timeout:60000})
await p.addStyleTag({content:'body>*:not(canvas){visibility:hidden}*{transition:none!important}'})
for(const y of yaws){await p.evaluate(async y=>{v9.play(null);v9.pose({yaw:+y,pitch:0,roll:0,x:0,y:0,z:0})},y);await p.waitForTimeout(500);await p.screenshot({path:`${S}${pre}_${y}.png`,timeout:60000})}
await b.close()
