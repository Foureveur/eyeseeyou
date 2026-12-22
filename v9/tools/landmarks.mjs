// node v9/tools/landmarks.mjs [port] : où tombent les 468 repères MediaPipe sur le visage neutre du modèle.
// Le détecteur lit nos propres rendus : ses biais sont donc les mêmes que sur une photo. Écrit assets/landmarks.json.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright'),port=process.argv[2]??5185
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:760,height:760}})
p.on('pageerror',e=>console.log(e.message));await p.goto(`http://127.0.0.1:${port}/v9/?still&hairStyle=rase&scalp=0&shot=visage&light=studio&grain=0&depth=0&vellus=0`);await p.waitForSelector('body.ready',{timeout:50000})
const out=await p.evaluate(async()=>{
  const {sculptKeys}=await import('/v9/src/sculpt.js'),app=window.v9,s=app.state,f=s.face,cv=document.getElementById('scene')
  await app.set({...Object.fromEntries(sculptKeys.map(k=>[k,0])),nasolabial:.6,age:.2,beard:0,opening:.4})
  const url=x=>new URL('/v9/'+x,location.href).href,w=new Worker(url('src/tracking/worker.js')),ask=(m,t=[])=>new Promise((ok,no)=>{w.onmessage=e=>e.data.error?no(Error(e.data.error)):ok(e.data);w.postMessage(m,t)})
  await ask({mode:'IMAGE',files:{bundle:url('assets/vision/vision_bundle.js'),loader:url('assets/vision/wasm/vision_wasm_internal.js'),wasm:url('assets/vision/wasm/vision_wasm_internal.wasm'),model:url('assets/vision/face_landmarker.bin')}})
  const T=f.render.tri,I=f.render.ids,part=f.pack.arrays.part,N=f.N,sum=Array.from({length:468},()=>[]),face=Array(468).fill(null),log=[]
  for(const [yaw,pitch,light] of [[0,0,'studio'],[.22,0,'studio'],[-.22,0,'studio'],[0,.14,'fenetre'],[0,-.14,'studio']]){
    await app.set({light});app.play(null);app.pose({yaw,pitch,roll:0,x:0,y:0,z:0})
    const {result}=await ask({frame:await createImageBitmap(cv)},[]),m=result.faceLandmarks[0];if(!m){log.push('rien');continue}
    const v=s.view,h=v.head.m4,d=f.data,W=cv.width,H=cv.height,n=d.length/4,X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n)
    for(let i=0;i<n;i++){const o=i*4,q=[0,1,2].map(k=>h[k]*d[o]+h[4+k]*d[o+1]+h[8+k]*d[o+2]+h[12+k]-v.eye[k]),z=q[0]*v.f[0]+q[1]*v.f[1]+q[2]*v.f[2],e=H/2/(z*v.t);X[i]=W/2+(q[0]*v.r[0]+q[1]*v.r[1]+q[2]*v.r[2])*e;Y[i]=H/2-(q[0]*v.u[0]+q[1]*v.u[1]+q[2]*v.u[2])*e;Z[i]=z}
    const best=Array(468).fill(null)
    for(let t=0;t<T.length;t+=3){
      const a=I[T[t]],b=I[T[t+1]],c=I[T[t+2]],x0=Math.min(X[a],X[b],X[c]),x1=Math.max(X[a],X[b],X[c]),y0=Math.min(Y[a],Y[b],Y[c]),y1=Math.max(Y[a],Y[b],Y[c]),D=(X[b]-X[a])*(Y[c]-Y[a])-(X[c]-X[a])*(Y[b]-Y[a]);if(!D)continue
      for(let k=0;k<468;k++){const x=m[k].x*W,y=m[k].y*H;if(x<x0||x>x1||y<y0||y>y1)continue
        const u=((x-X[a])*(Y[c]-Y[a])-(X[c]-X[a])*(y-Y[a]))/D,w=((X[b]-X[a])*(y-Y[a])-(x-X[a])*(Y[b]-Y[a]))/D;if(u<0||w<0||u+w>1)continue
        const z=Z[a]*(1-u-w)+Z[b]*u+Z[c]*w;if(!best[k]||z<best[k][0])best[k]=[z,[0,1,2].map(q=>d[a*4+q]*(1-u-w)+d[b*4+q]*u+d[c*4+q]*w)]}}
    best.forEach((q,k)=>q&&sum[k].push(q[1]));if(!log.length){let sc=0,n=0;best.forEach((q,k)=>{if(q){face[k]=[q[1],m[k].z*W*q[0]*v.t*2/H*1e3]}})}
    log.push(best.filter(Boolean).length)
  }
  // Médiane des vues, puis triangle du maillage de contrôle le plus proche et écart restant.
  // La vue de face fait foi (les contours glissent quand la tête tourne) ; l'écart entre vues donne l'incertitude.
  const n=f.neutral,Q=f.pack.arrays.quads,res=[],mids=sum.map((l,i)=>face[i]?.[0]??(l.length?[0,1,2].map(k=>{const a=l.map(q=>q[k]).sort((x,y)=>x-y);return a[a.length>>1]}):null))
  const lean=face.map(q=>q?q[0][2]*1e3+q[1]:null),fine=lean.filter(x=>x!=null).sort((a,b)=>a-b),zero=fine[fine.length>>1],spread=[]
  mids.forEach((q,k)=>{
    if(!q){res.push(null);return}
    const off=sum[k].map(r=>Math.hypot(r[0]-q[0],r[1]-q[1],r[2]-q[2])*1e3).sort((a,b)=>a-b),dev=off[Math.floor(off.length*.6)];spread.push(dev)
    let bd=1e9,bq=0;for(let t=0;t<Q.length;t+=4){if(part[Q[t]])continue;let d=0;for(let c=0;c<3;c++){const m=(n[Q[t]*3+c]+n[Q[t+1]*3+c]+n[Q[t+2]*3+c]+n[Q[t+3]*3+c])/4-q[c];d+=m*m}if(d<bd){bd=d;bq=t}}
    const ids=[0,1,2,3].map(i=>Q[bq+i]);let w=ids.map(v=>1/(1e-9+[0,1,2].reduce((s,c)=>s+(n[v*3+c]-q[c])**2,0)));const t=w.reduce((a,b)=>a+b);w=w.map(x=>+(x/t).toFixed(4))
    res.push([...ids,...w,...q.map(x=>+(x*1e3).toFixed(3)),+dev.toFixed(2),lean[k]==null?0:+(lean[k]-zero).toFixed(2)])
  })
  spread.sort((a,b)=>a-b);w.terminate();return {res,log,mid:spread[spread.length>>1],p90:spread[Math.floor(spread.length*.9)],cam:sum.map(l=>l.length)}
})
console.log('repères par vue',out.log.join(' '),'· absents',out.res.filter(x=>!x).length,'· dispersion médiane',out.mid.toFixed(2),'mm, 90 %',out.p90.toFixed(2),'mm')
writeFileSync(new URL('../assets/landmarks.json',import.meta.url),JSON.stringify({note:'468 repères MediaPipe sur le neutre GNM : 4 sommets de contrôle, 4 poids, position (mm), incertitude (mm), biais de profondeur (mm). Fait par tools/landmarks.mjs.',points:out.res}));await b.close()
