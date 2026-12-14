// Static geometry only. No material, image, script or URI is ever followed.
// Output is in source units for OBJ/STL and in millimetres for glTF 2.0.
export const MAX_MESH_BYTES=64*1024*1024
const MAX_TRIANGLES=1_000_000,MAX_VERTICES=3*MAX_TRIANGLES

function check(ok,message){
  if(!ok)throw new Error(message)
}
const integer=n=>Number.isSafeInteger(n)&&n>=0
const tooLarge='Maillage trop dense. Réduis-le à 1 000 000 de triangles au maximum.'
const invalidPoint='Coordonnée de sommet incorrecte ou hors limites.'
const invalidIndex='Une face référence un sommet absent.'
const invalidGLB='Structure du fichier GLB incorrecte.'
const invalidSTL='Fichier STL incomplet ou incorrect.'

// Grow typed buffers only as needed. Check the cap also after expanding
// instances, strips and polygon faces, independent of the file size.
class Mesh {
  p=new Float32Array(3072)
  f=new Uint32Array(3072)
  nv=0
  nf=0
  vertex(x,y,z){
    check(this.nv<MAX_VERTICES,tooLarge)
    const i=3*this.nv
    if(i===this.p.length){
      const p=new Float32Array(Math.min(3*MAX_VERTICES,2*i))
      p.set(this.p);this.p=p
    }
    const p=this.p
    p[i]=x;p[i+1]=y;p[i+2]=z
    check(Number.isFinite(p[i])&&Number.isFinite(p[i+1])&&Number.isFinite(p[i+2]),invalidPoint)
    return this.nv++
  }
  face(a,b,c){
    check(this.nf<MAX_TRIANGLES,tooLarge)
    const i=3*this.nf++
    if(i===this.f.length){
      const f=new Uint32Array(Math.min(3*MAX_TRIANGLES,2*i))
      f.set(this.f);this.f=f
    }
    this.f[i]=a;this.f[i+1]=b;this.f[i+2]=c
  }
  finish(split){
    check(this.nf>0,'Aucune face trouvée. Exporte un maillage triangulé.')
    const positions=this.p.slice(0,3*this.nv),indices=this.f.slice(0,3*this.nf)
    let area=false
    for(let i=0;i<indices.length&&!area;i+=3){
      const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
      const x=positions[b]-positions[a],y=positions[b+1]-positions[a+1],z=positions[b+2]-positions[a+2]
      const u=positions[c]-positions[a],v=positions[c+1]-positions[a+1],w=positions[c+2]-positions[a+2]
      area=y*w!==z*v||z*u!==x*w||x*v!==y*u
    }
    check(area,'Toutes les faces ont une surface nulle.')
    // EyeSeeYou exports the mandible last, with a disjoint vertex range.
    // Never infer that partition from arbitrary face or vertex order.
    let jawStart=indices.length,jawVertex=this.nv
    if(split>0&&split<indices.length){
      let hi=-1,lo=this.nv
      for(let i=0;i<split;i++)hi=Math.max(hi,indices[i])
      for(let i=split;i<indices.length;i++)lo=Math.min(lo,indices[i])
      if(lo>hi){jawStart=split;jawVertex=lo}
    }
    return {positions,indices,jawStart,jawVertex}
  }
}

const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
function point(value){
  check(value?.length<=64&&decimal.test(value)&&Number.isFinite(+value),invalidPoint)
  return +value
}

// Avoid a second file-sized array of lines, especially on mobile.
function* lines(bytes){
  const text=new TextDecoder().decode(bytes)
  check(!text.includes('\0'),'Données binaires inattendues dans le fichier texte.')
  const breaks=/[\r\n]/g
  let start=0
  while(start<text.length){
    const end=breaks.exec(text)?.index??text.length
    check(end-start<=262144,'Ligne trop longue. Triangule le modèle avant import.')
    let line=text.slice(start,end)
    start=end+1
    const comment=line.indexOf('#')
    if(comment>=0)line=line.slice(0,comment)
    line=line.trim()
    if(line)yield line.split(/\s+/)
  }
}

// Read the bounded EyeSeeYou preamble independently of the filename.
// Only retain numeric calibration and known attribution keys. Arbitrary
// comments, user names and paths never enter the stored mesh metadata.
function eyeHeader(bytes){
  const rows=new TextDecoder().decode(bytes.subarray(0,8192)).split(/[\r\n]+/)
  if(rows[0]?.trim()!=='# EyeSeeYou / Partiqle Studio')return {}
  const sources=new Set()
  let distance,oldScan=false
  for(const row of rows){
    if(!row.startsWith('#'))break
    const gap=/^# distance=(\S{1,64})\s*$/.exec(row)?.[1]
    if(gap&&decimal.test(gap)&&+gap>=1&&+gap<=180)distance=+gap
    const credit=/^# sourceCredit=(female|male|neanderthal|erectus)\s*$/.exec(row)
    if(credit)sources.add(credit[1])
    // V5.14 exported only the female CT and omitted the native gap.
    if(row.startsWith('# Visible Human Female, Visible Human Project,'))sources.add('female')
    if(row.startsWith('# Source morphology. Original scanner proportions retained.'))oldScan=true
  }
  const meta={}
  if(sources.size)meta.sourceCredits=[...sources]
  if(distance!==undefined)meta.distance=distance
  else if(oldScan&&sources.has('female'))meta.distance=58.56
  return meta
}

function obj(bytes){
  const m=new Mesh()
  let split=-1
  for(const tokens of lines(bytes)){
    const kind=tokens[0]
    if(kind==='g'||kind==='o'){
      split=tokens[1]?.toLowerCase()==='mandible'?3*m.nf:-1
    }else if(kind==='v'){
      m.vertex(point(tokens[1]),point(tokens[2]),point(tokens[3]))
    }else if(kind==='f'){
      check(tokens.length>=4,'Face OBJ incomplète.')
      let first,last
      for(let j=1;j<tokens.length;j++){
        // Accept v, v/t, v//n and v/t/n. Indices below zero are relative
        // to the current vertex count. UVs and normals are regenerated.
        const token=tokens[j]
        check(token.length<=96&&/^[+-]?\d+(?:\/(?:[+-]?\d+|(?:[+-]?\d+)?\/[+-]?\d+))?$/.test(token),invalidIndex)
        const n=parseInt(token,10),index=n<0?m.nv+n:n-1
        check(index>=0&&index<m.nv,invalidIndex)
        if(j===1)first=index
        if(j>=3)m.face(first,last,index)
        last=index
      }
    }
  }
  return Object.assign(m.finish(split),eyeHeader(bytes))
}

// STL repeats every vertex per triangle. Use float32 bit patterns in a
// compact open-addressed table, checking all three coordinates on collision.
function weld(m){
  const floats=new Float32Array(3),bits=new Uint32Array(floats.buffer)
  let table=new Uint32Array(2048)
  function slot(x,y,z){
    floats[0]=x||0;floats[1]=y||0;floats[2]=z||0
    let h=Math.imul(bits[0],73856093)^Math.imul(bits[1],19349663)^Math.imul(bits[2],83492791)
    h=Math.imul(h^(h>>>16),0x7feb352d)
    const mask=table.length-1
    let j=(h^(h>>>15))&mask
    while(table[j]){
      const k=(table[j]-1)*3
      if(m.p[k]===floats[0]&&m.p[k+1]===floats[1]&&m.p[k+2]===floats[2])break
      j=(j+1)&mask
    }
    return j
  }
  return (x,y,z)=>{
    check(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z),invalidPoint)
    if(m.nv*3>=table.length*2){
      table=new Uint32Array(table.length*2)
      for(let i=0;i<m.nv;i++){
        const k=3*i
        table[slot(m.p[k],m.p[k+1],m.p[k+2])]=i+1
      }
    }
    const j=slot(x,y,z)
    if(!table[j])table[j]=m.vertex(x,y,z)+1
    return table[j]-1
  }
}

function stl(bytes,data){
  const m=new Mesh(),add=weld(m)
  const count=bytes.length>=84?data.getUint32(80,true):0
  // Some binary files also start with "solid". Match their record count.
  if(bytes.length===84+count*50){
    check(count<=MAX_TRIANGLES,tooLarge)
    const f=i=>data.getFloat32(i,true)
    const v=i=>add(f(i),f(i+4),f(i+8))
    for(let i=84;i<bytes.length;i+=50){
      check(Number.isFinite(f(i))&&Number.isFinite(f(i+4))&&Number.isFinite(f(i+8)),invalidSTL)
      m.face(v(i+12),v(i+24),v(i+36))
    }
  }else{
    let open=false,state=0
    const corners=[]
    for(const tokens of lines(bytes)){
      const key=tokens[0].toLowerCase()
      if(!open){
        check(key==='solid',invalidSTL)
        open=true
      }else if(!state&&key==='endsolid')open=false
      else if(!state&&key==='facet'){
        if(tokens.length>1){
          check(tokens[1].toLowerCase()==='normal'&&tokens.length===5,invalidSTL)
          point(tokens[2]);point(tokens[3]);point(tokens[4])
        }
        state=1
      }else if(state===1&&key==='outer'&&tokens[1]?.toLowerCase()==='loop')state=2
      else if(state>=2&&state<=4&&key==='vertex'&&tokens.length===4){
        corners[state++-2]=add(point(tokens[1]),point(tokens[2]),point(tokens[3]))
      }else if(state===5&&key==='endloop')state=6
      else if(state===6&&key==='endfacet'){
        m.face(corners[0],corners[1],corners[2])
        state=0
      }else throw new Error(invalidSTL)
    }
    check(!open&&!state,invalidSTL)
  }
  return m.finish()
}

// glTF local transforms use column-major matrices, T * R * S and xyzw.
const identity=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
function vector(v,n){
  check(Array.isArray(v)&&v.length===n&&v.every(Number.isFinite),'Transformation GLB incorrecte.')
  return v
}
function local(node){
  if(node.matrix!==undefined){
    const t=vector(node.matrix,16)
    check(!node.rotation&&!node.scale&&!node.translation&&t[3]===0&&t[7]===0&&t[11]===0&&t[15]===1,invalidGLB)
    return t
  }
  const [a,b,c]=vector(node.translation??[0,0,0],3)
  const [u,v,w]=vector(node.scale??[1,1,1],3)
  const [x,y,z,s]=vector(node.rotation??[0,0,0,1],4)
  check(Math.abs(Math.hypot(x,y,z,s)-1)<1e-3,'Rotation GLB incorrecte.')
  return [
    (1-2*(y*y+z*z))*u,2*(x*y+s*z)*u,2*(x*z-s*y)*u,0,
    2*(x*y-s*z)*v,(1-2*(x*x+z*z))*v,2*(y*z+s*x)*v,0,
    2*(x*z+s*y)*w,2*(y*z-s*x)*w,(1-2*(x*x+y*y))*w,0,
    a,b,c,1
  ]
}
function product(a,b){
  const t=[]
  for(let j=0;j<16;j+=4)for(let i=0;i<4;i++){
    t.push(a[i]*b[j]+a[i+4]*b[j+1]+a[i+8]*b[j+2]+a[i+12]*b[j+3])
  }
  return vector(t,16)
}
function mirrored(t){
  const det=t[0]*(t[5]*t[10]-t[6]*t[9])-t[4]*(t[1]*t[10]-t[2]*t[9])+t[8]*(t[1]*t[6]-t[2]*t[5])
  check(det!==0&&Number.isFinite(det),'Échelle GLB nulle ou incorrecte.')
  return det<0
}

function unpackGLB(bytes,data){
  const u32=i=>data.getUint32(i,true)
  check(bytes.length>=28&&u32(0)===0x46546c67&&u32(4)===2&&u32(8)===bytes.length,invalidGLB)
  let doc,bin
  for(let i=12;i<bytes.length;){
    check(i+8<=bytes.length,invalidGLB)
    const length=u32(i),type=u32(i+4),start=i+8,end=start+length
    check(end<=bytes.length&&length%4===0,invalidGLB)
    if(i===12){
      check(type===0x4e4f534a&&length<=8*1024*1024,'En-tête JSON du GLB absent ou trop volumineux.')
      try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(start,end)))}
      catch{throw new Error('Données JSON du GLB incorrectes.')}
    }else if(type===0x004e4942){
      check(!bin,invalidGLB)
      bin=new DataView(bytes.buffer,bytes.byteOffset+start,length)
    }
    i=end
  }
  check(doc?.asset?.version==='2.0','Seuls les fichiers GLB 2.0 sont pris en charge.')
  check(bin&&Array.isArray(doc.buffers)&&doc.buffers.length===1&&doc.buffers[0]&&doc.buffers[0].uri===undefined,
    'Le GLB doit contenir sa géométrie dans un seul tampon intégré.')
  const size=doc.buffers[0].byteLength
  check(integer(size)&&size<=bin.byteLength&&bin.byteLength-size<4,invalidGLB)
  return {doc,bin,size}
}

function glb(bytes,data){
  const {doc,bin,size}=unpackGLB(bytes,data)
  const m=new Mesh()
  const compression='Modèle compressé. Exporte un GLB sans Draco ni Meshopt.'
  const item=(list,id)=>{
    check(Array.isArray(list)&&integer(id)&&list[id]&&typeof list[id]==='object',invalidGLB)
    return list[id]
  }
  function accessor(id,position){
    const a=item(doc.accessors,id)
    check(!a.sparse,'Les accesseurs GLB épars nécessitent une conversion préalable.')
    const v=item(doc.bufferViews,a.bufferView)
    check(!v.extensions?.EXT_meshopt_compression&&!v.extensions?.KHR_meshopt_compression,compression)
    const kind=a.componentType
    check(a.type===(position?'VEC3':'SCALAR')&&!a.normalized&&
      (position?kind===5126:[5121,5123,5125].includes(kind)),
      'Exporte les positions GLB en flottants 32 bits et les indices en entiers non signés.')
    const unit=kind===5121?1:kind===5123?2:4
    const width=position?12:unit
    const offset=a.byteOffset??0,base=v.byteOffset??0,stride=v.byteStride??width
    check(v.buffer===0&&integer(base)&&integer(offset)&&integer(v.byteLength)&&base+v.byteLength<=size,invalidGLB)
    check(integer(stride)&&stride>=width&&stride<=252&&stride%unit===0&&(base+offset)%unit===0,invalidGLB)
    check(integer(a.count)&&a.count>0&&a.count<=MAX_VERTICES,tooLarge)
    check(offset+stride*(a.count-1)+width<=v.byteLength,'Données GLB tronquées.')
    return {start:base+offset,stride,count:a.count,unit}
  }

  function draw(mesh,t){
    const flip=mirrored(t)
    check(Array.isArray(mesh.primitives)&&mesh.primitives.length>0,invalidGLB)
    for(const primitive of mesh.primitives){
      check(primitive&&typeof primitive==='object',invalidGLB)
      check(!primitive.extensions?.KHR_draco_mesh_compression,compression)
      const mode=primitive.mode??4
      check([4,5,6].includes(mode),'Le GLB doit être composé de surfaces triangulées.')
      const p=accessor(primitive.attributes?.POSITION,true)
      const f=primitive.indices===undefined?null:accessor(primitive.indices,false)
      const count=f?.count??p.count
      check(count>=3&&(mode!==4||count%3===0),invalidGLB)
      check(m.nv+p.count<=MAX_VERTICES&&m.nf+(mode===4?count/3:count-2)<=MAX_TRIANGLES,tooLarge)
      const first=m.nv
      for(let j=0,o=p.start;j<p.count;j++,o+=p.stride){
        const x=bin.getFloat32(o,true),y=bin.getFloat32(o+4,true),z=bin.getFloat32(o+8,true)
        m.vertex(1000*(t[0]*x+t[4]*y+t[8]*z+t[12]),
          1000*(t[1]*x+t[5]*y+t[9]*z+t[13]),
          1000*(t[2]*x+t[6]*y+t[10]*z+t[14]))
      }
      const index=j=>{
        if(!f)return first+j
        const o=f.start+j*f.stride
        const i=f.unit===1?bin.getUint8(o):f.unit===2?bin.getUint16(o,true):bin.getUint32(o,true)
        check(i<p.count,invalidIndex)
        return first+i
      }
      for(let j=2;j<count;j+=mode===4?3:1){
        const a=index(mode===6?0:j-2),b=index(j-1),c=index(j)
        if(flip!==(mode===5&&j%2===1))m.face(a,c,b)
        else m.face(a,b,c)
      }
    }
  }

  // Traverse the active scene only. Unreferenced library meshes, materials
  // and animations must not add geometry. Reject cycles and shared nodes.
  check(Array.isArray(doc.meshes),invalidGLB)
  if(doc.nodes===undefined&&doc.scenes===undefined){
    for(let i=0;i<doc.meshes.length;i++)draw(item(doc.meshes,i),identity)
  }else{
    check(Array.isArray(doc.nodes)&&doc.nodes.length<=65536,invalidGLB)
    let roots
    if(doc.scenes!==undefined)roots=item(doc.scenes,doc.scene??0).nodes
    else{
      const used=new Set()
      for(const node of doc.nodes){
        check(node&&Array.isArray(node.children??[]),invalidGLB)
        for(const id of node.children??[])used.add(id)
      }
      roots=doc.nodes.map((_,i)=>i).filter(i=>!used.has(i))
    }
    const seen=new Set()
    function visit(id,parent,depth){
      const node=item(doc.nodes,id)
      check(depth<=128&&!seen.has(id),'Hiérarchie GLB trop profonde ou cyclique.')
      seen.add(id)
      check(node.skin===undefined&&!node.extensions?.EXT_mesh_gpu_instancing,'Exporte le crâne GLB sous forme de maillage statique.')
      const t=product(parent,local(node))
      if(node.mesh!==undefined)draw(item(doc.meshes,node.mesh),t)
      check(Array.isArray(node.children??[]),invalidGLB)
      for(const child of node.children??[])visit(child,t,depth+1)
    }
    check(Array.isArray(roots),invalidGLB)
    for(const id of roots)visit(id,identity,0)
    if(!doc.scenes)check(seen.size===doc.nodes.length,'Hiérarchie GLB cyclique.')
  }
  return m.finish()
}

export function readMesh(bytes,filename){
  if(bytes instanceof ArrayBuffer)bytes=new Uint8Array(bytes)
  check(bytes instanceof Uint8Array&&bytes.byteLength>0,'Fichier vide ou illisible.')
  check(bytes.byteLength<=MAX_MESH_BYTES,'Fichier trop volumineux. La limite est de 64 Mio.')
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  switch(String(filename).split('.').pop().toLowerCase()){
    case 'obj':return obj(bytes)
    case 'stl':return stl(bytes,data)
    case 'glb':return glb(bytes,data)
    default:throw new Error('Choisis un fichier OBJ, STL ou GLB.')
  }
}
