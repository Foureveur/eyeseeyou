import {bed,shell} from './lids.js'
import {vessels} from './optics.js'
import * as S from './shaders.js'
import {AREA,folds} from './plis.js'
import {STRIDE} from './strands.js'
import {lockTexture} from './hair.js'

const deg=Math.PI/180
export const V={
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  norm(a){const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
}
/** Coin interne de l'œil dans le monde : la peau y rosit avant de devenir muqueuse. */
const canthus=(e,m)=>{const [u,y]=e.lac,z=shell(e.R*1e3,u*u+y*y)+bed(u),p=[e.center[0]+u*e.side*1e-3,e.center[1]+y*1e-3,e.center[2]+z*1e-3];return [0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12])}
const look=(e,c)=>{const z=V.norm(V.sub(e,c)),x=V.norm(V.cross([0,1,0],z)),y=V.cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-V.dot(x,e),-V.dot(y,e),-V.dot(z,e),1])}
const persp=(fov,a,n,f)=>{const t=1/Math.tan(fov/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])}
const ortho=(s,n,f)=>new Float32Array([1/s,0,0,0,0,1/s,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1])
const mult=(a,b)=>{const r=new Float32Array(16);for(let c=0;c<4;c++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[c*4+i]+=a[k*4+i]*b[c*4+k];return r}
/** Rotation (lacet, tangage, roulis en radians) autour d'un pivot. */
export function rotation(yaw,pitch,roll,pivot=[0,0,0],shift=[0,0,0]){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(-pitch),sx=Math.sin(-pitch),cz=Math.cos(roll),sz=Math.sin(roll)
  // Y · X · Z
  const m=[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz, -cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz, sy*cx,-sx,cy*cx]
  const t=[0,1,2].map(i=>pivot[i]+shift[i]-(m[i]*pivot[0]+m[3+i]*pivot[1]+m[6+i]*pivot[2]))
  return {m3:new Float32Array(m),m4:new Float32Array([m[0],m[1],m[2],0,m[3],m[4],m[5],0,m[6],m[7],m[8],0,...t,1])}
}

export async function createRenderer(canvas,face,strands,base){
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,powerPreference:'high-performance'})
  if(!gl)throw Error('WebGL 2 est nécessaire pour la V9')
  if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))throw Error('Rendu flottant indisponible sur ce GPU')
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic')

  // Compilation lancée d'un bloc : le pilote peut paralléliser.
  const build=(vs,fs)=>{
    const p=gl.createProgram(),s=[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].map(([t,c])=>{const o=gl.createShader(t);gl.shaderSource(o,c);gl.compileShader(o);gl.attachShader(p,o);return o})
    gl.linkProgram(p);return {p,s}
  }
  const defs={skin:[S.skinVS,S.skinFS],depth:[S.skinVS,S.depthFS],eye:[S.eyeVS,S.eyeFS],strand:[S.strandVS,S.strandFS],card:[S.cardVS,S.cardFS],cardDepth:[S.cardVS,S.cardDepthFS],wisp:[S.wispVS,S.wispFS],
    scatter:[S.quadVS,S.scatterFS],compose:[S.quadVS,S.composeFS],blur:[S.quadVS,S.blurFS],final:[S.quadVS,S.finalFS]}
  const raw=Object.fromEntries(Object.entries(defs).map(([k,d])=>[k,build(...d)])),prog={}
  for(const [k,{p,s}] of Object.entries(raw)){
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(k+' · '+s.map(o=>gl.getShaderInfoLog(o)).join('\n')+gl.getProgramInfoLog(p))
    const u={};let unit=0
    const set={[gl.FLOAT]:'uniform1f',[gl.FLOAT_VEC2]:'uniform2fv',[gl.FLOAT_VEC3]:'uniform3fv',[gl.FLOAT_VEC4]:'uniform4fv'}
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const {name,type}=gl.getActiveUniform(p,i),loc=gl.getUniformLocation(p,name),n=name.replace('[0]','')
      if(type===gl.SAMPLER_2D||type===gl.SAMPLER_2D_SHADOW){const k=unit++;u[n]=t=>{gl.uniform1i(loc,k);gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,t)}}
      else if(type===gl.FLOAT_MAT4)u[n]=v=>gl.uniformMatrix4fv(loc,false,v)
      else if(type===gl.FLOAT_MAT3)u[n]=v=>gl.uniformMatrix3fv(loc,false,v)
      else u[n]=v=>gl[set[type]](loc,v)
    }
    prog[k]={p,u}
  }
  const use=(k,values)=>{const {p,u}=prog[k];gl.useProgram(p);for(const n in values)u[n]?.(values[n]);return u}

  const tex=(filter,wrap=gl.CLAMP_TO_EDGE)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,wrap],[gl.TEXTURE_WRAP_T,wrap]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t}
  const picture=async (name,wrap)=>{
    const blob=await (await fetch(new URL(name,base))).blob()
    const img=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'})
    const t=tex(gl.LINEAR,wrap)
    gl.texImage2D(gl.TEXTURE_2D,0,name.includes('iris')||name.includes('skin')?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img);img.close()
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,8)
    return t
  }
  const [relief,pores,mottle,iris]=await Promise.all([picture('assets/relief.webp',gl.CLAMP_TO_EDGE),picture('assets/pores.webp',gl.REPEAT),picture('assets/skin.webp',gl.REPEAT),picture('../assets/iris.webp',gl.CLAMP_TO_EDGE)])

  // Plis du front et de la glabelle : redessinés quand on change leur tracé.
  const plis=tex(gl.LINEAR),plisArea=[.5+AREA.u/AREA.span,AREA.w/AREA.span,AREA.U/AREA.span,AREA.W/AREA.span]
  let creased=null
  function crease(seed){
    seed=Math.round(seed);if(seed===creased)return;creased=seed;const {data,width,height}=folds(seed);gl.bindTexture(gl.TEXTURE_2D,plis);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,width,height,0,gl.RGBA,gl.FLOAT,data)
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4)
  }
  const veinsMap=tex(gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,vessels())
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)

  // Image de la caméra, reflétée par la cornée.
  const feed=tex(gl.LINEAR);let feedAt=-1;gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
  // --- géométrie
  const W=512,H=Math.ceil(face.total/W),posPad=new Float32Array(W*H*4),nrmPad=new Float32Array(W*H)
  const positions=tex(gl.NEAREST);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,W,H)
  const normals=tex(gl.NEAREST);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,W,H)
  const upload=()=>{
    posPad.set(face.data);nrmPad.set(face.normal)
    gl.bindTexture(gl.TEXTURE_2D,positions);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,posPad)
    gl.bindTexture(gl.TEXTURE_2D,normals);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RED,gl.FLOAT,nrmPad)
  }
  const buffer=(data,target=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b}
  const attr=(i,n,type,normal,stride,off,div=0)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,type,normal,stride,off);gl.vertexAttribDivisor(i,div)}
  const skin=gl.createVertexArray();gl.bindVertexArray(skin)
  const {ids,uv,tri}=face.render,m=new Uint8Array(ids.length*16)
  ids.forEach((v,i)=>m.set(face.masks.subarray(v*16,v*16+16),i*16))
  buffer(ids);gl.enableVertexAttribArray(0);gl.vertexAttribIPointer(0,1,gl.UNSIGNED_INT,0,0)
  buffer(uv);attr(1,2,gl.UNSIGNED_SHORT,true,0,0)
  const maskBuffer=buffer(m);for(let k=0;k<4;k++)attr(2+k,4,gl.UNSIGNED_BYTE,true,16,k*4)
  buffer(tri,gl.ELEMENT_ARRAY_BUFFER)
  const eyeVAO=gl.createVertexArray();gl.bindVertexArray(eyeVAO)
  const A=72,B=96,gv=[],gi=[]
  for(let i=0;i<=A;i++)for(let j=0;j<=B;j++){gv.push(i/A,j/B);if(i<A&&j<B){const a=i*(B+1)+j;gi.push(a,a+B+1,a+1,a+1,a+B+1,a+B+2)}}
  buffer(new Float32Array(gv));attr(0,2,gl.FLOAT,false,0,0);buffer(new Uint16Array(gi),gl.ELEMENT_ARRAY_BUFFER)
  const hair={}
  /** Renvoie les masques de peau après un changement de barbe. */
  function repaint(){ids.forEach((v,i)=>{m[i*16+8]=face.masks[v*16+8]});gl.bindBuffer(gl.ARRAY_BUFFER,maskBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,m)}
  /** (Re)plante un jeu de poils ; les tampons précédents sont libérés. */
  function plant(k,s){
    if(hair[k]){gl.deleteVertexArray(hair[k].vao);hair[k].buffers.forEach(b=>gl.deleteBuffer(b))}
    const vao=gl.createVertexArray(),buffers=[],put=d=>{const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW)};gl.bindVertexArray(vao)
    const strip=[];for(let i=0;i<=s.segments;i++)strip.push(i/s.segments,-1,i/s.segments,1)
    put(new Float32Array(strip));attr(0,2,gl.FLOAT,false,0,0)
    put(s.ids);gl.enableVertexAttribArray(1);gl.vertexAttribIPointer(1,3,gl.UNSIGNED_INT,0,0);gl.vertexAttribDivisor(1,1)
    // STRIDE-3 flottants par poil
    const st=(STRIDE-3)*4;put(s.data);attr(2,4,gl.FLOAT,false,st,0,1);attr(3,3,gl.FLOAT,false,st,16,1);attr(4,3,gl.FLOAT,false,st,28,1);attr(5,2,gl.FLOAT,false,st,40,1)
    hair[k]={vao,buffers,verts:strip.length/2,count:s.count,kind:s.kind};gl.bindVertexArray(null)
  }
  for(const [k,s] of Object.entries(strands))if(s.ids)plant(k,s)
  // --- chevelure : une texture de mèches guides, un ruban commun
  const guides=tex(gl.NEAREST);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,96,2048)
  const cards=tex(gl.LINEAR);{const l=lockTexture();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,l.width,l.height,0,gl.RGBA,gl.UNSIGNED_BYTE,l.data);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,2)}
  const ribbons={};let comb=null
  const ribbon=n=>ribbons[n]??=(()=>{const v=gl.createVertexArray(),s=[];gl.bindVertexArray(v);for(let i=0;i<=n;i++)s.push(i/n,-1,i/n,1);buffer(new Float32Array(s));attr(0,2,gl.FLOAT,false,0,0);return {v,n:s.length/2}})()
  function dress(h){comb=h;gl.bindTexture(gl.TEXTURE_2D,guides);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,96,2048,gl.RGBA,gl.FLOAT,h.data);shadowKey=''}
  const none=gl.createVertexArray()

  // --- ombre portée
  const SH=1536,shadowMap=tex(gl.LINEAR);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SH,SH)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
  // La même profondeur sans comparaison, pour chercher les bloqueurs (pénombre variable).
  const rawDepth=gl.createSampler();for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.NONE]])gl.samplerParameteri(rawDepth,k,v)
  const shadowFB=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowMap,0);gl.drawBuffers([gl.NONE])

  // --- cibles
  let T=null
  const formats=[gl.R11F_G11F_B10F,gl.R11F_G11F_B10F,gl.RGBA8]
  function targets(w,h,samples){
    if(T&&T.w===w&&T.h===h&&T.samples===samples)return
    if(T){T.textures.forEach(t=>gl.deleteTexture(t));T.buffers.forEach(b=>gl.deleteRenderbuffer(b));T.fbs.forEach(f=>gl.deleteFramebuffer(f))}
    T={w,h,samples,textures:[],buffers:[],fbs:[]}
    const image=(f,w,h,filter=gl.LINEAR)=>{const t=tex(filter);gl.texStorage2D(gl.TEXTURE_2D,1,f,w,h);T.textures.push(t);return t}
    const fb=(...c)=>{const f=gl.createFramebuffer();T.fbs.push(f);gl.bindFramebuffer(gl.FRAMEBUFFER,f);c.forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0));gl.drawBuffers(c.map((_,i)=>gl.COLOR_ATTACHMENT0+i));return f}
    T.g=formats.map(f=>image(f,w,h));T.depth=image(gl.DEPTH_COMPONENT24,w,h,gl.NEAREST)
    T.ms=gl.createFramebuffer();T.fbs.push(T.ms);gl.bindFramebuffer(gl.FRAMEBUFFER,T.ms)
    formats.concat(gl.DEPTH_COMPONENT24).forEach((f,i)=>{
      const b=gl.createRenderbuffer();T.buffers.push(b);gl.bindRenderbuffer(gl.RENDERBUFFER,b);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,f,w,h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,i<3?gl.COLOR_ATTACHMENT0+i:gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,b)
    })
    gl.drawBuffers([0,1,2].map(i=>gl.COLOR_ATTACHMENT0+i))
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Cible de rendu incomplète')
    // Un FBO par tampon à résoudre.
    T.pairs=T.g.map((t,i)=>{
      const r=gl.createFramebuffer();T.fbs.push(r);gl.bindFramebuffer(gl.FRAMEBUFFER,r);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,T.buffers[i])
      if(!i)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,T.buffers[3])
      const d=fb(t);if(!i)gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,T.depth,0)
      return [r,d]
    })
    T.s1=image(gl.R11F_G11F_B10F,w,h);T.s1f=fb(T.s1);T.s2=image(gl.R11F_G11F_B10F,w,h);T.s2f=fb(T.s2)
    T.hdr=image(gl.RGBA16F,w,h);T.hdrf=fb(T.hdr)
    T.glow=[4,8,16].map(k=>{const W=Math.max(1,w/k|0),H=Math.max(1,h/k|0),t=image(gl.R11F_G11F_B10F,W,H);return {t,f:fb(t),W,H}})
  }
  const tri3=()=>{gl.bindVertexArray(none);gl.drawArrays(gl.TRIANGLES,0,3)}
  let shadowKey='',version=0
  const stats={}

  /** Ouverture des lèvres dans le monde : elle seule éclaire l'intérieur de la bouche. */
  const mouth=m=>{const o=face.mouth(),[x,y,z]=o.at,axis=k=>V.norm([m[k*4],m[k*4+1],m[k*4+2]]);return {mouthC:[0,1,2].map(i=>m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i]),mouthX:axis(0),mouthY:axis(1),mouthS:o.size}}
  return {
    gl,stats,
    update(){upload();version++},plant,repaint,dress,crease,
    /** scene : caméra, tête, regards, matière et lumière déjà résolus. */
    render(c){
      const w=canvas.width,h=canvas.height,near=c.near??.03,far=c.far??2.5
      targets(w,h,Math.min(c.samples,gl.getInternalformatParameter(gl.RENDERBUFFER,gl.R11F_G11F_B10F,gl.SAMPLES)[0]??0,gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA8,gl.SAMPLES)[0]??0))
      const view=look(c.eye,c.target),proj=persp(c.fov*deg,w/h,near,far),L=c.light
      const lv=look(V.add([0,.27,.03],V.mul(L.keyDir,.5)),[0,.27,.03]),shadowM=mult(ortho(.19,.2,.8),lv)
      const bones={positions,normals,view,proj,headM:c.head.m4}
      gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true)
      const mane=c.mane&&comb?.count?c.mane:null
      const key=[version,...L.keyDir,...c.head.m4,...(mane?[...mane.lagM,mane.card[0],mane.kept,mane.wind?c.time:0]:[-1])].map(x=>Math.round(x*2e4)).join()
      if(key!==shadowKey){
        shadowKey=key
        gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.viewport(0,0,SH,SH);gl.clear(gl.DEPTH_BUFFER_BIT)
        use('depth',{...bones,view:lv,proj:ortho(.19,.2,.8)})
        gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2)
        gl.bindVertexArray(skin);gl.drawElements(gl.TRIANGLES,tri.length,gl.UNSIGNED_INT,0);gl.disable(gl.POLYGON_OFFSET_FILL)
        if(mane){const b=ribbon(mane.segments>>1);use('cardDepth',{guides,cards,parents:comb.count,...mane,view:lv,proj:ortho(.19,.2,.8),headM:c.head.m4,keyDir:L.keyDir,eye:c.eye,time:c.time,screen:[SH,SH],casting:1});gl.bindVertexArray(b.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,b.n,Math.ceil(comb.count*mane.kept))}
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,T.ms);gl.viewport(0,0,w,h)
      gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);gl.clearBufferfv(gl.COLOR,1,[0,0,0,0]);gl.clearBufferfv(gl.COLOR,2,[0,0,0,0]);gl.clearBufferfv(gl.DEPTH,0,[1])
      const shade={eye:c.eye,shadowM,shadowMap,shadowDepth:shadowMap,shadowTexel:1/SH,...L,spot:L.spot??[0,0,0,0],viewMode:c.viewMode}
      // La profondeur brute partage la texture : on force l'échantillonneur sur son unité.
      const withRaw=(name,values,draw)=>{
        const {p}=prog[name];use(name,values)
        const loc=gl.getUniformLocation(p,'shadowDepth'),unit=loc?gl.getUniform(p,loc):-1
        if(unit>=0)gl.bindSampler(unit,rawDepth)
        draw();if(unit>=0)gl.bindSampler(unit,null)
      }
      if(c.feed&&c.feed.version!==feedAt){
        feedAt=c.feed.version;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,feed);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,c.feed.canvas);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
      }
      gl.enable(gl.CULL_FACE)
      withRaw('skin',{...bones,...shade,socketL:c.eyes[0].center,socketR:c.eyes[1].center,canthusL:canthus(c.eyes[0],c.head.m4),canthusR:canthus(c.eyes[1],c.head.m4),relief,pores,mottle,plis,plisArea,...mouth(c.head.m4),...c.skin},()=>{gl.bindVertexArray(skin);gl.drawElements(gl.TRIANGLES,tri.length,gl.UNSIGNED_INT,0)})
      gl.disable(gl.CULL_FACE)
      for(const e of c.eyes)withRaw('eye',{feed,feedGain:c.feed?c.feed.gain:0,view,proj,headM:c.head.m4,...shade,iris,veinsMap,...c.iris,...e},()=>{gl.bindVertexArray(eyeVAO);gl.drawElements(gl.TRIANGLES,gi.length,gl.UNSIGNED_SHORT,0)})
      if(mane&&(c.viewMode<.5||c.viewMode>3.5)){
const b=ribbon(mane.segments),w0={guides,cards,parents:comb.count,view,proj,headM:c.head.m4,...shade,...mane,time:c.time,screen:[w,h],casting:0}
        const lay=soft=>withRaw('card',{...w0,soft},()=>{gl.bindVertexArray(b.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,b.n,Math.ceil(comb.count*mane.kept))})
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);lay(0);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);lay(1)
        if(mane.wisps)withRaw('wisp',w0,()=>{const r=ribbon(mane.fine);gl.bindVertexArray(r.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,r.n,mane.wisps)})
        gl.depthMask(true);gl.disable(gl.BLEND)
      }
      if(c.viewMode<.5||c.viewMode>3.5){
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
        const strands_=(k,s,cast,pre=0)=>{
          const b=hair[k],n=Math.round(b.count*Math.min(1,s.density));if(!n)return
          withRaw('strand',{...bones,...shade,screen:[w,h],kind:b.kind,casting:cast,R:c.eyes[0].R,socketL:c.eyes[0].center,socketR:c.eyes[1].center,follow:[0,0,0,0],turn:[0,0],grey:0,pre,...s},()=>{gl.bindVertexArray(b.vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,b.verts,n)})
        }
        if(L.keyDir[2]>.1)for(const [k,type] of [['brow',1],['lash',2]])if(c.hair[k])strands_(k,c.hair[k],type)
        for(const [k,s] of Object.entries(c.hair))strands_(k,s,0)
        // La barbe a du volume : sa profondeur est écrite après coup, un poil sur n selon sa finesse, pour que le flou d'arrière-plan l'épargne.
        if(c.hair.beard?.density>0){gl.colorMask(false,false,false,false);gl.depthMask(true);gl.disable(gl.BLEND);strands_('beard',c.hair.beard,0,1);gl.enable(gl.BLEND);gl.colorMask(true,true,true,true)}
        gl.disable(gl.BLEND);gl.depthMask(true)
      }
      T.pairs.forEach(([r,d],i)=>{
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,r);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,d)
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|(i?0:gl.DEPTH_BUFFER_BIT),gl.NEAREST)
      })
      gl.disable(gl.DEPTH_TEST)
      const focal=proj[5]*.5
      if(c.scatter>0){
        const k={albedo:T.g[2],depthT:T.depth,near,far,width:.0046*c.scatter,focal}
        gl.bindFramebuffer(gl.FRAMEBUFFER,T.s1f);use('scatter',{...k,src:T.g[0],axis:[h/w,0]});tri3()
        gl.bindFramebuffer(gl.FRAMEBUFFER,T.s2f);use('scatter',{...k,src:T.s1,axis:[0,1]});tri3()
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,T.hdrf)
      use('compose',{diffuse:c.scatter>0?T.s2:T.g[0],specular:T.g[1],albedo:T.g[2],depthT:T.depth,back:c.back,near,far,focus:c.focus,aperture:c.aperture});tri3()
      let src=T.hdr,sw=w,sh=h
      for(const g of T.glow){gl.bindFramebuffer(gl.FRAMEBUFFER,g.f);gl.viewport(0,0,g.W,g.H);use('blur',{src,texel:[1/sw,1/sh],gain:1});tri3();src=g.t;sw=g.W;sh=g.H}
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h)
      use('final',{src:T.hdr,glow:T.glow[2].t,texel:[1/w,1/h],time:c.time,maxBlur:c.aperture>0?h*.014:0,exposure:c.exposure,grain:c.grain});tri3()
      Object.assign(stats,{w,h,samples:T.samples,triangles:tri.length/3+(mane?(comb.count*mane.kept*2*mane.segments+mane.wisps*mane.fine)*2:0)})
    },
    dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}
  }
}
