// A single non-repeating field across Nova's neutral mouth, in model mm.
// The two banks have independent furrow trees. Resolution is 46.9 µm.
// R/G store material derivatives of relief, B recess, A local variation.
const width=1024,height=512,step=48/width
export function furrowField(seed=0xd35a879){
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const grooves=new Float32Array(width*height)
  const relief=new Float32Array(width*height)
  const data=new Uint8Array(4*width*height)
  function track(x,y,length,lean,radius,depth,fork){
    const n=Math.ceil(Math.abs(length)/step)
    let bend=0
    const branch=Math.floor(n*(.19+.45*random()))
    for(let i=0;i<n;i++){
      const t=i/n,v=y+t*length
      bend=.91*bend+.094*(random()-.5)
      x+=step*(lean+bend)
      const u=x/step+width*.5,w=v/step+height*.5
      const strength=depth*Math.min(1,6*t,4*(1-t))
      const r=radius*(.65+.35*Math.sin(3.14*t))/step
      const j=Math.round(w),size=Math.ceil(2.6*r)
      if(j<1||j>=height-1||u<size||u>=width-size)continue
      for(let k=Math.floor(u)-size;k<=Math.floor(u)+size;k++){
        const d=(k-u)/r,idx=k+width*j
        const trough=strength*Math.exp(-d*d)
        grooves[idx]+=trough
        relief[idx]+=.17*strength*Math.exp(-.21*d*d)-trough
      }
      if(fork&&i===branch)track(x,v,length*(.26+.4*random()),lean+(random()>.5?1:-1)*(.18+.45*random()),radius*.6,depth*.53,false)
    }
  }
  for(const sign of [-1,1]){
    for(let j=0;j<390;j++){
      const x=(random()-.5)*43
      const major=j<73
      const y=sign*(major?-.55+random()*3:random()*8.5)
      const tilt=(sign>0?-.44:.36)*x/19+(random()-.5)*(major?.38:1.55)
      const length=sign*(major?2.2+random()*5:.5+random()*2.9)
      track(x,y,length,tilt,major?.055+.112*random():.038+.034*random(),major?.27+.68*random():.06+.23*random(),major&&random()>.3)
    }
  }
  for(let i=0;i<relief.length;i++)relief[i]+=.043*(random()-.5)
  for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
    const k=j*width+i
    data[k*4]=128+Math.round(123*Math.tanh(1.38*(relief[k+1]-relief[k-1])))
    data[k*4+1]=128+Math.round(123*Math.tanh(1.38*(relief[k+width]-relief[k-width])))
    data[k*4+2]=Math.min(255,215*grooves[k])
    data[k*4+3]=255*random()
  }
  return data
}

export function furrowTexture(THREE){
  const tex=new THREE.DataTexture(furrowField(),width,height)
  tex.generateMipmaps=true
  tex.minFilter=THREE.LinearMipmapLinearFilter
  tex.magFilter=THREE.LinearFilter
  tex.anisotropy=4
  tex.needsUpdate=true
  return tex
}

export const vermilionGLSL=`
uniform sampler2D lipField;
uniform float lipStudy,lipTension;
float lipBell(float x){return exp(-x*x);}
`

// Measured from the neutral Nova mesh, not inferred from screen space.
// Both banks transport these coordinates even when the mouth opens.
export const boundaryGLSL=`
  float lipAxis=pos0.y+59.52-.58*lipBell((p.x-8.6)/5.5)+.37*smoothstep(15.,21.,p.x);
  float cupidBorder=5.93+(1.04-.21*lipTension)*lipBell((p.x-5.0)/3.45)-.2*lipBell(p.x/2.3)
      -5.76*pow(min(1.,p.x/21.6),2.65);
  float lowerBorder=8.64-8.58*pow(min(1.,p.x/21.5),2.43);
  lowerBorder+=lipTension*(1.34+.87*lipBell(p.x/3.6)+.58*lipBell((p.x-9.)/3.4)-3.*smoothstep(6.6,20.,p.x));
  cupidBorder-=lipTension*(1.01+1.06*lipBell((p.x-10.)/6.5));
  float transition=min(cupidBorder-lipAxis,lowerBorder+lipAxis);
  float coverage=smoothstep(12.,17.,p.z)*(1.-smoothstep(19.6,22.2,p.x));
  float core=coverage*smoothstep(-1.36,.71,transition);
  lip=mix(lip,core,lipStudy);
`

export const paintGLSL=`
  float topBank=smoothstep(-.86,.86,lipAxis-.84*normal0.y);
  float inside=1.-smoothstep(.0,4.65,abs(lipAxis));
  float pigmentNoise=clamp(2.6*highPass.r+.29*(albedo.r-.9)+.092*sin(1.56*pos0.x+.62*pos0.y)+.11*sin(.63*pos0.x-.82*pos0.y),-.5,.5);
  float border=transition+.83*pigmentNoise;
  float rollOff=(1.-topBank)*.8+.44*smoothstep(9.,19.,p.x);
  border/=1.+rollOff;
  float bloom=coverage*lipBell((border+.34)/.51)*(1.-smoothstep(12.,20.,p.x));
  float vermilion=coverage*(.29*smoothstep(-.8,1.,border)+.71*smoothstep(-2.6,2.84,border));
  float study=vermilion*lipStudy*(1.-.23*smoothstep(14.,22.,p.x));
  float seamMask=study*inside;
  float exposed=1.-smoothstep(.24,.89,ao);
  float film=study*exposed*(.27+.73*inside)*clamp(lipGloss*1.70,0.,1.4);
  // Project tangentially towards the wet return without a seam on the overlap.
  float curve=pos0.z+.024*p.x*p.x-29.1;
  vec2 lipUV=vec2(pos0.x,lipAxis+.41*curve*topBank);
  vec4 furrow=texture2D(lipField,lipUV/vec2(48.,24.)+.5);
  float microDepth=study*lipTexture*1.37*exposed*(1.-.29*inside);
  float pits=furrow.b*microDepth;
  vec3 tint=mix(vec3(1.27,.68,.95),vec3(1.19,.67,.84),topBank);
  tint*=mix(vec3(1.),vec3(.985,.84,.91),inside);
  tint+=vec3(.19,.123,.16)*pigmentNoise;
  // Stretched, drier lateral tissue loses saturation towards the cheek.
  tint=mix(tint,vec3(1.,.88,.89),lipTension*(.12+.17*smoothstep(8.,18.,p.x))*(1.-.6*inside));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.83,.45,.54),lip*(1.-lipStudy));
  diffuseColor.rgb*=mix(vec3(1.),tint,study)*(1.-.40*pits);
  diffuseColor.rgb+=diffuseColor.rgb*bloom*lipStudy*vec3(.045,.056,.04);
  // Return some transmitted light at the wet edge during separation.
  diffuseColor.rgb+=seamMask*lipBounce*ao*vec3(.036,.0048,.0055);
`
export const roughnessGLSL=`
  float satin=.363+.041*lipTension+.04*topBank- .109*film+.033*pigmentNoise+.14*(furrow.a-.5);
  roughnessFactor=mix(roughnessFactor,clamp(satin+.18*pits,.25,.58),study);
`
export const normalGLSL=`
  vec2 labSlope=(furrow.rg-vec2(128./255.))*microDepth;
  vec3 crease=(dot(dFdx(lipUV),labSlope)*sx+dot(dFdy(lipUV),labSlope)*sy)/det;
  if(study>0.)normal=normalize(normal-1.19*crease/(1.+length(crease)));
`
