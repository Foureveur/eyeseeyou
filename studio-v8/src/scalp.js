// Short hair. Follicles use fixed barycentric coordinates on the refined HM08
// scalp. The same signed hairline drives the undercolour and the fibre roots.
export const groomDefaults={
  hairDensity:0,hairLength:29,hairLift:.54,hairSweep:.47,hairWave:.27,
  hairLine:0,hairColour:'#42291d',browDensity:1,browWidth:1,browHeight:0,
  browArc:0,browRoot:0,browInset:0,lashDensity:1,lashLength:1,lashCurl:0,lashFollow:1
}

export const cuts={
  Nu:{hairDensity:0},
  Ras:{hairDensity:.82,hairLength:5,hairLift:.21,hairSweep:.08,hairWave:.05},
  Court:{hairDensity:1,hairLength:31,hairLift:.54,hairSweep:.52,hairWave:.28},
  Ondulé:{hairDensity:1,hairLength:54,hairLift:.67,hairSweep:-.68,hairWave:.79}
}

export const scalpGLSL=`
uniform vec3 fibreColour;
uniform vec2 hairEdge;
float joinScalp(float a,float b,float size){
  float t=max(0.,size-abs(a-b))/size;
  return max(a,b)+t*t*.25*size;
}
float hairline(vec3 p){
  float x=abs(p.x), y=p.y, z=p.z;
  // Forelock, temporal recess, sideburn, arc behind the pinna and nape.
  float peak=57.5+hairEdge.y+9.*smoothstep(14.,45.,x)-3.4*smoothstep(43.,60.,x);
  float front=y-peak+1.5*sin(.16*p.x+.9)+1.2*sin(.077*p.x);
  float temple=min(-z-11.-(54.-y)*.62, y-17.);
  float side=min(-z-34.+.11*(y+6.),min(y+16.+.2*(z+40.),z+46.+.11*(y+15.)));
  float band=9.+6.*smoothstep(-52.,-74.,z);
  float arc=min(y-band,-z-42.);
  float back=min(-z-95.+.25*y,y+61.-.012*p.x*p.x);
  float d=joinScalp(joinScalp(front,temple,16.),joinScalp(joinScalp(side,arc,8.),back,11.),12.);
  return d+1.18*sin(.26*p.x+.17*z)+.61*sin(.45*z-.39*p.x)+.42*sin(y*1.35+.81*p.x);
}`

export function scalpUniforms(THREE){
  return {hairEdge:{value:new THREE.Vector2()},fibreColour:{value:new THREE.Color()}}
}

const vertex=`
attribute vec3 root,axis,anchor;
attribute vec4 seed;
uniform vec4 cut;
uniform vec3 lightDir;
varying vec3 strandRGB;
${scalpGLSL}
void main(){
  float t=position.x;
  vec3 n=normalize(axis);
  float edge=hairline(anchor);
  float incidence=smoothstep(-3.,8.,edge+seed.x*1.6);
  if(seed.w>incidence*hairEdge.x){
    gl_Position=vec4(2.,2.,2.,1.);
    strandRGB=vec3(0.);
    return;
  }
  float top=smoothstep(30.,79.,anchor.y);
  float back=1.-smoothstep(-120.,-74.,anchor.z);
  float fringe=smoothstep(-38.,13.,anchor.z);
  float s=sign(anchor.x);
  float fade=mix(.08,1.,smoothstep(-2.,mix(10.,20.,top),edge));
  float hill=sin(anchor.x*.155+anchor.z*.049+sin(anchor.y*.093)*.9);
  float tuft=sin(.28*anchor.z+.29*anchor.x+.065*anchor.y);
  float arc=.65*hill+.35*tuft;
  float mass=.36+.64*top;
  float len=cut.x*mass*(.66+.48*seed.x+.11*arc)*mix(.19,1.,fade+.17*fringe);
  float sweep=cut.z*(1.63+fringe*.65)*top;
  vec3 flow=vec3(sweep+.22*arc,-.97+.62*top+1.66*fringe,-.6-.61*top+.54*back);
  // Keep the sideburn moving down along the face.
  flow.z+=.57*(1.-smoothstep(-5.,37.,anchor.y));
  vec3 v=flow-n*dot(flow,n);
  v=normalize(v+.001*vec3(s,1.,.1));
  vec3 b=normalize(cross(n,v));
  v=normalize(v+b*((seed.z-.5)*.51+cut.w*.69*arc));
  b=cross(n,v);
  float bend=cut.w*(.14+.095*seed.y);
  float phase=2.*arc+seed.y*1.7;
  float rise=(.14+.53*cut.y)*(.63+.45*seed.y+.18*tuft);
  float lift=rise*(1.12-.48*t)+bend*sin(5.*t+phase)*.58;
  float dim=len*t;
  vec3 offset=v*dim+n*(dim*(lift-dim*.0058)-.25)+b*dim*bend*sin(5.*t+phase);
  vec3 p=root+offset;
  vec3 T=normalize(v+n*(lift-t*(.48*rise-.58*bend*5.*cos(5.*t+phase))-dim*.0116)+
    b*bend*(sin(5.*t+phase)+t*5.*cos(5.*t+phase)));
  vec3 V=normalize(cameraPosition-p);
  vec3 side=cross(T,V);
  float width=mix(.057,.42,seed.z*seed.z)*(.8+.2*top)*(.18+.82*fade)*(1.-.978*t*t);
  p+=position.y*width*side/max(length(side),.0001);
  // Use fibre direction for the glint, scalp normal for broad occlusion.
  vec3 H=normalize(lightDir+V);
  float glint=pow(max(0.,1.-pow(abs(dot(T,H)-.085),2.)),26.);
  float diff=.32+.78*max(0.,dot(n,lightDir));
  float rim=max(0.,dot(n,normalize(vec3(.8,.5,-.88))));
  float shade=(.48+1.02*seed.x*seed.x+.24*arc)*(.52+.54*t)*(.76+.24*fade);
  strandRGB=(fibreColour*(diff+.52*rim)+(.051*diff+.053*rim)*glint)*shade;
  strandRGB+=vec3(.08,.034,.017)*(1.-smoothstep(-1.,8.,edge))*(.8-.6*t);
  #ifdef USE_PROJECTOR
    // Procedural strands store their evaluated positions in world space.
    beamPoint=p;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

const fragment=`
varying vec3 strandRGB;
void main(){
  gl_FragColor=vec4(strandRGB,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Area-weighted sampling on skull triangles, independent of tessellation density.
export function follicles(p,tri){
  let seed=3819051
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const ids=[],weights=[],seeds=[]
  for(let i=0;i<tri.length;i+=3){
    const a=3*tri[i],b=3*tri[i+1],c=3*tri[i+2]
    const y=p[a+1],z=p[a+2]
    if(y< -72||(y< -30&&z> -83)||(y< -3&&z> -21)||(y<37&&z> -5)||
       (y<43&&z> -18)||(y<54&&z> -4)||(y<0&&z< -55&&z> -86))continue
    const u=p[b]-p[a],v=p[b+1]-y,w=p[b+2]-z
    const x=p[c]-p[a],j=p[c+1]-y,k=p[c+2]-z
    const area=.5*Math.hypot(v*k-w*j,w*x-u*k,u*j-v*x)
    const count=Math.floor(.79*area+rand())
    for(let n=0;n<count;n++){
      const s=Math.sqrt(rand()),t=rand()
      ids.push(a,b,c)
      weights.push(1-s,s*t,s*(1-t))
      seeds.push(rand(),rand(),rand(),rand())
    }
  }
  return {ids:Uint32Array.from(ids),weights:Float32Array.from(weights),seeds:Float32Array.from(seeds)}
}

export function interpolate(p,{ids,weights},out){
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2]
    for(let j=0;j<3;j++)out[i+j]=p[a+j]*weights[i]+p[b+j]*weights[i+1]+p[c+j]*weights[i+2]
  }
}

export function makeScalp(THREE,parent,geo,uniforms){
  let mesh,roots,attrs,dirty=true
  function bind(){
    roots=follicles(geo.attributes.tissue.array,geo.index.array)
    const g=new THREE.InstancedBufferGeometry()
    const vertices=[],idx=[],segments=5
    for(let i=0;i<=segments;i++){
      const a=i*2
      vertices.push(i/segments,-1,0,i/segments,1,0)
      if(i<segments)idx.push(a,a+1,a+2,a+1,a+3,a+2)
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    g.setIndex(idx)
    for(const key of ['root','anchor','axis']){
      g.setAttribute(key,new THREE.InstancedBufferAttribute(new Float32Array(roots.ids.length),3))
    }
    attrs=g.attributes
    interpolate(geo.attributes.tissue.array,roots,attrs.anchor.array)
    g.setAttribute('seed',new THREE.InstancedBufferAttribute(roots.seeds,4))
    g.instanceCount=roots.ids.length/3
    const material=new THREE.ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide,
      uniforms:{...uniforms,cut:{value:new THREE.Vector4()},lightDir:{value:new THREE.Vector3()}}
    })
    mesh=new THREE.Mesh(g,material)
    mesh.frustumCulled=false
    mesh.name='Cheveux'
    parent.add(mesh)
  }
  return (c,changed,light)=>{
    dirty ||= changed
    const show=c.mode==='skin'&&c.hairDensity>0
    uniforms.hairEdge.value.set(c.hairDensity,c.hairLine)
    uniforms.fibreColour.value.set(c.hairColour)
    if(mesh)mesh.visible=show
    if(!show)return
    if(!mesh)bind()
    if(dirty){
      interpolate(geo.attributes.position.array,roots,attrs.root.array)
      interpolate(geo.attributes.normal.array,roots,attrs.axis.array)
      attrs.root.needsUpdate=attrs.axis.needsUpdate=true
      dirty=false
    }
    mesh.material.uniforms.lightDir.value.copy(light.position).normalize()
    mesh.material.uniforms.cut.value.set(c.hairLength,c.hairLift,c.hairSweep,c.hairWave)
  }
}
