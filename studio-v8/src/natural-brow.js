// Lift the 5.15 follicle pattern out of its straightened material chart.
// Match the sequence in ref515/src/render/follicles.js, including the two
// independent seeds. No raster map is generated. Each quadratic is planted
// at its root, midpoint and tip on the neutral triangles of the head.
import {headX,tailX} from './ref515/src/render/brow.js'

export function plantBrow(curve,project,sign,random,width,strands){
  const {x0,x1,height}=curve
  const jitter=()=>random()+random()-1
  function bind(x,y){
    const u=(x-headX)/(tailX-headX)
    return project(sign*(x0+(x1-x0)*u),height(u)+width*y)
  }
  for(let i=0;i<374;i++){
    const t=random(),x=-15.1+30.7*t
    const comb=1-Math.exp(-7*t),fan=Math.sin(9*t+sign)
    const h=(random()*2-1)*(1.82+.24*fan)*Math.pow(1-t,.31)
    const y=h-.61*(1-comb)+.31*Math.sin(t*5+sign)-.37*t
    for(let j=0,n=1+3*random();j<n;j++){
      const rx=x+.52*jitter(),ry=y+.33*jitter()
      const len=(1.17+3.34*random())*(.78+.22*comb)*(1-.32*t*t)
      const dx=len*(.23+.76*comb+.42*jitter())
      const dy=len*(.82-.88*comb-.22*h+.08*fan+.43*jitter())
      const bow=.10+.34*random(),radius=.012+.025*random()
      const opacity=(.22+.46*random())*(.21+.79*Math.pow(Math.sin(Math.PI*t),.55))
      const a=bind(rx,ry),b=bind(rx+.465*dx,ry+.6*dy+.5*bow),c=bind(rx+dx,ry+dy)
      if(!a||!b||!c)continue
      // Separation of the two quadratic edges at half length, measured
      // perpendicular to the shaft. Keep a little roundness on downstrokes.
      const diameter=radius*Math.max(.78,Math.abs(1.67*dx+1.73*dy)/Math.hypot(dx,dy))
      strands.push({a,b,c,diameter,opacity,lift:.065+.30*bow})
    }
  }
}

// Convolve the shaft and its softer, slightly offset occlusion with the
// projected pixel footprint in mm. Both integrals stay constant when the
// camera recedes. Only the width of the ribbon is resolved in view space.
const vertexShader=`
  attribute vec4 fibre;
  uniform vec3 sunlight;
  uniform float viewportHeight;
  varying vec4 profile;
  varying vec3 pigment;
  void main(){
    vec3 P=(modelViewMatrix*vec4(position,1.)).xyz;
    vec3 T=normalize(mat3(modelViewMatrix)*normal);
    vec2 V=T.xy+P.xy*T.z/max(1.,-P.z);
    vec2 side=normalize(vec2(-V.y,V.x)+vec2(.0001));
    vec3 L=mat3(viewMatrix)*sunlight;
    float pixel=2.*max(.01,-P.z)/(viewportHeight*projectionMatrix[1][1]);
    float diameter=fibre.y;
    float variance=.105*diameter*diameter+.20*pixel*pixel+.000049;
    float contact=sqrt(variance+.0144);
    float shift=-dot(side,vec2(.08,.144)*L.xy);
    float d=fibre.x*(2.85*contact+abs(shift));
    P.xy+=side*d;
    gl_Position=projectionMatrix*vec4(P,1.);
    profile=vec4(d,sqrt(variance),shift,.39894*diameter*fibre.z);
    float h=dot(T,normalize(L+vec3(0.,0.,1.001)));
    float sheen=pow(max(0.,1.-h*h),15.);
    pigment=vec3(.014,.0054,.0028)*(.72+.42*fibre.w+.57*sheen);
  }
`
const fragmentShader=`
  uniform vec2 finishBrow;
  varying vec4 profile;
  varying vec3 pigment;
  void main(){
    float core=profile.y;
    float contact=sqrt(core*core+.0144);
    vec2 d=vec2(profile.x,profile.x-profile.z)/vec2(core,contact);
    vec2 coverage=profile.w*exp(-.5*d*d)/vec2(core,contact);
    float alpha=1.-exp(-finishBrow.x*dot(coverage,vec2(1.29,.56)));
    gl_FragColor=vec4(mix(vec3(.37),pigment,finishBrow.y),alpha);
    #include <colorspace_fragment>
  }
`

export function createBrowBatch(T,parent,strands,readBound){
  const steps=6,vertices=2*(steps+1)*strands.length
  const xyz=new Float32Array(3*vertices),directions=new Float32Array(3*vertices)
  const fibres=new Float32Array(4*vertices),indices=new Uint16Array(6*steps*strands.length)
  for(const [i,h] of strands.entries()){
    for(let j=0;j<=steps;j++){
      const t=j/steps,v=2*(i*(steps+1)+j)
      const diameter=h.diameter*4*t*(1-t)
      fibres.set([-1,diameter,h.opacity,t,1,diameter,h.opacity,t],4*v)
      if(j<steps)indices.set([v,v+1,v+2,v+2,v+1,v+3],6*(i*steps+j))
    }
  }
  const geo=new T.BufferGeometry()
  const position=new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage)
  const normal=new T.BufferAttribute(directions,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',position)
  geo.setAttribute('normal',normal)
  geo.setAttribute('fibre',new T.BufferAttribute(fibres,4))
  geo.setIndex(new T.BufferAttribute(indices,1))
  const uniforms={viewportHeight:{value:1},sunlight:{value:new T.Vector3()},finishBrow:{value:new T.Vector2()}}
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geo,mat),viewport=new T.Vector4()
  mesh.name='Sourcils'
  mesh.frustumCulled=false
  mesh.onBeforeRender=renderer=>{
    uniforms.viewportHeight.value=Math.max(1,renderer.getCurrentViewport(viewport).w)
  }
  parent.add(mesh)
  const root=new T.Vector3(),control=new T.Vector3(),tip=new T.Vector3(),axis=new T.Vector3()
  return (p,c,colored)=>{
    const density=c.browDensity??.78
    mesh.visible=density>0
    if(!mesh.visible)return
    const azimuth=(c.azimuth??-32)*Math.PI/180,elevation=(c.referenceLight??26)*Math.PI/180
    uniforms.sunlight.value.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),
      Math.cos(azimuth)*Math.cos(elevation))
    uniforms.finishBrow.value.set(density,colored?1:0)
    let k=0
    for(const h of strands){
      readBound(p,h.a,root)
      readBound(p,h.b,control)
      readBound(p,h.c,tip)
      // Orient the small lift by the deformed triangle at mid-shaft.
      const {a,b,c:id}=h.b
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
      const u=p[id]-p[a],v=p[id+1]-p[a+1],w=p[id+2]-p[a+2]
      axis.set(y*w-z*v,z*u-x*w,x*v-y*u).normalize()
      tip.addScaledVector(axis,.8*h.lift)
      control.addScaledVector(axis,h.lift).multiplyScalar(2).addScaledVector(root,-.5).addScaledVector(tip,-.5)
      const ax=2*(control.x-root.x),ay=2*(control.y-root.y),az=2*(control.z-root.z)
      const bx=tip.x-root.x-ax,by=tip.y-root.y-ay,bz=tip.z-root.z-az
      for(let j=0;j<=steps;j++){
        const t=j/steps
        xyz[k]=xyz[k+3]=root.x+t*(ax+t*bx)
        xyz[k+1]=xyz[k+4]=root.y+t*(ay+t*by)
        xyz[k+2]=xyz[k+5]=root.z+t*(az+t*bz)
        directions[k]=directions[k+3]=ax+2*t*bx
        directions[k+1]=directions[k+4]=ay+2*t*by
        directions[k+2]=directions[k+5]=az+2*t*bz
        k+=6
      }
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}
