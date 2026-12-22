import {placeMouth} from './mouth-position.js'
import {upperEdge,lowerEdge} from './mouth.js'

// Walk the HM08 oral boundary itself. Some points at the corners turn back
// on themselves in x, so sorting by angle or by screen position is unsafe.
export function oralBorder(tri){
  const half=new Map()
  for(let i=0;i<tri.length;i+=3){
    for(let k=0;k<3;k++){
      const a=tri[i+k],b=tri[i+(k+1)%3]
      const key=Math.min(a,b)*1048576+Math.max(a,b)
      if(!half.delete(key))half.set(key,[a,b])
    }
  }
  const next=new Map(half.values())
  const ring=[upperEdge]
  let a=next.get(upperEdge)
  while(a!==upperEdge){
    if(a===undefined||ring.length>next.size)throw Error('Bord labial discontinu')
    ring.push(a)
    a=next.get(a)
  }
  if(!ring.includes(lowerEdge))throw Error('Bord de la lèvre inférieure absent')
  return ring
}

export function createLining(T,tri,rest){
  const ring=oralBorder(tri)
  const n=ring.length,rows=13,m=n*rows
  const p=new Float32Array((m+1)*3),uv=new Float32Array((m+1)*2)
  const indices=[],dirs=[]
  if(n!==168)throw Error('Topologie labiale HM08 incompatible')
  const sign=Math.sign(rest[3*ring[1]])
  for(let i=0;i<n;i++){
    // The lip edge is sampled more densely at the corners than in the
    // middle. Map the real commissures, not the quarter-index points.
    const s=Math.min(i,n-i),corner=52
    const a=(i>n/2?-1:1)*Math.PI*.5*(s<corner?s/corner:1+(s-corner)/(n/2-corner))
    // The lower edge can sit ahead of the upper one when closed. Roll it
    // under the contact before receding. Follow the medial turn at the
    // point where the upper lip joins the cheek (HM08 edge landmarks).
    const roll=Math.min(1,Math.max(0,(s-74)/3))
    const u=sign*Math.sin(a),v=Math.cos(a)
    const dx=-.56*Math.sign(u)*Math.exp(-(((s-28)/4)**2))
    const dy=.92*Math.exp(-(((s-25)/5)**4))-2.8*roll
    dirs.push([u,v,dx,dy,.85-.78*roll])
    for(let j=0;j<rows;j++){
      const k=n*j+i,b=n*j+(i+1)%n
      uv[2*k]=i/n;uv[2*k+1]=j/(rows-1)
      if(j<rows-1)indices.push(k,k+n,b,b,k+n,b+n)
      else indices.push(k,m,b)
    }
  }
  uv[m*2+1]=1
  const geo=new T.BufferGeometry(),live=new T.BufferAttribute(p,3)
  live.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',live)
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setIndex(indices)
  // The return of the mucosa catches some light. Fade into the dark
  // recesses past the arches. This surface is excluded from atlas views.
  const lining=new T.Mesh(geo,new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{moisture:{value:0}},
    vertexShader:`varying vec2 wall;
      void main(){wall=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 wall; uniform float moisture;
      void main(){
        float rim=1.-smoothstep(.0,.24,wall.y);
        float lip=1.-smoothstep(.0,.44,wall.y);
        float scatter=.74+.22*sin(32.*wall.x)+.05*cos(219.*wall.x+22.*wall.y);
        vec3 col=vec3(.003,.0008,.0006)+vec3(.023,.0039,.0038)*rim+vec3(.049,.009,.009)*moisture*rim*rim;
        float cheek=smoothstep(.13,.3,min(wall.x,1.-wall.x));
        col+=moisture*scatter*vec3(.064,.012,.014)*lip*(1.-.67*cheek);
        float corner=1.-smoothstep(.0,.116,abs(min(wall.x,1.-wall.x)-.31));
        col=mix(col,vec3(.042,.008,.007)*(.82+.18*lip),clamp(.65*corner*moisture*lip,0.,1.));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  lining.name='Retour des lèvres'
  lining.frustumCulled=false
  let lastPlacement
  function update(skin,c,angle){
    lining.material.uniforms.moisture.value=c.oralFinish==='detail'&&c.mode==='skin'?Math.min(1.5,Math.max(0,c.oralBounce??1)):0
    const y0=-61.4-6*c.masculine-angle*28
    const h=14.5+angle*47
    const placement=[c.mouthX,c.mouthY,c.mouthZ,c.masculine,angle].join()
    let changed=placement!==lastPlacement
    lastPlacement=placement
    for(let i=0;i<n;i++){
      const k=3*ring[i]
      for(let j=0;j<3;j++){
        const v=skin[k+j]
        if(v!==p[3*i+j])changed=true
        p[3*i+j]=v
      }
    }
    if(!changed)return
    for(let i=0;i<n;i++){
      const [u,v,dx,dy,dz]=dirs[i],x=p[3*i],y=p[3*i+1],z=p[3*i+2]
      for(let j=1;j<rows;j++){
        const k=3*(j*n+i),t=(j-1)/(rows-2)
        // Pull the return into the head before opening the cavity. An
        // immediate downward turn can emerge beneath the lower lip.
        const widen=Math.min(1,t*(v<0?1.95:3.1))
        const s=widen*widen*(3-2*widen)
        const taper=1-.31*t*t
        p[k]=x+(25.8*u*taper-x)*s+dx*(1-s)
        p[k+1]=y+(y0+h*v*taper-y)*s+dy*(1-s)+Math.max(0,v)*1.35*Math.sin(Math.PI*widen)
        p[k+2]=z-dz*(1-t)-(z+46)*t*(.78+.22*t)
      }
    }
    p[m*3]=0;p[m*3+1]=y0;p[m*3+2]=-48
    placeMouth(p,c)
    live.needsUpdate=true
  }
  return {mesh:lining,update}
}
