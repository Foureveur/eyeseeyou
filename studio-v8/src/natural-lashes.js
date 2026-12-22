// The two 5.15 follicle banks, planted in the moving HM08 lid triangles.
// Each strand has a 3D quadratic shaft and a short rolling base. Only its
// subpixel width is resolved in view space.
import {lashes} from './ref515/src/render/follicles.js'
import {defaults} from './ref515/src/config.js'
import {contour} from './ref515/src/render/contour.js'

const steps=14
const clamp=x=>Math.min(1,Math.max(0,x))
function smooth(a,b,x){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}

function margin(p,line,x){
  let j=1
  while(j<line.length-1&&p[3*line[j]]<x)j++
  const a=3*line[j-1],b=3*line[j]
  return p[a+1]+(p[b+1]-p[a+1])*clamp((x-p[a])/(p[b]-p[a]||1))
}

// Register the full 5.15 profile. The inner edge of the tear lake alone
// displaced an entire cluster by up to 1 mm temporally.
// Triangle weights are fixed in the *open* pose, even for a closed eye.
function plant(p,lines,project,curve,s,t,row,top){
  const x=curve.cx+s*(curve.mid+t*curve.half)
  const line=top?lines.upper:lines.lower
  const dist=defaults.lidThickness*(top?.39:.77)*(1-.52*smooth(.35,1.03,Math.abs(t)))
  const y=margin(p,line,x)+(top?1:-1)*Math.max(.06,dist+row*(top?1:1.67))
  const hit=project(x,y)
  if(hit)return hit
  const a=3*line.reduce((a,b)=>Math.abs(p[3*b]-x)<Math.abs(p[3*a]-x)?b:a)
  return {a,b:a,c:a,u:1,v:0,w:0}
}

// Diameter, optical blur, emergence, tint and projected coverage from
// ref515/render/lash.vert.glsl. World distances and blur are in mm.
const vertexShader=`
  attribute vec4 strand;
  attribute vec3 distribution;
  uniform vec2 rolling;
  uniform float viewportHeight;
  uniform vec3 sunlight;
  uniform float density;
  varying vec3 ink;
  varying vec3 tint;
  void main(){
    float u=strand.x, edge=strand.y, diameter=strand.z*max(1.,density);
    vec3 P=(modelViewMatrix*vec4(position,1.)).xyz;
    vec3 T=normalize(mat3(modelViewMatrix)*normal);
    // Include perspective foreshortening of fibres aimed at the viewer.
    vec2 V=T.xy+P.xy*T.z/max(1.,-P.z);
    vec2 side=normalize(vec2(-V.y,V.x)+.0001);
    float pixel=2.*max(.01,-P.z)/(viewportHeight*projectionMatrix[1][1]);
    float blur=.033+.021*u+.013*distribution.x;
    float aa=sqrt(pixel*pixel+blur*blur);
    float width=diameter*.5+.66*aa;
    P.xy+=side*edge*width;
    gl_Position=projectionMatrix*vec4(P,1.);
    vec3 H=normalize(mat3(viewMatrix)*sunlight+vec3(0.,0.,1.));
    float d=dot(H,T);
    float shine=pow(max(0.,1.-d*d),12.);
    tint=vec3(.062,.035,.027)+vec3(.116,.089,.057)*shine+vec3(.07,.05,.024)*u;
    tint=mix(vec3(.179,.081,.061),tint,distribution.y);
    // At half travel the extended upper rim partly hides the root. Leave
    // the free shaft and the entire lower row at their original coverage.
    float turn=abs(distribution.z)*(distribution.z>0.?rolling.y:rolling.x);
    float emergence=1.-.84*turn*(1.-smoothstep(.08,.47,u));
    ink=vec3(edge,width/aa,emergence*strand.w*min(1.,diameter/aa)*min(1.,density));
  }
`
const fragmentShader=`
  varying vec3 ink;
  varying vec3 tint;
  void main(){
    float opacity=ink.z*smoothstep(0.,1.,(1.-abs(ink.x))*ink.y);
    gl_FragColor=sRGBTransferEOTF(vec4(tint,opacity));
    #include <colorspace_fragment>
  }
`

export function naturalLashes(T,data,rest,projector,orbits){
  const raw=lashes(defaults.upperCount,defaults.lowerCount)
  const count=raw.length/8,bank=count/2,vertices=2*(steps+1)*count
  const geo=new T.BufferGeometry(),indices=new Uint16Array(count*steps*6)
  const positions=new Float32Array(3*vertices),directions=new Float32Array(3*vertices)
  const strands=new Float32Array(4*vertices),distribution=new Float32Array(3*vertices)
  const fibres=[],eyes=[]
  // The app draws the second half of this buffer for the cyclops.
  for(const s of [1,-1]){
    const rings=s>0?data.left:data.right
    const edge=(ids)=>ids.map(i=>rings[4][i]).sort((a,b)=>rest[3*a]-rest[3*b])
    const lines=orbits?.[s<0?0:1]??{
      upper:edge([22,23,24,25,26,27,0,1,2,3,4,5,6,7]),
      lower:edge([22,21,20,19,18,17,16,15,14,13,12,11,10,9,8,7])
    }
    const curve=contour(defaults,s)
    const project=projector(rest,data.tri,rings[3])
    eyes.push({s,rings,lines,blink:0})
    for(let i=0;i<bank;i++){
      const k=8*(i+(s>0?bank:0))
      const t=raw[k],row=raw[k+1],dir=raw[k+3],top=dir>0
      const length=raw[k+4],angle=raw[k+5],curl=raw[k+6],diameter=raw[k+7]
      const hit=plant(rest,lines,project,curve,s,t,row,top)
      const fan=top?smooth(.22,.96,t):0
      const coverage=smooth(-.79,-.415,t)*(1-.4*smooth(.84,1,t))
      const opacity=(top?.88+.39*row:.42+.73*row)*(.85+.15*curl)*coverage
      const index=fibres.length
      const stretch=1-smooth(.2,.82,Math.abs(t))
      fibres.push({hit,dir,length,curl,stretch,
        roll:stretch*(top?.34+.63*row:.27),
        pitch:top?.041+angle*.46+row*.72:.145+angle*.36+row*.52,
        dip:(.33-.96*row)*fan,
        x1:s*(.29*t+.131+angle*defaults.spread*(top?1.12:1.67)),
        x2:s*(.148*t+.105*fan)})
      for(let j=0;j<=steps;j++){
        const u=j/steps,v=2*(index*(steps+1)+j)
        const width=diameter*(1-u**1.54)*(.86+.19*smooth(0,.22,u))
        const base=smooth(0,top?.24:.32,u)
        for(let side=0;side<2;side++){
          strands.set([u,2*side-1,width,(.91-.37*u)*opacity*Math.sqrt(base)],4*(v+side))
          distribution.set([Math.abs(row),base,top?s*stretch:0],3*(v+side))
        }
        if(j<steps)indices.set([v,v+1,v+2,v+2,v+1,v+3],6*(index*steps+j))
      }
    }
  }
  geo.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('normal',new T.BufferAttribute(directions,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('strand',new T.BufferAttribute(strands,4))
  geo.setAttribute('distribution',new T.BufferAttribute(distribution,3))
  geo.setIndex(new T.BufferAttribute(indices,1))
  const uniforms={viewportHeight:{value:1},sunlight:{value:new T.Vector3()},density:{value:1},
    rolling:{value:new T.Vector2()}}
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
    transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
  material.forceSinglePass=true
  const viewport=new T.Vector4()
  function onBeforeRender(renderer){
    uniforms.viewportHeight.value=Math.max(1,renderer.getCurrentViewport(viewport).w)
  }
  let shadow
  function update(mesh,p,c,frame){
    const density=c.lashDensity??1,length=c.lashLength??1
    mesh.visible=density>0&&length>0
    if(!mesh.visible)return
    if(orbits&&!shadow)shadow=lashShadow(T,mesh,rest,data.tri,eyes)
    const az=(c.azimuth??defaults.angle)*Math.PI/180,el=(c.referenceLight??defaults.elevation)*Math.PI/180
    uniforms.sunlight.value.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
    uniforms.density.value=density
    let k=0
    for(const [side,{s,rings}] of eyes.entries()){
      const tilt=c.subject==='cyclops'?0:c[s<0?'eyeTiltL':'eyeTiltR']??0
      const theta=s*Math.max(-19,Math.min(19,tilt))*Math.PI/180
      const cos=Math.cos(theta),sin=Math.sin(theta)
      const a=3*rings[4][0],b=3*rings[4][15]
      const gap=(p[a+1]-p[b+1])*cos-(p[a]-p[b])*sin
      const blink=clamp(Math.max(c.blink||0,frame?.[s<0?'left':'right']?.blink??(1-gap/9.9)))
      eyes[side].blink=blink
      const turn=smooth(.08,.48,blink)*(1-smooth(.55,.95,blink))
      // Rotate the shaft around its own root and the tilted lid axis.
      // The canthi travel less than the centre. Closure already has its
      // own roll, so the gaze component vanishes on a closed or winking lid.
      const gaze=frame?.[s<0?'left':'right']?.y??c.y??0
      const follow=Math.max(-1,Math.min(1,gaze))*(1-blink)*Math.max(0,Math.min(2,c.lashFollow??1))
      uniforms.rolling.value.setComponent(s>0?1:0,turn)
      for(let i=side*bank;i<(side+1)*bank;i++){
        const h=fibres[i],{a,b,c:id,u,v,w}=h.hit
        const x=p[a]*u+p[b]*v+p[id]*w
        const y=p[a+1]*u+p[b+1]*v+p[id+1]*w
        const z=p[a+2]*u+p[b+2]*v+p[id+2]*w
        // Exact 5.15 bend polynomial at its default lowerFan=0.
        const top=h.dir>0,len=h.length*length
        const y1=h.dir*(h.pitch-blink*(top?.84:.02)-h.dip*(1-blink))
        const y2=h.dir*h.curl*(1+(c.lashCurl??0))*(top?1-.36*(1-blink):1)
        const ax=h.x1*cos-y1*sin,ay=h.x1*sin+y1*cos
        const bx=h.x2*cos-y2*sin,by=h.x2*sin+y2*cos
        // The soft edge rolls down as the upper lid stretches. Reorient
        // just the emerging part, leaving its anchor fixed in the skin.
        const roll=h.roll*(top?smooth(.05,.69,blink)+.39*turn:smooth(.55,1,blink))*Math.min(1,len*.32)
        const swing=follow*(top?(gaze<0?.17:.115):.065)*(.28+.72*h.stretch)
        const cs=Math.cos(swing),sn=Math.sin(swing)
        for(let j=0;j<=steps;j++){
          const t=j/steps
          const r=clamp(t/.36),drop=roll*r*r*(3-2*r),slope=roll*6*r*(1-r)/(.36*len)
          // Rotate the derivative too, for projected width and glints.
          const v=len*t*(y1+t*y2)-drop,d=len*t*(1.15-.38*t)
          const dy=y1+2*t*y2-slope,dz=1.15-.76*t
          const offset=drop-(v*(cs-1)+d*sn)
          const tangent=slope-(dy*(cs-1)+dz*sn)
          positions[k]=positions[k+3]=x+len*t*(ax+t*bx)+offset*sin
          positions[k+1]=positions[k+4]=y+len*t*(ay+t*by)-offset*cos
          positions[k+2]=positions[k+5]=z+(d*cs-v*sn)
          directions[k]=directions[k+3]=ax+2*t*bx+tangent*sin
          directions[k+1]=directions[k+4]=ay+2*t*by-tangent*cos
          directions[k+2]=directions[k+5]=dz*cs-dy*sn
          k+=6
        }
      }
    }
    geo.attributes.position.needsUpdate=geo.attributes.normal.needsUpdate=true
    shadow?.update(p,positions,strands,uniforms.sunlight.value,density,c.subject==='cyclops')
  }
  return {binding:{geometry:geo,material,onBeforeRender},update,hideShadow:()=>shadow?.hide()}
}

// Two orthographic light charts, in millimetres relative to the apices.
// Accumulate optical thickness along the moving curves. Their extent is
// independent of the viewing camera, resolution and framing.
const width=288,height=160,scale=7
function deposit(map,offset,x,y,radius,area){
  const inv=1/(radius*radius)
  // Normalized radial density 3/pi * (1-r²)², integrated over a unit disk.
  const opacity=area*(3/Math.PI)*inv
  const left=Math.max(0,Math.ceil(x-radius)),right=Math.min(width-1,Math.floor(x+radius))
  const start=Math.max(0,Math.ceil(y-radius)),end=Math.min(height-1,Math.floor(y+radius))
  for(let j=start;j<=end;j++){
    const row=offset+j*width,h=1-(j-y)*(j-y)*inv
    for(let i=left;i<=right;i++){
      const fall=h-(i-x)*(i-x)*inv
      if(fall>0)map[row+i]+=opacity*fall*fall
    }
  }
}

// The receiving triangles are the actual sphere and a strip of the
// moving lower lid. A depth test hides the scleral shadow at closure.
const shadowVertex=`
  uniform vec4 sphereA;
  uniform vec4 sphereB;
  uniform vec2 closed;
  attribute vec2 contact;
  varying vec2 uvLight;
  varying float weight;
  void main(){
    vec4 sphere=contact.x<.5?sphereA:sphereB;
    vec3 local=position-sphere.xyz;
    weight=contact.y*mix(closed.x,closed.y,contact.x);
    #ifdef GLOBE_RECEIVER
      local=position*sphere.w;
      weight=smoothstep(.04,.31,position.z);
    #endif
    // Project on the tangent chart of the orbit. The actual sphere
    // and lid triangles still occlude it in three dimensions.
    vec2 beam=local.xy;
    weight*=1.-smoothstep(.88,1.,max(abs(beam.x)*${2*scale/width},abs(beam.y)*${2*scale/height}));
    uvLight=vec2(.5,.25+.5*contact.x)+beam*vec2(${scale/width},${scale/(height*2)});
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const shadowFragment=`
  varying vec2 uvLight;
  varying float weight;
  uniform sampler2D attenuation;
  void main(){
    float depth=texture2D(attenuation,uvLight).r;
    gl_FragColor=sRGBTransferEOTF(vec4(.039,.015,.006,weight*depth));
    #include <colorspace_fragment>
  }
`

function lashShadow(T,mesh,rest,tri,eyes){
  const group=new T.Group()
  group.name='Pénombre des cils'
  mesh.add(group)
  const optical=new Float32Array(2*width*height)
  const map=new T.DataTexture(new Uint8Array(optical.length),width,height*2,T.RedFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  const uniforms={sphereA:{value:new T.Vector4()},sphereB:{value:new T.Vector4()},
    closed:{value:new T.Vector2()},shift:{value:new T.Vector2()},attenuation:{value:map}}
  function receiver(geo,globe){
    const mat=new T.ShaderMaterial({vertexShader:shadowVertex,fragmentShader:shadowFragment,
      uniforms,defines:globe?{GLOBE_RECEIVER:1}:{},transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-.12,polygonOffsetUnits:-2,toneMapped:false})
    const patch=new T.Mesh(geo,mat)
    patch.frustumCulled=false
    patch.renderOrder=-1
    group.add(patch)
    return patch
  }
  const globes=eyes.map(({lines},index)=>{
    if(!lines.mesh)return null
    // Reuse the sphere's buffers, including its exact rasterized depth.
    const source=lines.mesh.geometry,geo=new T.BufferGeometry()
    geo.setIndex(source.index)
    geo.setAttribute('position',source.attributes.position)
    geo.setAttribute('contact',new T.BufferAttribute(new Float32Array(source.attributes.position.count*2).fill(index),2))
    return receiver(geo,true)
  })
  const ids=[],lookup=new Map(),contacts=[],indices=[]
  function add(id){
    if(!lookup.has(id)){
      const x=rest[id*3],side=x>0?0:1
      const below=margin(rest,eyes[side].lines.lower,x)-rest[id*3+1]
      lookup.set(id,ids.length)
      ids.push(3*id)
      contacts.push(side,.73*smooth(.02,.85,below)*(1-smooth(2,5,below)))
    }
    return lookup.get(id)
  }
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i],x=Math.abs(rest[3*a]),y=rest[3*a+1]
    if(x<8||x>48||y>2||y< -15||rest[3*a+2]<-5)continue
    indices.push(add(a),add(tri[i+1]),add(tri[i+2]))
  }
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(3*ids.length),3)
  geo.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
  geo.setAttribute('contact',new T.BufferAttribute(new Float32Array(contacts),2))
  geo.setIndex(indices)
  const lid=receiver(geo,false)
  const inverse=new T.Quaternion(),light=new T.Vector3()
  function update(p,positions,strands,sun,density,single){
    light.copy(sun)
    const head=mesh.parent?.parent
    if(head)light.applyQuaternion(inverse.copy(head.quaternion).invert())
    group.visible=!single&&light.z>0
    if(!group.visible)return
    const shift=uniforms.shift.value.set(light.x,light.y).divideScalar(Math.max(.52,light.z))
    // Integrate the area of the light-facing ribbons used in 5.15. A
    // shaft nearly parallel to a ribbon edge covers very little of it.
    const nx=light.y+.13,ny=.01-light.x
    const norm=Math.hypot(nx,ny)
    const sideX=norm>1e-6?nx/norm:1,sideY=norm>1e-6?ny/norm:0
    const strength=.26*smooth(0,.35,light.z)*density
    const bank=positions.length/12
    optical.fill(0)
    for(let side=0;side<2;side++){
      const {lines:{center,radius},blink}=eyes[side]
      const globe=globes[side]
      if(globe){
        globe.position.fromArray(center)
        globe.scale.setScalar(radius)
      }
      const [cx,cy,cz]=center
      const sphere=side?uniforms.sphereB:uniforms.sphereA
      sphere.value.set(cx,cy,cz,radius)
      uniforms.closed.value.setComponent(side,smooth(.52,.98,blink))
      const offset=side*width*height
      for(let root=bank*side;root<bank*(side+1);root+=steps+1){
        const k=6*root,z0=positions[k+2]
        let x=width*.5-.5+scale*(positions[k]-cx-.94*shift.x)
        let y=height*.5-.5+scale*(positions[k+1]-cy-.94*shift.y)
        for(let j=1;j<=steps;j++){
          const b=k+6*j,z=positions[b+2]
          const x1=width*.5-.5+scale*(positions[b]-cx-(z-z0+.94)*shift.x)
          const y1=height*.5-.5+scale*(positions[b+1]-cy-(z-z0+.94)*shift.y)
          const dx=x1-x,dy=y1-y,d=Math.sqrt(dx*dx+dy*dy)
          const diameter=.5*(strands[8*(root+j)+2]+strands[8*(root+j)-6])
          const blur=scale*(.18+.095*(z-z0)+.5*diameter)
          const samples=Math.max(1,Math.min(32,Math.ceil(1.7*d/blur)))
          const projected=Math.abs(dx*sideY-dy*sideX)
          const area=strength*scale*diameter*projected*smooth(0,.44,(j-.5)/steps)/samples
          for(let n=0;n<samples;n++){
            const t=(n+.5)/samples
            deposit(optical,offset,x+t*dx,y+t*dy,blur,area)
          }
          x=x1;y=y1
        }
      }
    }
    const pixels=map.image.data
    // Bounded approximation of 1-exp(-depth), even for high density.
    for(let i=0;i<optical.length;i++){
      const depth=optical[i]
      pixels[i]=255.5-255/(1+depth*(1+.5*depth))
    }
    map.needsUpdate=true
    lid.visible=uniforms.closed.value.lengthSq()>0
    if(lid.visible){
      for(let i=0;i<ids.length;i++){
        const j=ids[i]
        pos.setXYZ(i,p[j],p[j+1],p[j+2])
      }
      pos.needsUpdate=true
    }
  }
  return {update,hide(){group.visible=false}}
}
