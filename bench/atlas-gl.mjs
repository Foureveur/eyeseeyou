// Orthographic CT viewer. Anatomy, clipping and light biases are in mm.
// Y is superior, Z anterior. Rotation happens around the full specimen,
// so a horizontal cut never changes its framing or its scale.
const header=`#version 300 es
precision highp float;
precision highp int;
`
const common=`
uniform float radius;
uniform vec3 key;
vec3 lightSpace(vec3 p){
  vec3 east=normalize(cross(vec3(0.,1.,0.),key));
  vec3 north=cross(key,east);
  return vec3(dot(p,east),dot(p,north),-dot(p,key))/radius;
}
`
const vertex=header+common+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in float access;
uniform mat3 turn;
uniform vec3 origin;
uniform vec4 framing,globe;
uniform bool shadowPass;
out vec3 world,position,N,local;
out float openness;
void main(){
  local=point;
  world=globe.w>0.?globe.xyz+point*globe.w:point;
  position=turn*(world-origin);
  N=turn*normal;
  openness=access;
  vec3 clip=vec3((position.xy-framing.xy)*framing.zw,-position.z/radius);
  gl_Position=vec4(shadowPass?lightSpace(position):clip,1.);
}`
const depth=header+`
in vec3 world;
uniform float cut;
void main(){if(world.y>cut)discard;}
`
const fragment=header+common+`
uniform highp sampler2DShadow shadowMap;
uniform bool hasShadow,wire,plate;
uniform float cut,lineAlpha;
uniform int material;
in vec3 world,position,N,local;
in float openness;
out vec4 color;

float hash(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float mineralNoise(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
  return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
             mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+1.),f.x),f.y),f.z);
}

// A small disk in light space. Offsetting the receiver *along its normal*
// keeps the lower edge of the forehead from shadowing its own tangents.
float visibility(vec3 n,float cosine){
  if(!hasShadow)return 1.;
  vec3 p=.5+.5*lightSpace(position+n*(.25+.56*(1.-cosine))+key*.12);
  float sum=0.;
  vec2 dir=vec2(1.,0.);
  for(int j=0;j<12;j++){
    float width=.60*sqrt((float(j)+.5)/12.)/radius;
    sum+=texture(shadowMap,p+vec3(dir*width,0.));
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  return sum/12.;
}

vec3 ceramic(vec3 n,float ao){
  float footprint=max(length(dFdx(world)),length(dFdy(world)));
  float dust=(mineralNoise(world*3.)-.5)*(1.-smoothstep(.2,.52,footprint));
  float mineral=.045*(mineralNoise(world*.27)-.5)+.095*dust;
  vec3 tint=material==1?vec3(.93,.768,.591):vec3(.933,.823,.684);
  return tint*(1.+mineral)*mix(vec3(.82,.655,.52),vec3(1.),ao);
}
vec3 glassMarker(){
  float r=length(local.xy),aa=max(.002,fwidth(r));
  float iris=step(0.,local.z)*(1.-smoothstep(.466-aa,.466+aa,r));
  vec3 slate=mix(vec3(.187,.353,.411),vec3(.31,.525,.587),smoothstep(.2,.94,local.z));
  vec3 disk=mix(vec3(.061,.227,.28),vec3(.03,.086,.117),smoothstep(.36,.44,r));
  disk=mix(vec3(.009,.028,.043),disk,smoothstep(.195-aa,.195+aa,r));
  return mix(slate,disk,iris);
}

void main(){
  if(world.y>cut)discard;
  if(wire){
    color=vec4(.06,.109,.115,lineAlpha);
    return;
  }
  vec3 n=normalize(N);
  // Expose the inner table of the bone as well as the exterior.
  if(n.z<0.)n=-n;
  bool eye=material==2;
  float ao=clamp(openness,0.,1.);
  vec3 albedo=eye?glassMarker():ceramic(n,ao);
  float lambert=clamp(dot(n,key),0.,1.);
  float lit=visibility(n,lambert);
  float sky=.5+.5*n.y;
  vec3 bounce=mix(vec3(.122,.091,.077),vec3(.204,.226,.261),sky);
  vec3 fill=vec3(.16,.218,.292)*max(0.,dot(n,normalize(vec3(.87,.03,.47))));
  vec3 direct=vec3(1.19,1.128,1.042)*lambert*(.09+.91*lit);
  vec3 c=albedo*((bounce+fill)*(.044+.956*ao*ao)+direct*(.20+.8*ao));

  // Broad studio source on matte bone, a tighter lobe on the eye markers.
  vec3 h=normalize(key+vec3(0.,0.,1.));
  float highlight=pow(max(0.,dot(n,h)),eye?68.:19.);
  c+=mix(vec3(.078,.074,.068),vec3(.58,.68,.71),float(eye))*highlight*lit*ao;
  float rim=max(0.,dot(n,normalize(vec3(.82,.57,-.41))));
  c+=vec3(.44,.627,.79)*rim*rim*(1.-.6*n.z)*ao;
  c+=vec3(.13,.092,.063)*pow(max(0.,-n.y),4.)*ao;
  // Highlight the actual intersection, not an artificial cap across air.
  float width=max(.28,1.15*fwidth(world.y));
  c=mix(c,vec3(1.4,.65,.225),.88*(1.-smoothstep(.17*width,width,cut-world.y)));
  vec3 display=pow(1.-exp(-1.23*max(vec3(0.),c)),vec3(1./2.2));
  // In the cached frontal plate, RGB is ready for display. Alpha stores
  // anterior Z within −24…40 mm so a bony rim can occlude a moving globe.
  color=vec4(display,plate?clamp((world.z+24.)/64.,.01,1.):1.);
}
`
const backdropVertex=header+`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}
`
const backdropFragment=header+`
in vec2 uv;
out vec4 color;
void main(){
  vec2 p=uv-vec2(.48,.57);
  float bloom=exp(-dot(p,p)*7.4);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
  color=vec4((vec3(9.,10.,12.)+bloom*vec3(16.,18.,20.)+grain*.95)/255.,1.);
}
`

function pipeline(gl,vs,fs){
  const prog=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,src)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(prog,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(prog)
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
  const uniforms={}
  for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(prog,i)
    uniforms[name]=gl.getUniformLocation(prog,name)
  }
  return {prog,uniforms}
}

function normals(p,indices){
  const out=new Float32Array(p.length)
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u
    // Weight by the square root of the triangle area. Very thin slivers
    // and large facets both occur after decimating a segmented CT volume.
    const weight=1/Math.sqrt(Math.hypot(X,Y,Z)||1)
    for(let j=0;j<3;j++){
      const n=3*indices[i+j]
      out[n]+=weight*X;out[n+1]+=weight*Y;out[n+2]+=weight*Z
    }
  }
  for(let i=0;i<p.length;i+=3){
    const len=Math.hypot(out[i],out[i+1],out[i+2])
    if(!len){out[i+2]=1;continue}
    out[i]/=len;out[i+1]/=len;out[i+2]/=len
  }
  return out
}

function sphere(){
  const p=[],indices=[],rows=58,cols=96
  for(let j=0;j<=rows;j++){
    const t=Math.PI*j/rows,r=Math.sin(t),z=Math.cos(t)
    for(let i=0;i<cols;i++){
      const a=i/cols*2*Math.PI
      p.push(r*Math.cos(a),r*Math.sin(a),z)
      if(!j)continue
      const x=j*cols+i,y=j*cols+(i+1)%cols
      indices.push(x-cols,x,y,y,y-cols,x-cols)
    }
  }
  const pos=new Float32Array(p)
  return [pos,new Uint32Array(indices),new Float32Array(pos.length/3).fill(1),pos]
}

function rotation(yaw,pitch){
  const a=Math.sin(yaw),b=Math.cos(yaw),d=Math.sin(pitch),e=Math.cos(pitch)
  return [b,a*d,-a*e,0,e,d,a,-b*d,b*e]
}
function bounds(p){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<p.length;i++){
    const axis=i%3
    min[axis]=Math.min(min[axis],p[i])
    max[axis]=Math.max(max[axis],p[i])
  }
  const origin=min.map((x,j)=>(x+max[j])/2)
  let r2=1
  for(let i=0;i<p.length;i+=3){
    r2=Math.max(r2,(p[i]-origin[0])**2+(p[i+1]-origin[1])**2+(p[i+2]-origin[2])**2)
  }
  return {origin,radius:Math.sqrt(r2)*1.06+2}
}

// Use projected bounds, not a bounding sphere. A portrait phone should
// accommodate the full skull even at its widest lateral view.
function frame(p,turn,origin,center,zoom,aspect){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  const [a,b,,c,d,,e,f]=turn
  for(let i=0;i<p.length;i+=3){
    const x=a*p[i]+c*p[i+1]+e*p[i+2]
    const y=b*p[i]+d*p[i+1]+f*p[i+2]
    x0=Math.min(x,x0);x1=Math.max(x,x1)
    y0=Math.min(y,y0);y1=Math.max(y,y1)
  }
  const span=Math.max(1,(x1-x0)/aspect,y1-y0)
  const scale=1.81*Math.max(.01,zoom)/span
  const cx=center?a*center[0]+c*center[1]+e*center[2]:(x0+x1)/2
  const cy=center?b*center[0]+d*center[1]+f*center[2]:(y0+y1)/2
  return [cx-a*origin[0]-c*origin[1]-e*origin[2],cy-b*origin[0]-d*origin[1]-f*origin[2],scale/aspect,scale]
}

export function atlasRenderer(canvas,{plate=false}={}){
  const gl=canvas.getContext('webgl2',{alpha:plate,premultipliedAlpha:!plate,antialias:true,depth:true,preserveDrawingBuffer:true})
  if(!gl)throw Error('WebGL 2 est nécessaire pour afficher le crâne.')
  const lit=pipeline(gl,vertex,fragment),caster=pipeline(gl,vertex,depth)
  const backdrop=pipeline(gl,backdropVertex,backdropFragment)
  const shadowSize=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE))
  const map=gl.createTexture(),fbo=gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D,map)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,shadowSize,shadowSize)
  for(const [param,value] of [
    [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],
    [gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]
  ])gl.texParameteri(gl.TEXTURE_2D,param,value)
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0)
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
  const shadow=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)

  function geometry(p,idx,ao,norm){
    const vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffers=[]
    function buffer(data,target){
      const b=gl.createBuffer()
      gl.bindBuffer(target,b)
      gl.bufferData(target,data,gl.STATIC_DRAW)
      buffers.push(b)
      return b
    }
    for(const [i,data] of [p,norm,ao].entries()){
      buffer(data,gl.ARRAY_BUFFER)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,0,0)
    }
    const triangles=buffer(idx,gl.ELEMENT_ARRAY_BUFFER)
    gl.bindVertexArray(null)
    let edges
    function lines(){
      gl.bindVertexArray(vao)
      if(!edges){
        const pairs=new Uint32Array(idx.length*2)
        for(let i=0;i<idx.length;i+=3){
          const j=i*2
          pairs[j]=pairs[j+5]=idx[i]
          pairs[j+1]=pairs[j+2]=idx[i+1]
          pairs[j+3]=pairs[j+4]=idx[i+2]
        }
        edges=buffer(pairs,gl.ELEMENT_ARRAY_BUFFER)
      }else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,edges)
      gl.drawElements(gl.LINES,idx.length*2,gl.UNSIGNED_INT,0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles)
    }
    return {vao,count:idx.length,lines,dispose(){
      gl.deleteVertexArray(vao)
      for(const b of buffers)gl.deleteBuffer(b)
    }}
  }
  const marker=geometry(...sphere())
  let skull,positions,origin,radius,jaw
  function upload(p,idx,ao,jawStart=idx.length){
    if(!p.length||p.length%3||idx.length%3||ao.length!==p.length/3)throw Error('Maillage du crâne incomplet.')
    skull?.dispose()
    const box=bounds(p)
    positions=p;origin=box.origin;radius=box.radius
    jaw=jawStart>=0&&jawStart<=idx.length?jawStart:idx.length
    skull=geometry(p,idx,ao,normals(p,idx))
  }
  function draw({yaw=0,pitch=0,zoom=1,center,eyes=[],wire=false,cutY=null,view,light}={}){
    if(!skull||gl.isContextLost())return
    const width=canvas.clientWidth||canvas.width,height=canvas.clientHeight||canvas.height
    const ratio=plate?1:Math.min(globalThis.devicePixelRatio||1,2.5,Math.sqrt(4.5e6/Math.max(1,width*height)))
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio))
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    const turn=rotation(yaw,pitch)
    const framing=plate?[view[2]-origin[0],view[3]-origin[1],2/view[0],2/view[1]]:
      frame(positions,turn,origin,center,zoom,w/h)
    const source=light??[-.57,.79,.62],intensity=Math.hypot(...source)
    function scene(pass){
      const shadows=pass===caster,u=pass.uniforms
      gl.useProgram(pass.prog)
      gl.uniformMatrix3fv(u.turn,false,turn)
      gl.uniform3fv(u.origin,origin)
      gl.uniform4fv(u.framing,framing)
      gl.uniform1f(u.radius,radius)
      gl.uniform3f(u.key,source[0]/intensity,source[1]/intensity,source[2]/intensity)
      gl.uniform1f(u.cut,cutY??1e5)
      gl.uniform1i(u.shadowPass,+shadows)
      gl.uniform4f(u.globe,0,0,0,0)
      gl.bindVertexArray(skull.vao)
      if(shadows)gl.drawElements(gl.TRIANGLES,skull.count,gl.UNSIGNED_INT,0)
      else{
        gl.uniform1i(u.hasShadow,+shadow)
        gl.uniform1i(u.plate,+plate)
        gl.uniform1i(u.shadowMap,0)
        gl.uniform1i(u.wire,0)
        if(wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(.75,1)}
        gl.uniform1i(u.material,0)
        gl.drawElements(gl.TRIANGLES,jaw,gl.UNSIGNED_INT,0)
        if(jaw<skull.count){
          gl.uniform1i(u.material,1)
          gl.drawElements(gl.TRIANGLES,skull.count-jaw,gl.UNSIGNED_INT,jaw*4)
        }
        if(wire)gl.disable(gl.POLYGON_OFFSET_FILL)
      }
      gl.bindVertexArray(marker.vao)
      if(!shadows)gl.uniform1i(u.material,2)
      // In the installation the real procedural globes supply colour.
      // Their stationary spheres cast shadows into the sockets only.
      if(shadows||!plate)for(const globe of eyes){
        gl.uniform4fv(u.globe,globe)
        gl.drawElements(gl.TRIANGLES,marker.count,gl.UNSIGNED_INT,0)
      }
      if(wire&&!shadows){
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
        gl.uniform1f(u.lineAlpha,Math.min(.53,.19+.035*framing[3]*h))
        gl.uniform1i(u.wire,1)
        gl.uniform4f(u.globe,0,0,0,0)
        skull.lines()
        gl.disable(gl.BLEND)
      }
      gl.bindVertexArray(null)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,null)
    gl.depthFunc(gl.LEQUAL)
    if(shadow){
      gl.enable(gl.DEPTH_TEST)
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
      gl.viewport(0,0,shadowSize,shadowSize)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      scene(caster)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    }
    gl.viewport(0,0,w,h)
    gl.clear(gl.DEPTH_BUFFER_BIT|(plate?gl.COLOR_BUFFER_BIT:0))
    if(!plate){
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(backdrop.prog)
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
    gl.enable(gl.DEPTH_TEST)
    gl.bindTexture(gl.TEXTURE_2D,map)
    scene(lit)
    return {cx:framing[0]+origin[0],cy:framing[1]+origin[1],sx:2/framing[2],sy:2/framing[3]}
  }
  function dispose(){
    skull?.dispose();skull=null;positions=null
    marker.dispose()
    gl.deleteFramebuffer(fbo)
    gl.deleteTexture(map)
    gl.useProgram(null)
    for(const pass of [backdrop,lit,caster])gl.deleteProgram(pass.prog)
  }
  return {upload,draw,dispose}
}
