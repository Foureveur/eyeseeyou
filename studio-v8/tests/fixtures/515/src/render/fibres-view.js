// Orthographic inspection of the active constraints in the middle sheet.
// The smoothing is for display only. In particular it leaves both end
// nodes in place and never writes to the tetrahedral mesh.
export function createFibreView(gl){
  const program=gl.createProgram()
  function shader(type,source){
    const s=gl.createShader(type)
    gl.shaderSource(s,'#version 300 es\n'+source)
    gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program,s)
    gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER,`
    layout(location=0) in vec2 point;
    layout(location=1) in vec3 disk;
    layout(location=2) in vec2 ink;
    out vec3 shape;
    out vec4 colour;
    void main(){
      gl_Position=vec4(point,0.,1.);
      shape=disk;
      vec3 rgb=ink.x<.5?vec3(255,135,110):ink.x<1.5?vec3(255,206,117):vec3(142,228,255);
      colour=vec4(rgb/255.,ink.y);
    }`)
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    in vec3 shape;
    in vec4 colour;
    out vec4 frag;
    void main(){
      float opacity=1.-smoothstep(-.75,.75,length(shape.xy)-shape.z);
      frag=vec4(colour.rgb,colour.a*opacity);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))

  const vao=gl.createVertexArray(),buffer=gl.createBuffer()
  const original=gl.getParameter(gl.VERTEX_ARRAY_BINDING)
  const binding=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  const stride=7
  for(const [id,count,start] of [[0,2,0],[1,3,2],[2,2,5]]){
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id,count,gl.FLOAT,false,stride*4,start*4)
  }
  gl.bindVertexArray(original)
  gl.bindBuffer(gl.ARRAY_BUFFER,binding)

  let data=new Float32Array(4096*6*stride),used
  let points=new Float32Array(256),next=new Float32Array(256)
  function vertex(x,y,u,v,r,group,alpha){
    data[used++]=x
    data[used++]=y
    data[used++]=u
    data[used++]=v
    data[used++]=r
    data[used++]=group
    data[used++]=alpha
  }

  return (lids,view,centres)=>{
    const [width,height,cx,cy]=view
    const px=2/width,py=2/height,scale=gl.drawingBufferWidth/width
    used=0
    for(let i=0;i<lids.length;i++){
      const {positions:p,fibres}=lids[i],s=i<2?-1:1
      const [x0,y0]=centres[i>>1]
      for(const {group,path,activation} of fibres??[]){
        if(path.length<2)continue
        let n=path.length*2
        if(4*n>points.length){
          points=new Float32Array(4*n)
          next=new Float32Array(4*n)
        }
        for(let j=0;j<path.length;j++){
          points[2*j]=x0-cx+s*p[path[j]]
          points[2*j+1]=y0-cy+p[path[j]+1]
        }
        // Two Chaikin passes. Each pass doubles the sample count.
        for(let pass=0;pass<2;pass++){
          for(let k=0;k<n;k+=2){
            const a=Math.max(0,k-2),b=Math.min(n-2,k+2)
            for(let d=0;d<2;d++){
              next[2*k+d]=.75*points[k+d]+.25*points[a+d]
              next[2*k+d+2]=.75*points[k+d]+.25*points[b+d]
            }
          }
          const tmp=points
          points=next
          next=tmp
          n*=2
        }
        const needed=used+(n/2+1)*6*stride
        if(needed>data.length){
          const larger=new Float32Array(Math.max(needed,2*data.length))
          larger.set(data);data=larger
        }
        const r=Math.min(3,Math.max(.54,scale*.079))*(1+.38*activation)
        const alpha=.32+.64*Math.sqrt(activation),extent=r+.76
        let ax,ay,bx,by
        for(let k=0;k<n;k+=2){
          const a=Math.max(0,k-2),b=Math.min(n-2,k+2)
          const dx=points[b]-points[a],dy=points[b+1]-points[a+1]
          const t=extent/(scale*Math.max(.0001,Math.hypot(dx,dy)))
          const x=points[k],y=points[k+1]
          const lx=(x-dy*t)*px,ly=(y+dx*t)*py,rx=(x+dy*t)*px,ry=(y-dx*t)*py
          if(k){
            vertex(ax,ay,-extent,0,r,group,alpha)
            vertex(bx,by, extent,0,r,group,alpha)
            vertex(lx,ly,-extent,0,r,group,alpha)
            vertex(lx,ly,-extent,0,r,group,alpha)
            vertex(bx,by, extent,0,r,group,alpha)
            vertex(rx,ry, extent,0,r,group,alpha)
          }
          ax=lx;ay=ly;bx=rx;by=ry
        }
        for(const k of [0,n-2]){
          const radius=Math.max(1.3,1.93*r),edge=radius+.76
          for(const j of [0,1,2,2,1,3]){
            const u=j&1?edge:-edge,v=j&2?edge:-edge
            vertex((points[k]+u/scale)*px,(points[k+1]+v/scale)*py,u,v,radius,group,.56+.44*activation)
          }
        }
      }
    }
    if(!used)return
    // renderer.js already configures straight-alpha blending. Preserve
    // its blend factors, VAO, shader and the dynamic lash buffer binding.
    const blend=gl.isEnabled(gl.BLEND)
    const previous=gl.getParameter(gl.CURRENT_PROGRAM)
    const oldVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING)
    const oldBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
    try{
      gl.enable(gl.BLEND)
      gl.useProgram(program)
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW,0,used)
      gl.drawArrays(gl.TRIANGLES,0,used/stride)
    }finally{
      gl.bindVertexArray(oldVAO)
      gl.bindBuffer(gl.ARRAY_BUFFER,oldBuffer)
      gl.useProgram(previous)
      if(!blend)gl.disable(gl.BLEND)
    }
  }
}
