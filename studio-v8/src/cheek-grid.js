// The grid is a material chart, sampled just once on the reference head.
// Each node follows a triangle, even as the character changes proportions.
// Reflected coordinates let both cheeks use the same constraint ordering.
const step=2, x0=9, y0=-74
export const nx=21,ny=29,half=nx*ny,count=2*half
const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export function cheekGrid(ref,tri){
  const anchors=new Int32Array(3*count),weights=new Float64Array(3*count)
  const front=new Float64Array(count).fill(-Infinity)
  const u=i=>(Math.abs(ref[i])-.5*(ref[i+2]-20)-x0)/step
  const v=i=>(ref[i+1]-y0)/step
  for(let f=0;f<tri.length;f+=3){
    const a=3*tri[f],b=3*tri[f+1],c=3*tri[f+2]
    if(ref[a+2]<-12||Math.abs(ref[a])>60||ref[a+1]>-9||ref[a+1]<-86)continue
    const l=u(a),m=v(a),x=u(b),y=v(b),h=u(c),k=v(c)
    const det=(x-l)*(k-m)-(h-l)*(y-m)
    if(Math.abs(det)<1e-8)continue
    const xMin=Math.max(0,Math.ceil(Math.min(l,x,h))),xMax=Math.min(nx-1,Math.floor(Math.max(l,x,h)))
    const yMin=Math.max(0,Math.ceil(Math.min(m,y,k))),yMax=Math.min(ny-1,Math.floor(Math.max(m,y,k)))
    for(let j=yMin;j<=yMax;j++)for(let i=xMin;i<=xMax;i++){
      const wb=((i-l)*(k-m)-(j-m)*(h-l))/det,wc=((j-m)*(x-l)-(i-l)*(y-m))/det,wa=1-wb-wc
      if(Math.min(wa,wb,wc)<-1e-6)continue
      const z=ref[a+2]*wa+ref[b+2]*wb+ref[c+2]*wc
      const n=(ref[a]<0?0:half)+i+nx*j
      if(z<=front[n])continue
      front[n]=z
      anchors.set([a,b,c],3*n);weights.set([wa,wb,wc],3*n)
    }
  }
  function sample(p,out){
    for(let i=0;i<out.length;i+=3){
      const a=anchors[i],b=anchors[i+1],c=anchors[i+2]
      const x=weights[i],y=weights[i+1],z=weights[i+2]
      out[i]=(i<3*half?-1:1)*(x*p[a]+y*p[b]+z*p[c])
      out[i+1]=x*p[a+1]+y*p[b+1]+z*p[c+1]
      out[i+2]=x*p[a+2]+y*p[b+2]+z*p[c+2]
    }
  }
  const points=new Float64Array(3*count)
  sample(ref,points)
  // Soft tissue stops at the alar rim and vermilion. Material on the
  // nasal and oral side is held more tightly than the mobile cheek fat.
  const mobility=new Float32Array(count),nose=new Float32Array(count),corner=new Float32Array(count)
  const protect=(x,y,z)=>smooth(14,18.5,x)*smooth(9,0,z-22)*smooth(-21,-28,y)*
      smooth(21.3,25.5,x+Math.max(0,Math.abs(y+59)-3)*.67)*smooth(-67,-54,y)
  const edges=[],cells=[],bend=[]
  const valid=i=>Number.isFinite(front[i])
  for(let n=0;n<count;n++){
    const i=n%nx,j=Math.floor(n%half/nx)
    const x=points[3*n],y=points[3*n+1],z=points[3*n+2]
    const edge=smooth(0,4,Math.min(i,j,nx-1-i,ny-1-j))
    mobility[n]=edge*protect(x,y,z)
    const t=smooth(-31,-57,y)
    // An attachment changes spring compliance, never the sign or size
    // of an offset. With a rigid translation every cell is stress free.
    const medial=smooth(2.4,-1.7,x-(16.8+9*t))
    nose[n]=medial*(1-t)
    corner[n]=medial*t
    if(i===nx-1||j===ny-1)continue
    const a=n,b=n+1,c=n+nx+1,d=n+nx
    if(!valid(a)||!valid(b)||!valid(c)||!valid(d))continue
    if(!(mobility[a]||mobility[b]||mobility[c]||mobility[d]))continue
    cells.push(a,b,c,d)
    edges.push(a,b,a,d,a,c,b,d)
    if(i>0&&valid(n-1))bend.push(n-1,n,n+1)
    if(j>0&&valid(n-nx))bend.push(n-nx,n,n+nx)
  }
  const indices=[],basis=[],visible=new Uint8Array(ref.length/3)
  for(const id of tri)visible[id]=1
  const kernel=t=>[(1-t)**3/6,(4-6*t*t+3*t**3)/6,(1+3*t+3*t*t-3*t**3)/6,t**3/6]
  for(let i=0;i<ref.length;i+=3){
    if(!visible[i/3])continue
    const x=u(i),y=v(i),z=ref[i+2]
    if(z< -6||x<1||x>=nx-2||y<1||y>=ny-2)continue
    const a=Math.floor(x),b=Math.floor(y),f=x-a,g=y-b
    // The lip return and nasal walls can project onto the same square.
    // Only the forward shell is mechanically bound to this patch.
    const n=(ref[i]<0?0:half)+a+b*nx
    const height=(1-g)*((1-f)*front[n]+f*front[n+1])+g*((1-f)*front[n+nx]+f*front[n+nx+1])
    if(!Number.isFinite(height))continue
    // The lateral border crosses a broad plane of the cheek. Spread its
    // release over several grid columns to avoid a vertical ridge there.
    const fade=smooth(2,9,nx-1-x)*smooth(1,3,Math.min(x,y,ny-1-y))
    const safe=protect(Math.abs(ref[i]),ref[i+1],z)*fade*smooth(2.5,.65,height-z)
    if(!safe)continue
    const bx=kernel(x-a),by=kernel(y-b)
    indices.push(i,(ref[i]<0?0:half)+a-1+(b-1)*nx)
    for(const wy of by)for(const wx of bx)basis.push(wx*wy*safe)
  }
  const ids=new Uint32Array(indices),B=new Float32Array(basis)
  function transfer(p,offset,strain,map,slip,slipMap){
    for(let m=0,k=0;m<ids.length;m+=2){
      const i=ids[m],first=ids[m+1]
      const boundary=smooth(-17,-23,p[i+1])
      let dx=0,dy=0,dz=0,r=0,s=0
      for(let j=first;j<first+4*nx;j+=nx)for(let l=j;l<j+4;l++){
        const w=B[k++]*boundary
        dx+=w*offset[l*3];dy+=w*offset[l*3+1];dz+=w*offset[l*3+2]
        r+=w*strain[l];s+=w*slip[l]
      }
      p[i]+=(first<half?-dx:dx);p[i+1]+=dy;p[i+2]+=dz
      map[i/3]=r;slipMap[i/3]=s
    }
  }
  return {sample,transfer,mobility,nose,corner,
    edges:new Uint16Array(edges),cells:new Uint16Array(cells),bend:new Uint16Array(bend)}
}
