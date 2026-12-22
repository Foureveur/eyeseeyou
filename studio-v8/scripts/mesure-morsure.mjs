// node scripts/mesure-morsure.mjs [--json] [--no-plate]
// Measurements on indexed posed triangles, in model millimetres. Neither
// projected overlap nor a small gap alone is counted as a penetration.
import {mkdirSync,readFileSync} from 'node:fs'
import * as T from 'three'
import {createRig,defaults} from '../src/rig.js'
import {attachAtlas} from '../src/atlas.js'
import {Presence} from '../src/presence/index.js'
import {profiles} from '../src/panel.js'
import {createLining,oralBorder} from '../src/lining.js'
import {jawPose} from '../src/jaw.js'
import {lowerEdge,upperEdge} from '../src/mouth.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const raw=readFileSync('assets/atlas.bin')
const update=attachAtlas(T,new T.Group(),rig.groups,data,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const frame=new Presence().snapshot(defaults)
const cuts=rig.groups.filter(g=>g.mesh.name.startsWith('Upper medial incisor'))
if(cuts.length!==2)throw Error('Incisives médianes introuvables')
const ring=oralBorder(data.tri)
const first=rig.pose({...defaults,lipBite:0},frame).positions.slice()
const lining=createLining(T,data.tri,first)
const vector=()=>new T.Vector3()

// Classify both banks from the open boundary. Neither signed Y nor Z
// separates the two overlapping surfaces when the lip rolls between teeth.
function banks(){
  const adjacent=new Map(),bank=new Int8Array(first.length/3)
  for(let i=0;i<first.length;i+=3){
    if(Math.abs(first[i])<15&&first[i+1]<-45&&first[i+1]>-77&&first[i+2]>9)adjacent.set(i/3,[])
  }
  for(let k=0;k<data.tri.length;k+=3)for(let j=0;j<3;j++){
    const a=data.tri[k+j],b=data.tri[k+(j+1)%3]
    if(adjacent.has(a)&&adjacent.has(b)){
      adjacent.get(a).push(b)
      adjacent.get(b).push(a)
    }
  }
  for(const [id,sign] of [[lowerEdge,-1],[upperEdge,1]]){
    if(bank[id])throw Error('Bords labiaux confondus')
    const todo=[id]
    bank[id]=sign
    while(todo.length){
      for(const v of adjacent.get(todo.pop()))if(!bank[v]){
        bank[v]=sign
        todo.push(v)
      }
    }
  }
  return bank
}
const bank=banks()
function faces(xyz,index,keep=()=>true){
  const result=[]
  for(let i=0;i<index.length;i+=3){
    if(!keep(index[i],index[i+1],index[i+2]))continue
    const tri=new T.Triangle().setFromAttributeAndIndices(xyz,index[i],index[i+1],index[i+2])
    if(tri.getArea()<1e-10)continue
    const points=[tri.a,tri.b,tri.c]
    result.push({points,tri,box:new T.Box3().setFromPoints(points)})
  }
  return result
}

// Segment against the interior of a noncoplanar triangle. A vertex just
// touching the plane has zero separation but is not a transverse crossing.
const ray=new T.Ray(),hit=vector(),near=vector(),d1=vector(),d2=vector(),offset=vector()
function crosses(a,b,{tri}){
  ray.origin.copy(a)
  ray.direction.subVectors(b,a)
  if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))return false
  return a.distanceToSquared(hit)>1e-16&&a.distanceToSquared(hit)<a.distanceToSquared(b)-1e-12
}
const clamp=v=>Math.max(0,Math.min(1,v))
function segmentGapSq(a,b,c,d){
  d1.subVectors(b,a)
  d2.subVectors(d,c)
  offset.subVectors(a,c)
  const u=d1.lengthSq(),v=d2.lengthSq(),w=d1.dot(d2),e=d1.dot(offset),f=d2.dot(offset)
  const det=u*v-w*w
  let s=det>1e-16?clamp((w*f-v*e)/det):0
  const t=clamp((s*w+f)/v)
  s=clamp((t*w-e)/u)
  return offset.addScaledVector(d1,s).addScaledVector(d2,-t).lengthSq()
}
// For disjoint triangles the minimum lies on a vertex/face or edge/edge
// pair. Continue searching for intersections after the distance hits zero.
function compare(crown,surface){
  let min=Infinity,pairs=0
  for(const a of crown)for(const b of surface){
    const l=a.box,h=b.box
    const x=Math.max(0,l.min.x-h.max.x,h.min.x-l.max.x)
    const y=Math.max(0,l.min.y-h.max.y,h.min.y-l.max.y)
    const z=Math.max(0,l.min.z-h.max.z,h.min.z-l.max.z)
    if(x*x+y*y+z*z>min)continue
    const p=a.points,q=b.points
    if(!x&&!y&&!z&&p.some((v,i)=>crosses(v,p[(i+1)%3],b)||crosses(q[i],q[(i+1)%3],a))){
      pairs++
      min=0
      continue
    }
    if(!min)continue
    for(let i=0;i<3;i++){
      min=Math.min(min,p[i].distanceToSquared(b.tri.closestPointToPoint(p[i],near)),
        q[i].distanceToSquared(a.tri.closestPointToPoint(q[i],near)))
      for(let j=0;j<3;j++)min=Math.min(min,segmentGapSq(p[i],p[(i+1)%3],q[j],q[(j+1)%3]))
    }
  }
  if(!Number.isFinite(min))throw Error('Mesure de surface invalide')
  return {gap:Math.sqrt(min),pairs}
}

function edgeAt(p,x){
  for(let i=52;i<116;i++){
    const a=vector().fromArray(p,3*ring[i]),b=vector().fromArray(p,3*ring[i+1])
    if((x-a.x)*(x-b.x)<=0&&a.x!==b.x)return a.lerp(b,(x-a.x)/(b.x-a.x))
  }
  throw Error('Coupe en dehors de la lèvre')
}
const records=[],views=[]
for(const [profile,settings] of Object.entries(profiles))for(const lipBite of (process.argv.includes('--sweep')?Array.from({length:21},(_,i)=>i/20):[0,.5,1])){
  const c={...settings,lipBite,mode:'split'}
  const {positions:p,oralPositions,changed}=rig.pose(c,frame)
  update(c,changed,frame,rig.eyes,p,rig.tissue.fat)
  lining.update(oralPositions,c,jawPose(c).angle)
  const skin=new T.BufferAttribute(p,3)
  const lower=faces(skin,data.tri,i=>bank[i]===-1)
  const geo=lining.mesh.geometry
  const mucosa=faces(geo.attributes.position,geo.index.array,i=>i%ring.length>=52&&i%ring.length<116)
  for(const g of cuts){
    const tooth=faces(g.attr,g.mesh.geometry.index.array)
    const tip=tooth.flatMap(f=>f.points).reduce((a,b)=>a.y<b.y?a:b)
    const lip=edgeAt(p,tip.x)
    const side=tip.x<0?'G':'D'
    const outer=compare(tooth,lower),inside=compare(tooth,mucosa)
    const row={profile,lipBite,side,dZ:lip.z-tip.z,dY:lip.y-tip.y,skin:outer.gap,lining:inside.gap,
      skinPairs:outer.pairs,liningPairs:inside.pairs}
    records.push(row)
    if(profile==='Nova'&&side==='G'&&[0,.5,1].includes(lipBite)){
      const upper=faces(skin,data.tri,i=>bank[i]===1)
      views.push({row,tip,lip,tooth,lower,upper,mucosa})
    }
  }
}
if(process.argv.includes('--json')){
  console.log(JSON.stringify(records,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2))
}else{
  console.log('Distances en mm · dZ et dY du bord humide moins la pointe à même X. G et D à l’écran.')
  console.log('skin et lining donnent les distances 3D minimales à la peau et au retour. Pairs compte les couples de triangles traversants.')
  console.table(records.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(3):v]))))
}


// Section each posed triangle by a sagittal plane through the lowest enamel
// vertex. Half-open X intervals prevent a shared edge being drawn twice.
function section(triangles,x){
  const paths=[]
  for(const {points:p} of triangles){
    const cuts=[]
    for(let j=0;j<3;j++){
      const a=p[j],b=p[(j+1)%3]
      if((a.x<=x)===(b.x<=x))continue
      cuts.push(a.clone().lerp(b,(x-a.x)/(b.x-a.x)))
    }
    if(cuts.length===2)paths.push(cuts)
  }
  return paths
}

if(!process.argv.includes('--no-plate')){
  const {default:sharp}=await import('sharp')
  const ink='#f2ede5',muted='#a3afbf',red='#ff9978',blue='#71d9ce',umber='#ccb8a7'
  const mm=n=>n.toFixed(2).replace('.',',')
  const text=(x,y,s,size=17,fill=ink,weight=400)=>
    `<text x="${x}" y="${y}" font-family="Helvetica, sans-serif" font-size="${size}" fill="${fill}" font-weight="${weight}">${s}</text>`
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1472" height="784" viewBox="0 0 1472 784"><rect width="100%" height="100%" fill="#14171b"/>'
  svg+=text(36,38,'EYESEEYOU     /     ÉTUDE 18     /     NOVA',15,red,600)
  svg+=text(36,86,'Mordillement de la lèvre inférieure',34,ink,600)
  svg+=text(36,118,'Coupe sagittale à gauche de l’écran, au point le plus bas de l’incisive centrale. L’avant du visage est à droite.',19,muted)
  const scale=17
  for(const [j,{tip,lip,tooth,lower,upper,mucosa,row}] of views.entries()){
    const x0=36+j*472,y0=200
    const px=v=>x0+167+(v.z-tip.z)*scale,py=v=>y0+213+(tip.y-v.y)*scale
    const xy=v=>px(v).toFixed(2)+' '+py(v).toFixed(2)
    const dot=(v,r,color)=>`<circle cx="${px(v)}" cy="${py(v)}" r="${r}" fill="${color}" stroke="#16191d" stroke-width="1.5"/>`
    svg+=text(x0,175,['Repos','À mi-course','Morsure'][j],23,ink,600)
    svg+=text(x0+382,175,(100*row.lipBite)+' %',18,muted)
    svg+=`<defs><clipPath id="frame${j}"><rect x="${x0}" y="${y0}" width="456" height="420" rx="8"/></clipPath></defs><g clip-path="url(#frame${j})"><rect x="${x0}" y="${y0}" width="456" height="420" fill="#20252c"/>`
    for(let k=-15;k<=18;k+=3){
      const x=px(tip)+k*scale,y=py(tip)+k*scale
      svg+=`<path d="M${x} ${y0}v420 M${x0} ${y}h456" stroke="#313841" stroke-width="1"/>`
    }
    for(const [faces,colour,w] of [[upper,umber,2],[mucosa,blue,3],[tooth,ink,3.8],[lower,red,4.2]]){
      const line=section(faces,tip.x).map(([a,b])=>'M'+xy(a)+'L'+xy(b)).join('')
      svg+=`<path d="${line}" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`
    }
    svg+=`<path d="M${xy(tip)}H${px(lip)}V${py(lip)}" fill="none" stroke="#ffcf77" stroke-dasharray="4 4" stroke-width="1.5"/>`
    svg+=dot(lip,5,red)+dot(tip,5,ink)
    svg+=`<path d="M${x0+23} 584v8m0 -4h51m0 -4v8" stroke="${muted}" stroke-width="2"/>`
    svg+=text(x0+82,593,'3 mm',15,muted)+'</g>'
    svg+=text(x0,656,'Écart en Z  '+mm(row.dZ)+' mm',19,ink,600)
    svg+=text(x0,686,'Distance 3D à la lèvre  '+mm(row.skin)+' mm',17,muted)
    svg+=text(x0,710,'Distance 3D au retour  '+mm(row.lining)+' mm',17,muted)
    if(row.skinPairs||row.liningPairs)svg+=text(x0+286,656,'Intersection 3D',16,red,600)
  }
  for(const [x,name,color] of [[36,'Incisive supérieure',ink],[330,'Lèvre inférieure',red],[610,'Retour de muqueuse',blue],[930,'Lèvre supérieure',umber]]){
    svg+=`<path d="M${x} 752h24" stroke="${color}" stroke-width="4"/>`
    svg+=text(x+35,758,name,17)
  }
  svg+=text(1216,758,'X = '+mm(views[0].tip.x)+' mm',17,muted)+'</svg>'
  mkdirSync('dist/etude18',{recursive:true})
  await sharp(Buffer.from(svg)).png().toFile('dist/etude18/Coupe-18.png')
}
