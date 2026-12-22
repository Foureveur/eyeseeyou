// A tile of differentiable, elliptical depressions. R/G store signed
// slopes, B the recessed area and A the raised shoulder of the opening.
// All dimensions are artistic controls in the model's millimetre space.
export const tileSize=512, tileWidth=21.7

export function poreField(seed=0xfada006){
  const n=tileSize, count=n*n, mask=n-1
  const idx=(x,y)=>(y&mask)*n+(x&mask)
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const height=new Float32Array(count)
  const samples=new Uint8Array(4*count)
  const blocked=new Uint8Array(count)
  // Vary spacing and depth independently. Bin centres cannot fall on a
  // nearby pore, including across the periodic boundary.
  for(let i=0;i<3200;i++){
    const x=random()*n,y=random()*n,ix=Math.floor(x),iy=Math.floor(y)
    if(blocked[idx(ix,iy)])continue
    const radius=1.5+3.1*random()**1.6
    const elongation=.78+.62*random(),a=random()*Math.PI
    const co=Math.cos(a),si=Math.sin(a)
    const amplitude=(.21+1.06*random())*radius
    const tilt=(random()-.5)*.8,lip=.08+.2*random()
    const spread=Math.ceil(radius*3.1)
    for(let v=iy-spread;v<=iy+spread;v++)for(let u=ix-spread;u<=ix+spread;u++){
      const dx=u-x,dy=v-y,k=idx(u,v)
      if(dx*dx+dy*dy<(radius+4.4)**2)blocked[k]=1
      const t=(dx*co+dy*si)/radius,b=(dy*co-dx*si)/(radius*elongation)
      const r2=t*t+b*b
      if(r2>5.8)continue
      const r=Math.sqrt(r2)
      const pit=Math.exp(-1.85*r2)
      const edge=Math.exp(-5.4*(r-1.11)**2)
      height[k]+=amplitude*(-pit+lip*edge*(1+tilt*t))
      samples[4*k+2]=Math.min(255,samples[4*k+2]+235*pit*amplitude/radius)
      samples[4*k+3]=Math.min(255,samples[4*k+3]+167*edge*amplitude/radius)
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=idx(x,y)*4
    samples[i]=Math.round(128+118*Math.tanh(.5*(height[idx(x+1,y)]-height[idx(x-1,y)])))
    samples[i+1]=Math.round(128+118*Math.tanh(.5*(height[idx(x,y+1)]-height[idx(x,y-1)])))
  }
  return samples
}

export function poreTexture(THREE){
  const map=new THREE.DataTexture(poreField(),tileSize,tileSize)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}
