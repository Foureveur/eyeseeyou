// node v9/tools/compare.mjs sortie photo.png… : recrée chaque portrait, relit le rendu avec le même détecteur
// RASE=1 : mesure le rendu sans cheveux (la chevelure peut cacher la mâchoire au détecteur).
// et mesure les écarts zone par zone. Écrit <sortie>/<nom>.json et <nom>_paire.png (photo | rendu recalé | superposition).
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {basename} from 'node:path'
const {chromium}=createRequire(import.meta.url)('playwright'),[out,...files]=process.argv.slice(2),port=process.env.PORT??5185;mkdirSync(out,{recursive:true})
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
for(const file of files){
  const name=basename(file).replace(/\.\w+$/,''),p=await b.newPage({viewport:{width:620,height:700}});p.on('pageerror',e=>console.log(name,e.message))
  await p.goto(`http://127.0.0.1:${port}/v9/?still&shot=visage&light=studio&grain=0&depth=0&zoom=1.3&lens=.51&chin=0`);await p.waitForSelector('body.ready',{timeout:50000})
  const r=await p.evaluate(async ([src,bare])=>{
    const {reader,frame,look,mane,whiskers}=await import('/v9/src/portrait.js'),app=window.v9,img=new Image();img.src=src;await img.decode()
    const got=await app.portrait(img);if(!got)return null
    await app.set({smile:0,photoMood:1,...bare&&{hairStyle:'rase'}});app.play(null);app.pose({...got.pose,x:0,y:0,z:0})
    const cv=document.getElementById('scene'),shot=document.createElement('canvas');shot.width=cv.width;shot.height=cv.height;shot.getContext('2d').drawImage(cv,0,0)
    const read=await reader(),A=await frame(img,read),B=await frame(shot,read),N=A.canvas.width,ctx=c=>c.getContext('2d',{willReadFrequently:true})
    const hair=[mane(ctx(A.canvas),A.marks,await read.hair(A.canvas)),mane(ctx(B.canvas),B.marks,await read.hair(B.canvas))];read.close()
    const lens=m=>{
      const d=(i,j)=>Math.hypot(m[i].x-m[j].x,m[i].y-m[j].y),dy=(i,j)=>Math.abs((m[i].x-m[j].x)*ux+(m[i].y-m[j].y)*uy),h=d(10,152),ux=(m[10].x-m[152].x)/h,uy=(m[10].y-m[152].y)/h,s=(d(33,133)+d(362,263)+d(133,362))/3
      const two=(a,b,c,e)=>(d(a,b)+d(c,e))/2,rise=(i,j)=>((m[i].x-m[j].x)*ux+(m[i].y-m[j].y)*uy)
      return Object.fromEntries(Object.entries({'visage hauteur':h,'front largeur':d(54,284),'pommettes largeur':d(234,454),'joues largeur':d(132,361),'mâchoire largeur':d(172,397),'menton largeur':d(149,378),'œil largeur':two(33,133,362,263),'œil ouverture':two(159,145,386,374),'écart des yeux':d(133,362),'inclinaison œil':(rise(33,133)+rise(263,362))/2,'sourcil hauteur':(dy(105,159)+dy(334,386))/2,'sourcil épaisseur':two(105,52,334,282),'sourcil arc':(rise(105,55)+rise(334,285))/2,'nez longueur':dy(168,2),'nez largeur':d(129,358),'narines largeur':d(98,327),'nez arête':d(114,343),'nez pointe':dy(1,2),'philtrum':dy(2,0),'bouche largeur':d(61,291),'lèvre sup.':dy(0,13),'lèvre inf.':dy(14,17),'menton hauteur':dy(17,152),'commissures':(rise(61,13)+rise(291,13))/2}).map(([k,v])=>[k,v/s]))
    }
    const la=lens(A.marks),lb=lens(B.marks),diff=Object.fromEntries(Object.keys(la).map(k=>[k,+((lb[k]-la[k])*100).toFixed(1)]))
    const lab=c=>{const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,[r,g,b]=c,X=f((.4124*r+.3576*g+.1805*b)/.9505),Y=f(.2126*r+.7152*g+.0722*b),Z=f((.0193*r+.1192*g+.9505*b)/1.089);return [116*Y-16,500*(X-Y),200*(Y-Z)].map(v=>+v.toFixed(0))}
    const a=look(ctx(A.canvas),A.marks),c=look(ctx(B.canvas),B.marks),real=(l,k)=>l[k]?lab(l[k].map((v,i)=>v*l.white[i])):null
    const tint=Object.fromEntries(['skin','fore','lips','brow','iris'].map(k=>[k,[real(a,k),real(c,k)]]));tint.hair=hair.map(h=>h.color?lab(h.color):null)
    const cut=h=>({haut:+h.crown.toFixed(2),cote:+h.side.toFixed(2),bas:h.lows.map(v=>+v.toFixed(2)),frange:+h.fringe.toFixed(2),ordre:+h.order.toFixed(2)})
    // Recalage du rendu sur la photo (similitude sur les repères), puis superposition.
    const k=1.0,mean=m=>{let x=0,y=0;for(let i=0;i<468;i++){x+=m[i].x;y+=m[i].y}return [x/468,y/468]},ma=mean(A.marks),mb=mean(B.marks);let re=0,im=0,n=0
    for(let i=0;i<468;i++){const ax=A.marks[i].x-ma[0],ay=A.marks[i].y-ma[1],bx=B.marks[i].x-mb[0],by=B.marks[i].y-mb[1];re+=ax*bx+ay*by;im+=ay*bx-ax*by;n+=bx*bx+by*by}
    re/=n;im/=n;const W=512,sheet=document.createElement('canvas');sheet.width=W*3;sheet.height=W;const g=sheet.getContext('2d');g.fillRect(0,0,W*3,W)
    const put=(ox,alpha)=>{g.save();g.beginPath();g.rect(ox,0,W,W);g.clip();g.globalAlpha=alpha;g.translate(ox+ma[0]*W,ma[1]*W);g.transform(re,im,-im,re,0,0);g.drawImage(B.canvas,-mb[0]*W,-mb[1]*W,W,W);g.restore()}
    g.drawImage(A.canvas,0,0,W,W);put(W,1);g.drawImage(A.canvas,W*2,0,W,W);put(W*2,.5)
    const lines=[[172,136,150,149,176,148,152,377,400,378,379,365,397,361,323,454],[172,58,132,93,234],[168,6,197,195,5,4],[129,98,2,327,358],[61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146,61],[33,160,159,158,133,153,145,144,33],[362,385,386,387,263,373,374,380,362],[70,63,105,66,107],[300,293,334,296,336]]
    g.lineWidth=1.5;for(const l of lines){g.strokeStyle='#0f8';g.beginPath();l.forEach((i,q)=>g[q?'lineTo':'moveTo'](W*2+A.marks[i].x*W,A.marks[i].y*W));g.stroke();g.strokeStyle='#f36';g.beginPath();l.forEach((i,q)=>{const x=B.marks[i].x-mb[0],y=B.marks[i].y-mb[1];g[q?'lineTo':'moveTo'](W*2+(ma[0]+re*x-im*y)*W,(ma[1]+im*x+re*y)*W)});g.stroke()}
    const sc=A.scores??{},v=got.values;return {diff,tint,hair:hair.map(cut),mouvement:Object.fromEntries(Object.entries(got.move).filter(([,x])=>x>.15).map(([q,x])=>[q,+x.toFixed(2)])),pose:got.pose,reglages:Object.fromEntries(Object.entries(v).filter(([q,x])=>typeof x!=='object').map(([q,x])=>[q,typeof x==='number'?+x.toFixed(2):x])),sheet:sheet.toDataURL('image/png')}
  },[`data:image/png;base64,${readFileSync(file).toString('base64')}`,!!process.env.RASE])
  await p.close();if(!r){console.log(name,'aucun visage');continue}
  writeFileSync(`${out}/${name}_paire.png`,Buffer.from(r.sheet.split(',')[1],'base64'));delete r.sheet;writeFileSync(`${out}/${name}.json`,JSON.stringify(r,null,1));console.log(name,'ok')
}
await b.close()
