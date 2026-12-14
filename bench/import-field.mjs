// Equivalent of the two depth channels in scripts/build-skull.py.
// Input is already registered in the orbital coordinate frame, in mm.
const width=273,height=161,cells=width*height
const radius=19,sigma=4.8
const kernel=Float64Array.from({length:2*radius+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2))
const sum=kernel.reduce((a,b)=>a+b)
for(let i=0;i<kernel.length;i++)kernel[i]/=sum

// scipy.ndimage default boundary extension repeats the edge sample.
function reflectedIndices(size){
  return Uint16Array.from({length:size+2*radius},(_,i)=>{
    const x=i-radius
    return x<0?-1-x:x>=size?2*size-x-1:x
  })
}
const cols=reflectedIndices(width),rows=reflectedIndices(height)

function cushion(z){
  const a=new Float64Array(cells),b=new Float64Array(cells)
  // 5 × 5 max filter, then floor the attachment surface at −16 mm.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let high=-16
    for(let i=-2;i<=2;i++)high=Math.max(high,z[y*width+cols[x+radius+i]])
    a[y*width+x]=high
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let high=-16
    for(let i=-2;i<=2;i++)high=Math.max(high,a[rows[y+radius+i]*width+x])
    b[y*width+x]=high
  }
  // Separable Gaussian, sigma 4.8 half-mm samples. Only even result
  // rows and columns survive the final 1 mm sampling.
  for(let y=0;y<height;y+=2)for(let x=0;x<width;x++){
    let value=0
    for(let k=0;k<kernel.length;k++)value+=b[rows[y+k]*width+x]*kernel[k]
    a[y*width+x]=value
  }
  for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){
    let value=0
    for(let k=0;k<kernel.length;k++)value+=a[y*width+cols[x+k]]*kernel[k]
    b[y*width+x]=value
  }
  return b
}

// np.rint rounds exact ties to the nearest even integer.
function encode(z){
  const v=z*128,n=Math.floor(v)
  const rounded=v-n===.5?n+(n&1):Math.round(v)
  if(!(rounded>=-32768&&rounded<=32767))throw Error('Profondeur hors limites. Vérifie le calage et les unités du crâne.')
  return rounded
}

export function projectField(positions,indices,jawStart=indices.length){
  if(positions.length%3||!Number.isInteger(jawStart)||jawStart<0||jawStart>indices.length||jawStart%3)
    throw Error('Maillage ou séparation de la mandibule incorrecte.')
  // Bound both the triangle loop and raster work after clipping. Repeated
  // full-window faces can otherwise be far more expensive than a CT mesh.
  let budget=24_000_000
  if(jawStart>3_000_000)throw Error('Le maillage dépasse un million de triangles.')
  const z=new Float64Array(cells).fill(-54),p=positions
  for(let k=0;k<jawStart;k+=3){
    const a=3*indices[k],b=3*indices[k+1],c=3*indices[k+2]
    const x0=p[a],x1=p[b],x2=p[c]
    const y0=p[a+1],y1=p[b+1],y2=p[c+1]
    const z0=p[a+2],z1=p[b+2],z2=p[c+2]
    if(!Number.isFinite(x0+x1+x2+y0+y1+y2+z0+z1+z2))throw Error('Face ou sommet de crâne incorrect.')
    const ymin=Math.min(y0,y1,y2),ymax=Math.max(y0,y1,y2)
    if(ymin>=40||ymax<=-40||Math.max(z0,z1,z2)<=-54)continue
    const ax=(x0+68)*2,ay=(y0+40)*2,bx=(x1+68)*2,by=(y1+40)*2,cx=(x2+68)*2,cy=(y2+40)*2
    const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),r=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)))
    const low=Math.max(0,Math.ceil((ymin+40)*2)),high=Math.min(height-1,Math.floor((ymax+40)*2))
    if(l>r||low>high)continue
    const dx=bx-ax,dy=by-ay,dz=z1-z0,ex=cx-ax,ey=cy-ay,ez=z2-z0
    const det=dx*ey-dy*ex
    if(Math.abs(det)<=1e-10)continue
    budget-=(r-l+1)*(high-low+1)
    if(budget<0)throw Error('Trop de grandes faces superposées. Vérifie l’échelle ou simplifie le maillage.')
    for(let y=low;y<=high;y++){
      const v=y-ay
      for(let x=l;x<=r;x++){
        const u=x-ax,s=(u*ey-v*ex)/det,t=(v*dx-u*dy)/det
        if(s>=-1e-6&&t>=-1e-6&&s+t<=1.000001){
          const i=y*width+x
          z[i]=Math.max(z[i],z0+s*dz+t*ez)
        }
      }
    }
  }
  const broad=cushion(z),field=new Int16Array(137*81*2)
  let d=0
  for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){
    const i=y*width+x
    field[d++]=encode(z[i])
    field[d++]=encode(broad[i])
  }
  return field
}
