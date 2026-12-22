// A single aperture, a continuous lip and a closed rounded back. Only the
// moving eyelid rings are sampled from the facial rig, never the facial planes.
export const podDefaults={subject:'face',podWidth:28,podHeight:23,podDepth:21,podFold:.26,podSurface:'tissue'}

const lerp=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.max(0,Math.min(1,t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const cat=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
const bell=x=>Math.exp(-x*x)

// Six rings from inner return to outside. Preserve the globe contact rows
// and shed the nose-side depth bias as the skin leaves the lid.
export function singleSurface(rig,initial,ao){
  const eye=rig.eyes[0]
  const rings=eye.loops.slice(0,7).map(row=>rig.sub.refine(row)).reverse()
  const n=rings[0].length,lip=18,front=24,back=24,last=lip+front+back
  const indices=[],cavity=new Float32Array(last*n+1)
  for(let i=0;i<last;i++)for(let j=0;j<n;j++){
    const a=i*n+j,b=i*n+(j+1)%n
    if(i===last-1)indices.push(a,last*n,b)
    else indices.push(a,a+n,b,b,a+n,b+n)
  }
  // Pull the wet margin coordinates from the same material vertices as
  // the face. The rounded shell behind the rings has no lacrimal tissue.
  const medial=new Float32Array(2*cavity.length),mask=rig.medialMask
  const axes=[]
  for(let j=0;j<n;j++){
    const a=3*rings[6][j]
    const theta=Math.atan2((initial[a+1]-eye.center[1]+1.5)/10,(initial[a]-eye.center[0])/16)
    // Arc-length regularization avoids collapsed columns at the canthi.
    let phase=1.5+j*2*Math.PI/n
    phase+=.48*Math.atan2(Math.sin(theta-phase),Math.cos(theta-phase))
    axes.push([Math.cos(phase),Math.sin(phase)])
    for(let i=0;i<=lip;i++){
      const u=i/3,h=Math.min(5,Math.floor(u))
      const a=rings[h][j],b=rings[h+1][j],k=i*n+j
      cavity[k]=lerp(ao[a],ao[b],u-h)/255
      for(let q=0;q<2;q++)medial[2*k+q]=lerp(mask[2*a+q],mask[2*b+q],u-h)
    }
    for(let i=1;i<front;i++)cavity[(lip+i)*n+j]=cavity[lip*n+j]*Math.exp(-.32*i)
  }
  const positions=new Float32Array(cavity.length*3)
  function update(p,c){
    const [cx,cy,cz]=eye.center
    const W=c.podWidth,H=c.podHeight,D=c.podDepth
    for(let j=0;j<n;j++){
      const [u,v]=axes[j]
      for(let i=0;i<=lip;i++){
        const f=i/3,k=Math.min(5,Math.floor(f)),t=f-k
        const a=3*rings[Math.max(0,k-1)][j],b=3*rings[k][j]
        const d=3*rings[k+1][j],e=3*rings[Math.min(6,k+2)][j]
        const l=(i*n+j)*3
        for(let q=0;q<3;q++)positions[l+q]=cat(p[a+q],p[b+q],p[d+q],p[e+q],t)
        const s=smooth((i-9)/9)
        const dx=positions[l]-cx,dy=positions[l+1]-cy
        const profile=Math.sqrt(Math.max(0,1-(dx/W)**2-(dy/H)**2))
        const globe=Math.sqrt(Math.max(0,(eye.radius+.9)**2-dx**2-dy**2))
        const blend=cz+Math.max(globe,17.4*profile)
        positions[l+2]=lerp(positions[l+2],blend,.66*s)
      }
      const i0=3*(lip*n+j)
      const x=positions[i0]-cx,y=positions[i0+1]-cy,z=positions[i0+2]-cz
      for(let i=1;i<front;i++){
        const t=i/front,k=3*((lip+i)*n+j)
        const a=t*Math.PI*.5,ca=Math.cos(a),sa=Math.sin(a)
        const arc=sa*(1.-.26*ca*ca)
        positions[k]=cx+lerp(x,u*W,arc)
        positions[k+1]=cy+lerp(y,v*H,arc)
        const crease=c.podFold*(v>0?1:.36)*Math.abs(v)
          *(bell((t-.072)/.075)-1.04*bell((t-.21)/.085))*smooth(t/.1)
        const skin=lerp(z,17.4+.12*(D-21),smooth(t*1.15))
        positions[k+2]=cz+skin*ca+crease
      }
      for(let i=0;i<back;i++){
        const k=3*((lip+front+i)*n+j),a=i/back*Math.PI*.5,r=Math.cos(a)
        positions[k]=cx+W*u*r
        positions[k+1]=cy+H*v*r
        positions[k+2]=cz-D*Math.sin(a)
      }
    }
    positions.set([cx,cy,cz-D],3*last*n)
    return positions
  }
  return {indices,cavity,medial,update,n}
}

export function makeCyclops(T,rig,reference,ao,material,tissue=reference){
  const surface=singleSurface(rig,reference,ao)
  const rest=surface.update(reference,podDefaults).slice()
  const geo=new T.BufferGeometry()
  geo.setIndex(surface.indices)
  const fixed=new T.BufferAttribute(rest,3)
  geo.setAttribute('reference',fixed)
  // Use the same half-closed texture pose as the face. The upper lid
  // would otherwise stretch a sliver of open-eye skin across the globe.
  const skin=new T.BufferAttribute(surface.update(tissue,podDefaults).slice(),3)
  geo.setAttribute('position',fixed)
  geo.computeVertexNormals()
  const restNormal=geo.attributes.normal.clone()
  geo.setAttribute('position',skin)
  geo.setAttribute('cavity',new T.BufferAttribute(surface.cavity,1))
  const margin=new T.BufferAttribute(surface.medial,2)
  const noMargin=new T.BufferAttribute(new Float32Array(surface.medial.length),2)
  geo.computeVertexNormals()
  const skinNormal=geo.attributes.normal.clone()
  function selectSurface(useSkin){
    geo.setAttribute('tissue',useSkin?skin:fixed)
    geo.setAttribute('medial',useSkin?margin:noMargin)
    geo.setAttribute('restNormal',useSkin?skinNormal:restNormal)
  }
  selectSurface(false)
  const live=new T.BufferAttribute(surface.update(reference,podDefaults),3)
  live.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',live)
  const mesh=new T.Mesh(geo,material)
  mesh.visible=false
  mesh.name='Cyclope'
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  function pose(p,c,material){
    selectSurface(c.podSurface==='tissue')
    surface.update(p,c)
    live.needsUpdate=true
    geo.computeVertexNormals()
    mesh.material=material
  }
  return {pose,mesh}
}
