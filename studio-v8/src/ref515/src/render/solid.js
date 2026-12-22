// Material lattice. All coordinates are in mm. Each hexahedron is tiled
// by 6 consistently oriented tets sharing its 000 -> 111 diagonal.
// Preserve the 19 samples across the aperture. Continue the tissue
// past each canthus with eight more columns towards the nose and temple.
export const flank=8,nx=19+2*flank,ny=17,nz=3
// The crest is an interior line in the same tetrahedral complex.
// Five more intervals continue from it onto the forehead.
export const crest=11
export const row=3*nx,layer=row*ny
const count=layer*nz
const cells=[]
for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const a=k*layer+j*row+i*3,b=a+3,c=b+row,d=a+row,e=d+layer,f=a+layer,g=b+layer,h=c+layer
  cells.push(a,b,c,h,a,c,d,h,a,d,e,h,a,e,f,h,a,f,g,h,a,g,b,h)
}
export const tets=new Uint16Array(cells)
export function det(p,a,b,c,d){
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
  const l=p[d]-p[a],m=p[d+1]-p[a+1],n=p[d+2]-p[a+2]
  return x*(v*n-w*m)+y*(w*l-u*n)+z*(u*m-v*l)
}

// XPBD for C = 6 (V - V0), using signed volumes, not edge lengths as
// a surrogate for volume. Alpha includes the inverse squared step size.
function pressure(p,mass,rest,lambda,alpha,reverse){
  for(let n=0;n<rest.length;n++){
    const i=reverse?rest.length-1-n:n
    const a=tets[4*i],b=tets[4*i+1],c=tets[4*i+2],d=tets[4*i+3]
    const ma=mass[a],mb=mass[b],mc=mass[c],md=mass[d]
    if(ma+mb+mc+md===0)continue
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const l=p[d]-p[a],m=p[d+1]-p[a+1],h=p[d+2]-p[a+2]
    const bx=v*h-w*m,by=w*l-u*h,bz=u*m-v*l
    const cx=m*z-h*y,cy=h*x-l*z,cz=l*y-m*x
    const dx=y*w-z*v,dy=z*u-x*w,dz=x*v-y*u
    const ax=-bx-cx-dx,ay=-by-cy-dy,az=-bz-cz-dz
    const norm=ma*(ax*ax+ay*ay+az*az)+mb*(bx*bx+by*by+bz*bz)
              +mc*(cx*cx+cy*cy+cz*cz)+md*(dx*dx+dy*dy+dz*dz)
    const error=x*bx+y*by+z*bz-rest[i]
    const dl=(-error-alpha*lambda[i])/(norm+alpha)
    lambda[i]+=dl
    const A=dl*ma,B=dl*mb,C=dl*mc,D=dl*md
    p[a]+=A*ax;p[a+1]+=A*ay;p[a+2]+=A*az
    p[b]+=B*bx;p[b+1]+=B*by;p[b+2]+=B*bz
    p[c]+=C*cx;p[c+1]+=C*cy;p[c+2]+=C*cz
    p[d]+=D*dx;p[d+1]+=D*dy;p[d+2]+=D*dz
  }
}

export function solid(attachment=ny-1){
  const positions=new Float64Array(count),guide=new Float64Array(count)
  const rest=new Float64Array(tets.length/4),lambda=new Float64Array(rest.length)
  const hanging=new Float64Array(count)
  const offset=new Float64Array(count),velocity=new Float64Array(count)
  const oldGuide=new Float64Array(count),invMass=new Float64Array(count)
  // The margin is driven by the very same curve as the roots of the lashes.
  // Canthi and distant insertions form the remaining fixed boundaries.
  for(let k=0;k<nz;k++)for(let j=1;j<attachment;j++)for(let i=1;i<nx-1;i++){
    const d=k*layer+j*row+i*3
    invMass[d]=k===0?.68:1
    // Through-thickness support and distance to both insertions.
    // Fade the body load at the fixed temple and the nasal bridge too.
    hanging[d]=(.4+.3*k)*Math.sin(Math.PI*j/attachment)*Math.min(1,i/5,(nx-1-i)/5)
  }
  function reference(p){
    for(let i=0;i<rest.length;i++)rest[i]=det(p,tets[4*i],tets[4*i+1],tets[4*i+2],tets[4*i+3])
  }
  // A second pressure constraint counters the net drift left by local
  // compliance. At fixed XY, volume is affine in Z. Shifting the outer
  // layer (and the core by half the distance) leaves the inner contact
  // and all driven boundaries untouched. The derivative below is exact.
  const movable=new Float64Array(count)
  for(let a=0;a<count;a+=3)movable[a]=invMass[a]>.9?.5*Math.floor(a/layer):0
  function balance(rigidity){
    const p=positions
    let error=0,gradient=0
    for(let i=0;i<rest.length;i++){
      const a=tets[i*4],b=tets[i*4+1],c=tets[i*4+2],d=tets[i*4+3]
      const x=p[b]-p[a],y=p[b+1]-p[a+1],u=p[c]-p[a],v=p[c+1]-p[a+1]
      const l=p[d]-p[a],m=p[d+1]-p[a+1]
      const db=u*m-v*l,dc=l*y-m*x,dd=x*v-y*u
      error+=rest[i]-(db*(p[b+2]-p[a+2])+dc*(p[c+2]-p[a+2])+dd*(p[d+2]-p[a+2]))
      gradient+=db*(movable[b]-movable[a])+dc*(movable[c]-movable[a])+dd*(movable[d]-movable[a])
    }
    const change=Math.max(-.12,Math.min(.12,rigidity*error/gradient))
    for(let a=layer;a<count;a+=3)p[a+2]+=change*movable[a]
  }
  function valid(){
    for(let i=0;i<rest.length;i++){
      const v=det(positions,tets[4*i],tets[4*i+1],tets[4*i+2],tets[4*i+3])
      if(!(v/rest[i]>.12))return false
    }
    return true
  }
  // Integrate in the frame of the muscular guide. Relative velocities carry
  // inertia, neighbour differences give shear resistance in all directions.
  function solve(c,dt,contact,reset,limitXY,inertia,settling=false,contract=null){
    const p=positions,q=guide,o=offset
    const drag=c.elasticity
    // The muscle frame runs at 120 Hz. Gravity is a vertical body load
    // in mm/s². Most of it is supported by the deeper connective tissue.
    // Scale gravity and the restoring force together for shorter substeps.
    const viscosity=c.skinViscosity??.52
    const time=120*dt
    const weight=9810*dt*dt*(c.skinGravity??1)*.094*(1.22-.38*c.skinTension)
    const spring=.37*time*time
    const loss=Math.pow((.48+.21*drag)*Math.exp(-1.5*viscosity),time)
    const traction=drag*(.62+1.25*viscosity)
    const shear=(.028+.054*c.skinTension)*time*time
    if(reset){
      o.fill(0);velocity.fill(0);oldGuide.set(q)
    }
    for(let a=0;a<count;a+=3){
      if(!invMass[a]){
        p[a]=q[a];p[a+1]=q[a+1];p[a+2]=q[a+2]
        continue
      }
      for(let d=a;d<a+3;d++){
        let lap=o[d-3]+o[d+3]+o[d-row]+o[d+row]-4*o[d]
        if(d>=layer)lap+=o[d-layer]-o[d]
        if(d<count-layer)lap+=o[d+layer]-o[d]
        const pull=(oldGuide[d]-q[d])*traction*(d===a+2?.16:.23)
        const drift=loss*velocity[d]+shear*lap-spring*o[d]+inertia*Math.max(-.18,Math.min(.18,pull))
        p[d]=q[d]+o[d]+drift-(d===a+1?weight*hanging[a]:0)
      }
    }
    oldGuide.set(q)
    const rigidity=c.volumeRigidity
    const alpha=(.000006+.00075*(1-rigidity)**2)/(dt*dt)
    lambda.fill(0)
    for(let it=0;it<2;it++){
      if(contract)contract(p,it)
      pressure(p,invMass,rest,lambda,alpha,it===1)
      // Trust region for the kinematic guide under sudden changes of pose.
      for(let a=0;a<count;a+=3){
        if(!invMass[a])continue
        p[a]=Math.max(q[a]-limitXY,Math.min(q[a]+limitXY,p[a]))
        p[a+1]=Math.max(q[a+1]-.32,Math.min(q[a+1]+.32,p[a+1]))
        p[a+2]=Math.max(q[a+2]-.51,Math.min(q[a+2]+.51,p[a+2]))
      }
      contact(p)
    }
    balance(rigidity)
    contact(p)
    // Backtrack towards the admissible guide on inversion. This also covers
    // extreme sculpted profiles and very thin, highly sheared material.
    let reductions=0
    while(!valid()){
      if(++reductions>6){p.set(q);break}
      for(let d=0;d<count;d++)p[d]=.5*(p[d]+q[d])
      contact(p)
    }
    for(let d=0;d<count;d++){
      const x=p[d]-q[d]
      velocity[d]=reset||settling?0:Math.max(-.22,Math.min(.22,x-o[d]))
      o[d]=x
    }
    return reductions
  }
  // Release the superficial and middle nodes above the ridge only while
  // the experimental fibres are enabled. Deep and distal anchors stay put.
  function releaseBrow(active){
    for(let k=1;k<nz;k++)for(let j=attachment;j<ny-1;j++)for(let i=1;i<nx-1;i++){
      const d=k*layer+j*row+i*3
      invMass[d]=active?.7:0
    }
  }
  return {positions,guide,reference,solve,rest,releaseBrow}
}
