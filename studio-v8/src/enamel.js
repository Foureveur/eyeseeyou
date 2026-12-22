import {oralBorder} from './lining.js'

// Nondestructive look development for Nova. Project the live lip seam
// across both rows of teeth rather than using a symmetric y = f(x²) slit.
// Each sample stores upper YZ then lower YZ. Units are scene millimetres.
const columns=25
const step=2
export function sampleOpening(ring,skin,out){
  const n=ring.length
  const centre=skin[3*ring[0]]
  for(let i=0;i<columns;i++){
    const dx=(i-12)*step,s=dx<0?-1:1
    // Follow each bank from its central seam to the first intersection.
    // The lip folds back on itself at the commissure, beyond sample 52.
    for(let b=0;b<2;b++){
      const origin=b?n/2:0
      const dir=b?-s:s,end=b?n/2-52:52
      let a=3*ring[origin],t=a,f=0
      for(let j=1;j<=end;j++){
        t=3*ring[(origin+j*dir+n)%n]
        if((skin[t]-centre-dx)*s>=0){
          f=Math.min(1,Math.max(0,((centre+dx-skin[a])*s)/Math.max(.0001,(skin[t]-skin[a])*s)))
          break
        }
        a=t
      }
      out[i*4+2*b]=skin[a+1]+f*(skin[t+1]-skin[a+1])
      out[i*4+2*b+1]=skin[a+2]+f*(skin[t+2]-skin[a+2])
    }
  }
  return centre
}

export function createEnamelStudy(T,tri,shared){
  const ring=oralBorder(tri)
  const aperture=new Float32Array(columns*4)
  const uniforms={...shared,edgeSamples:{value:aperture},dentalCentre:{value:0},dentalKey:{value:new T.Vector3()}}
  const material=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      attribute vec3 crown;
      varying vec3 pos,N,V,local;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        pos=position;
        N=normalMatrix*normal;
        V=-mv.xyz;
        local=crown;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 pos,N,V,local;
      uniform float opening,dentalCentre;
      uniform vec3 lipEdges,dentalKey;
      uniform vec4 edgeSamples[25];
      vec4 banks(float x){
        float u=clamp(x*.5+12.,0.,24.);
        int i=int(min(23.,floor(u)));
        return mix(edgeSamples[i],edgeSamples[i+1],u-float(i));
      }
      void main(){
        vec3 n=normalize(N),v=normalize(V);
        vec3 key=normalize(mat3(viewMatrix)*dentalKey);
        float x=pos.x-dentalCentre;
        vec4 edges=banks(x);
        float gap=max(0.,edges.x-edges.z);
        float depth=max(0.,edges.y-pos.z);
        float loft=max(0.,edges.w-pos.z);
        // Approximate solid angle subtended by the two lips. A crown
        // close to the rim receives a tighter penumbra than the canines.
        float above=edges.x-pos.y;
        float below=pos.y-edges.z;
        float sky=atan(above,1.3+depth);
        float floorAngle=atan(below,1.2+loft);
        float aperture=clamp((sky+floorAngle)*.48,0.,1.);
        vec4 projected=banks(x+depth*dentalKey.x);
        float shade=smoothstep(-1.3-depth*.36,2.5+depth*.56,
            projected.x-pos.y-dentalKey.y*depth);
        float openingFactor=smoothstep(0.,9.,gap);
        float light=mix(.13+.87*openingFactor,.075+.925*aperture,lipEdges.z);
        float arch=1.-smoothstep(15.6,26.8,abs(x));
        float depthFade=1.-smoothstep(2.,11.,depth);
        // Keep a dark corridor in front of the cheek. The cavity must read
        // as a recess even where the side crown points toward the viewer.
        light*=.018+.982*arch*(.7+.3*depthFade);
        float contact=smoothstep(-1.35,3.8,above-.26*depth);
        light*=mix(1.,.42+.58*contact,lipEdges.z);
        // Height relative to the biting edge travels with the atlas tooth,
        // even on jaw rotation. The thin edge takes a cooler reflected tint.
        float cervical=smoothstep(.35,7.7,local.x);
        float incisal=1.-smoothstep(.0,1.5,local.x);
        vec3 body=mix(vec3(.85,.79,.71),vec3(.74,.62,.51),cervical);
        body=mix(body,vec3(.52,.56,.56),.73*incisal);
        float scatter=.59+.41*max(0.,dot(n,key));
        float crown=(.36+.64*pow(max(dot(n,v),.0),.72));
        float diffuse=scatter*crown*(.7+.30*shade);
        vec3 warm=vec3(.067,.029,.017)*(1.-shade);
        float sheen=max(0.,dot(n,normalize(key+v)));
        float glint=.08*pow(sheen,33.)+.19*pow(sheen,156.);
        // Broad frontal source reflected as a low horizontal glint,
        // varying with the local curvature and each individual crown.
        float strip=dot(n,normalize(vec3(-.085,.025,.995)+v));
        glint+=.13*pow(max(0.,strip),206.)*smoothstep(.2,1.8,local.x);
        vec3 bounce=vec3(.01,.0022,.0014)+vec3(.021,.0046,.0023)*aperture*(1.-arch);
        float softbox=dot(n,normalize(vec3(.25,.34,.92)+v));
        glint+=.26*pow(max(0.,softbox),428.);
        float enamel=1.+.014*sin(pos.y*12.+sin(pos.x*1.31))+.009*cos(pos.x*4.+pos.z*2.);
        vec3 colour=(body*diffuse*enamel+warm+glint*(.38+.62*shade))*light;
        colour*=local.z*(.36+.64*local.y)*(.74+.26*min(1.,opening));
        gl_FragColor=vec4(colour+bounce,1.);
        #include <colorspace_fragment>
      }`
  })
  function update(c,skin,groups){
    uniforms.dentalCentre.value=sampleOpening(ring,skin,aperture)
    const a=(c.azimuth??-33)*Math.PI/180
    uniforms.dentalKey.value.set(Math.sin(a),.775,Math.cos(a)).normalize()
    for(const g of groups){
      if(g.layer!=='teeth'||g.mesh.geometry.hasAttribute('crown'))continue
      const upper=g.mesh.name.startsWith('Upper'),sign=upper?1:-1
      const p=g.base,attr=new Float32Array(p.length)
      let tip=Infinity
      for(let i=1;i<p.length;i+=3)tip=Math.min(tip,sign*p[i])
      const cool=g.mesh.name.includes('medial')?1:g.mesh.name.includes('lateral')?.94:.87
      for(let i=0;i<p.length;i+=3){
        attr[i]=sign*p[i+1]-tip
        attr[i+1]=upper?1:0
        attr[i+2]=cool
      }
      g.mesh.geometry.setAttribute('crown',new T.BufferAttribute(attr,3))
    }
    return material
  }
  return update
}
