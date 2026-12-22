import {createLining} from './lining.js'
import {createGingiva,gumPitch} from './gingiva.js'
import {createTongue} from './tongue.js'
import {upperEdge} from './mouth.js'
import {jawPose} from './jaw.js'

// Both materials share the aperture and key light. Attach small-scale
// relief to the dental bands and dorsum, never to the screen.
function tissue(T,tongue,shared){
  return new T.ShaderMaterial({
    uniforms:shared,
    defines:{DORSUM:tongue?1:0},
    vertexShader:`
      #include <clipping_planes_pars_vertex>
      varying vec3 pos,N,V;
      varying vec2 coord;
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        N=normalMatrix*normal;
        V=-mvPosition.xyz;
        coord=uv;
        pos=position;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`
      #include <clipping_planes_pars_fragment>
      uniform float aperture,wet,exposed,indirect,lipDepth;
      uniform vec3 key;
      varying vec3 pos,N,V;
      varying vec2 coord;
      float hash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float cell(vec2 p){
        vec2 i=floor(p),d=fract(p);
        d=d*d*(3.-2.*d);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),d.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),d.x),d.y);
      }
      void main(){
        #include <clipping_planes_fragment>
        vec3 n=normalize(N),v=normalize(V);
        vec3 light=normalize(mat3(viewMatrix)*key);
        vec2 mm=coord*vec2(36.,55.);
        float low=cell(mm*.53);
        float micro=cell(mm*4.6+low);
        float glisten=smoothstep(.43,.92,micro);
        float filterWidth=length(fwidth(mm));
        float resolved=1.-smoothstep(.15,.55,filterWidth);
        #if DORSUM == 1
          float crest=exp(-pow(abs((coord.x-.5)*16.),2.));
          vec3 albedo=mix(vec3(.26,.044,.058),vec3(.46,.104,.105),.4*low+.48*micro);
          albedo*=1.-.19*crest;
          float relief=.045*micro+.032*low;
        #else
          // Fine stipple on attached gingiva, smooth humid free margin.
          vec2 gum=vec2(coord.x*125.,coord.y*8.);
          float patchTone=cell(gum*.71);
          float detail=cell(gum*5.7+patchTone);
          float edge=1.-smoothstep(.01,.19,coord.y);
          vec3 albedo=mix(vec3(.60,.198,.187),vec3(.31,.052,.065),smoothstep(.19,.89,coord.y));
          float root=cos(6.2831853*(coord.x*${gumPitch.scale}-${gumPitch.start}));
          float rootCover=smoothstep(.03,.38,coord.y)*(1.-smoothstep(.66,1.,coord.y));
          albedo*=.82+.24*patchTone+.11*detail+.046*root*rootCover;
          albedo+=vec3(.028,.014,.016)*edge;
          float relief=(.042*detail+.035*patchTone)*(1.-.70*edge);
        #endif
        vec3 du=dFdx(-V),dv=dFdy(-V);
        vec3 r1=cross(dv,n),r2=cross(n,du);
        float det=dot(du,r1);
        vec3 grad=(dFdx(relief)*r1+dFdy(relief)*r2)*sign(det)/max(1e-5,abs(det));
        n=normalize(n-resolved*grad);
        float diffuse=.20+.8*max(0.,(dot(n,light)+.3)/1.3);
        float spec=pow(max(0.,dot(n,normalize(light+v))),48.);
        float front=1.-smoothstep(4.,20.,abs(pos.x));
        float reach=smoothstep(-32.,11.,pos.z);
        float air=front*reach*(.03+.40*aperture)*indirect;
        #if DORSUM == 1
          // Occlusion by the floor of the mouth rests in head space.
          // Preserve the diffuse return on top when turning the camera.
          float dorsal=dot(n,viewMatrix[1].xyz);
          float archLight=1.-smoothstep(4.,12.,abs(pos.x));
          air*=(.04+.72*smoothstep(-.36,.74,dorsal))*(.38+.62*archLight);
          air*=.32+.68*smoothstep(.0,.24,coord.y);
          air=mix(air,.97,smoothstep(lipDepth-9.,lipDepth+5.,pos.z));
        #else
          air+=indirect*.083*aperture*reach;
          air*=.54+.34*edge;
          spec*=.59+1.03*edge;
        #endif
        float energy=mix(air,1.,exposed);
        vec3 colour=(albedo*diffuse+wet*(.21+.15*glisten)*spec)*energy;
        colour+=vec3(.004,.001,.0008);
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`
  })
}

export function createOral(T,groups,tri,rest){
  const root=new T.Group()
  root.name='Cavité buccale'
  const uniforms={lipDepth:{value:26},key:{value:new T.Vector3()},wet:{value:0},exposed:{value:0},aperture:{value:0},indirect:{value:1}}
  const gumMaterial=tissue(T,false,uniforms),tongueMaterial=tissue(T,true,uniforms)
  const gums=createGingiva(T,groups,gumMaterial)
  const tongue=createTongue(T,tongueMaterial,groups)
  const lining=createLining(T,tri,rest)
  root.add(gums.upper,gums.lower,tongue.mesh,lining.mesh)
  let dirty=true,clipped=false
  function update(c,changed,light,clip,skinPositions){
    const skin=c.mode==='skin'||c.mode==='clay'
    const split=c.mode==='split'
    root.visible=c.subject!=='cyclops'&&(skin||split||c.mode==='oral'||c.mode==='muscle'||c.mode==='fat')
    dirty||=changed
    if(!root.visible)return
    if(split!==clipped){
      for(const mat of [gumMaterial,tongueMaterial]){
        mat.clippingPlanes=split?[clip]:null
        mat.needsUpdate=true
      }
      clipped=split
    }
    const j=jawPose(c)
    gums.update(c,dirty)
    tongue.update(c,dirty,skinPositions)
    dirty=false
    uniforms.lipDepth.value=c.tongueOut>0?(skinPositions?.[3*upperEdge+2]??26)+(c.mouthZ??0):1e3
    uniforms.aperture.value=Math.min(1,3.8*j.angle+.38*c.mouthOpen+.14*c.part)
    uniforms.exposed.value=skin?0:1
    uniforms.indirect.value=c.oralBounce
    uniforms.key.value.copy(light.position).normalize()
    uniforms.wet.value=c.oralWet
    lining.mesh.visible=skin
    if(skin)lining.update(skinPositions,c,j.angle)
  }
  return {root,update,gums,tongue,lining}
}
