// node scripts/sections-face.mjs
// Section the subdivided skin, in world millimetres. No camera projection.
import sharp from 'sharp'
import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync(new URL('../assets/head.json',import.meta.url),'utf8'))
const rig=createRig(data),c={...profiles.Nova,orbitalWall:0,canthusWrap:0,canthusTilt:0,templeInset:0,faceOval:0},frame=new Presence().snapshot(c)
const before=rig.pose({...c,sideTurn:0},frame).positions.slice()
const after=rig.pose(c,frame).positions
const eye=rig.eyes.find(e=>e.s>0)
const outer=3*eye.upper.at(-1)
const [cx,cy,cz]=after.slice(outer,outer+3)

// The half-open test also handles a cut through the outer canthus vertex.
function section(p,y){
  const segments=[]
  for(let i=0;i<data.tri.length;i+=3){
    const cuts=[]
    for(let k=0;k<3;k++){
      const a=3*data.tri[i+k], b=3*data.tri[i+(k+1)%3]
      if((p[a+1]>y)===(p[b+1]>y))continue
      const t=(y-p[a+1])/(p[b+1]-p[a+1])
      cuts.push([p[a]+t*(p[b]-p[a]),p[a+2]+t*(p[b+2]-p[a+2])])
    }
    if(cuts.length===2)segments.push(cuts)
  }
  return segments
}
function front(seg,x){
  let z=-Infinity
  for(const [[a,b],[c,d]] of seg){
    if(c===a)continue
    const t=(x-a)/(c-a)
    if(t>=0&&t<=1)z=Math.max(z,b+t*(d-b))
  }
  return z
}

// Horizontal offset at the first 60° tangent, using a 1 mm secant to
// reduce sensitivity to individual triangle boundaries near the eye.
function turn(seg){
  for(let i=-60;i<=140;i++){
    const x=cx+i/10
    const a=front(seg,x-.5),b=front(seg,x+.5)
    if(Math.min(a,b)>-20&&a-b>=Math.tan(Math.PI/3))return fmt(i/10)
  }
  return '—'
}

// Join triangle segments at their shared endpoints. This keeps the dashes
// continuous even across an arbitrarily fine triangulation.
function trace(segments,coord){
  const adjacent=new Map(),used=new Set()
  const key=point=>point.map(n=>Math.round(n*1e5)).join(',')
  for(const s of segments)for(const p of s){
    if(!adjacent.has(key(p)))adjacent.set(key(p),[])
    adjacent.get(key(p)).push(s)
  }
  function follow(p){
    let d='M'+coord(p)
    while(true){
      const edge=adjacent.get(key(p)).find(e=>!used.has(e))
      if(!edge)return d
      used.add(edge)
      p=key(p)===key(edge[0])?edge[1]:edge[0]
      d+='L'+coord(p)
    }
  }
  let d=''
  for(const s of segments)for(const p of s){
    if(!used.has(s)&&adjacent.get(key(p)).length===1)d+=follow(p)
  }
  for(const s of segments)if(!used.has(s))d+=follow(s[0])
  return d
}

const W=1650,H=1130,scale=14,top=235,bottom=top+40*scale
const ink='#f5eee7',gray='#b3b5bd',sand='#f3bf8b',aqua='#7be6d6'
const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#1e1f23"/><g font-family="Helvetica, sans-serif">`]
function text(x,y,label,size=19,color=ink,anchor='start',weight=400){
  svg.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${color}" font-weight="${weight}">${label}</text>`)
}
function path(d,stroke,width=1,dash=''){
  svg.push(`<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" fill="none" stroke-dasharray="${dash||'none'}"/>`)
}
const dot=(x,y,r,fill)=>svg.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`)
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',').replace('-','−')
text(42,43,'EYESEEYOU    /    14      ·      NOVA     /     AU REPOS',19,sand)
text(40,100,'Du coin de l’œil à la tempe',44,ink,'start',600)
path('M800 83h58',aqua,5)
text(874,90,'Après',22)
path('M994 83h58',sand,4,'11 9')
text(1068,90,'Avant',22)
path('M1200 83h50',gray,2,'2 5')
dot(1225,83,6,ink)
text(1266,90,'Axe du coin externe',22)
path('M42 130H1608','#55575e')
const table=[]
for(const [id,[label,dy]] of [['Arcade',13],['Coin externe',0],['Pommette',-18]].entries()){
  const left=84+538*id,right=left+30*scale
  const X=x=>left+(x-30)*scale,Z=z=>top+(20-z)*scale
  const y=cy+dy,slices=[section(before,y),section(after,y)]
  text(left,180,label,26,ink,'start',600)
  text(right,180,(dy>0?'+':'')+fmt(dy,0)+' mm',21,gray,'end')
  svg.push(`<clipPath id="window${id}"><rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/></clipPath>`)
  for(let x=30;x<=60;x+=5){
    path('M'+X(x)+' '+top+'V'+bottom,'#393b41')
    text(X(x),top-14,x,17,gray,'middle')
  }
  for(let z=-20;z<=20;z+=5){
    path('M'+left+' '+Z(z)+'H'+right,z===0?'#585a60':'#393b41')
    text(left-14,Z(z)+6,fmt(z,0),17,gray,'end')
  }
  path('M'+X(cx)+' '+top+'V'+bottom,gray,2,'2 6')
  svg.push(`<g clip-path="url(#window${id})">`)
  const coord=([x,z])=>X(x)+' '+Z(z)
  path(trace(slices[1],coord),aqua,5)
  path(trace(slices[0],coord),sand,3.8,'10 9')
  svg.push('</g>')
  if(!dy){
    dot(X(cx),Z(cz),9,'#1e1f23')
    dot(X(cx),Z(cz),5.5,ink)
    text(X(cx)-12,Z(cz)-15,'Coin',18,ink,'end')
  }
  const angles=slices.map(turn).join('  →  ')+' mm'
  console.log(label,'· 60°',angles)
  text(left,bottom+122,'Pente de 60°',20,gray)
  text(right,bottom+122,angles,22,ink,'end',600)
  for(const [j,gap] of [4,6].entries()){
    const x=cx+gap,[z0,z1]=slices.map(s=>front(s,x)),diff=z0-z1
    if(!Number.isFinite(diff))throw Error('Intersection absente')
    table.push({zone:label,x:fmt(x),avant:fmt(z0,2),après:fmt(z1,2),recul:fmt(diff,2)})
    path('M'+X(x)+' '+Z(z0)+'V'+Z(z1),ink,1.8)
    for(const [z,color] of [[z0,sand],[z1,aqua]]){
      dot(X(x),Z(z),6.2,'#1e1f23')
      dot(X(x),Z(z),4.4,color)
    }
    const baseline=bottom+50+36*j
    text(left,baseline,'Recul à +'+gap+' mm',20,gray)
    text(right,baseline,fmt(diff,2)+' mm',23,aqua,'end',600)
  }
}
path('M42 954H1608','#55575e')
text(42,1000,'Coupes horizontales vues du dessus, avant du visage en haut. À droite, on s’éloigne du nez. Un carreau mesure 5 × 5 mm.',21)
text(42,1038,'Chaque recul compare la profondeur de la peau à la même distance latérale de l’axe du coin externe, à 4 et 6 mm vers la tempe.',19,gray)
text(42,1076,'La dernière ligne indique où le contour atteint 60° par rapport au plan frontal, en mm depuis cet axe (avant → après, sécante de 1 mm).',19,gray)
svg.push('</g></svg>')
await sharp(Buffer.from(svg.join(''))).png().toFile(new URL('../docs/Coupes-14.png',import.meta.url).pathname)
console.table(table)
