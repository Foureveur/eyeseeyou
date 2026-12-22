// The nasally exposed sclera meets a mobile return between the two inner
// lid margins. Distances are in the socket frame, independent of the view.
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
function step(a,b,t){
  const u=clamp((t-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
const bell=x=>Math.exp(-x*x)
export function joinStrength(c){
  if(!c.originEye||c.subject==='cyclops')return 0
  return clamp(c.tearFold??1,0,1)*clamp(c.innerRim??1,0,1)*step(0,.35,c.corneaRelief??1)
}
const cols=52,rows=22
export function conjunctiva(T,eye){
  const geometry=new T.BufferGeometry()
  const count=(cols+1)*(rows+1),indices=[]
  const xyz=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const tissue=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const edge=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const {s}=eye
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const a=i*(rows+1)+j,b=a+rows+1
    if(s>0)indices.push(a,b,b+1,a,b+1,a+1)
    else indices.push(a,b+1,b,a,a+1,b+1)
  }
  geometry.setAttribute('position',xyz)
  geometry.setAttribute('lacrimal',tissue)
  geometry.setAttribute('lacEdge',edge)
  geometry.setIndex(indices)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),1.4)
  const mesh=new T.Mesh(geometry,eye.mesh.material)
  // Only the thin mucosal return transmits the underlying tissue. Leave
  // the solid globe in the opaque pass, with its normal depth writes.
  const lining=eye.nova&&new T.ShaderMaterial({
    vertexShader:eye.nova.vertexShader,fragmentShader:eye.nova.fragmentShader,
    uniforms:eye.nova.uniforms,defines:{...eye.nova.defines,CORNEAL_DOME:1,CONJUNCTIVAL_RETURN:1},
    transparent:true,depthWrite:false,toneMapped:false
  })
  mesh.name='Repli conjonctival'
  eye.mesh.add(mesh)
  const bounds=new Float64Array(4)
  function pose(p,c,side){
    const gain=joinStrength(c)
    const blink=clamp(Math.max(c.blink||0,side.blink||0),0,1)
    mesh.visible=gain>0&&blink<.99&&['skin','clay','split'].includes(c.mode)&&!c.strainMap&&!c.slipMap
    if(!mesh.visible)return
    mesh.material=lining&&eye.mesh.material===eye.nova?lining:eye.mesh.material
    const {center:[cx,cy,cz],radius:r}=eye
    const a=s*clamp((s<0?c.eyeTiltL:c.eyeTiltR)||0,-19,19)*Math.PI/180
    const cos=Math.cos(a),sin=Math.sin(a)
    const localX=i=>s*((p[i]-cx)*cos+(p[i+1]-cy)*sin)
    const localY=i=>(p[i+1]-cy)*cos-(p[i]-cx)*sin
    // Intersect a column with the actual moving aperture, including edits.
    function sample(line,x,k){
      const inc=s>0?1:-1
      let index=s>0?0:line.length-1,previous=3*line[index]
      for(let j=1;j<line.length;j++){
        index+=inc
        const next=3*line[index],x1=localX(next)
        if(x1>=x||j===line.length-1){
          const x0=localX(previous),u=clamp((x-x0)/Math.max(x1-x0,.0001),0,1)
          bounds[k]=localY(previous)*(1-u)+localY(next)*u
          bounds[k+1]=p[previous+2]*(1-u)+p[next+2]*u-cz
          break
        }
        previous=next
      }
    }
    const root=3*eye.upper[s>0?0:eye.upper.length-1]
    const start=clamp(localX(root),-.94*r,-.68*r),anchor=localY(root)
    const end=-.46*r,contact=-.49*r
    const relief=gain*(1-step(.65,.99,blink))
    const pull=s*clamp(side.x||0,-1,1)
    for(let i=0;i<=cols;i++){
      const x=start+(end-start)*i/cols
      const t=clamp((x-eye.curve.mid)/eye.curve.half,-1,1)
      const line=eye.curve.at(t),w=1-t*t
      sample(eye.upper,x,0)
      sample(eye.lower,x,2)
      const [up,zu,low,zl]=bounds
      const gap=Math.max(.01,up-low)
      const dx=Math.min(0,x-contact)
      const roll=.57*bell((x-start)/.51)
      const cover=step(.87,2.1,x-start)
      const taper=step(end,contact-1,x)*step(0,.5,x-start)
      for(let j=0;j<=rows;j++){
        const v=j/rows,y=low-.48+(gap+.96)*v
        const h=clamp((y-low)/gap,0,1)
        const pole=Math.sqrt(Math.max(0,r*r-contact*contact-y*y))
        const base=Math.sqrt(Math.max(0,r*r-x*x-y*y))
        // Continue the tangent of the sphere towards the waterline and
        // roll the nasal edge back under the HM08 caruncle.
        const support=pole-dx*contact/Math.max(1,pole)+.012*dx*dx
        const q=y-anchor-.58
        const crease=x-start-2.06-.16*q*q-.13*pull
        const peak=bell(crease/.39)
        const envelope=step(0,.37,h)*step(1,.48,h)
        const fold=(.092*peak-.032*bell((crease+.46)/.29))*envelope*(1-.24*pull)
        const surface=support+fold-roll
        const limit=(1-h)*zl+h*zu-.14+.9*envelope
        const z0=Math.min(surface,limit)
        const dz=Math.max(0,z0-base)*taper
        const z=base-.055+relief*dz
        const id=i*(rows+1)+j
        xyz.setXYZ(id,(s*x*cos-y*sin)/r,(y*cos+s*x*sin)/r,z/r)
        tissue.setXYZ(id,relief*step(0,.46,dz),crease,envelope)
        const thickness=cover*step(.012,.051,relief*dz)
        edge.setXYZ(id,line.up+.1*s+eye.drive[0]*w-y,y-(line.low+.1*s+eye.drive[1]*w),thickness)
      }
    }
    xyz.needsUpdate=tissue.needsUpdate=edge.needsUpdate=true
    geometry.computeVertexNormals()
  }
  return {mesh,pose}
}
