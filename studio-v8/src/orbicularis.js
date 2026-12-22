import {labialFascia} from './labial-fascia.js'

// Reduced, quasi-static model of an open smile. Two rows in each lip span
// the two modioli. Each pair shares longitudinal tension and transverse
// springs, but its free edge can slide with respect to the cutaneous rim.
// Distances below are authored motor excursions in Nova's mm, not measured
// muscle stiffnesses. No state/history: sampling paused animation is exact.
const rows=4, half=14, cols=2*half+1, stride=cols*3
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
function smooth(a,b,x){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
// Stations from the midline to the node at the cheek. Upper margin,
// philtral insertion, lower margin, lower insertion. Each triplet is
// transverse excursion, lift, and forward rotation about the dental arch.
const loads=[
  [[0,-1.54,0.05],[0.43,-1.07,0.15],[0.85,-0.58,0.15],[1.22,-0.73,0.13],[1.52,-0.85,0.12],[1.76,-0.81,0.06],[1.89,-0.47,-0.15],[1.92,0.1,-0.39],[1.83,0.77,-0.54],[1.59,1.18,-0.65],[1.17,1.69,-0.68],[0.62,1.8,-0.81],[-0.03,1.54,-1.02],[-0.68,0.81,-1.15],[-1.2,0.52,-1.25]],
  [[0,0.07,-1.18],[0.43,0.03,-1.13],[0.85,-0.2,-1.02],[1.22,-0.51,-0.85],[1.52,-0.82,-0.95],[1.76,-1.1,-1.01],[1.89,-1.42,-0.8],[1.92,-1.47,-0.5],[1.83,-1.07,-0.29],[1.59,-0.45,-0.3],[1.17,0.18,-0.49],[0.62,0.33,-0.78],[-0.03,-0.06,-1.18],[-0.68,-0.28,-1.36],[-1.2,-0.16,-1.29]],
  [[0,0.05,1.34],[-0.1,0.07,1.51],[-0.21,-0.04,1.66],[-0.27,-0.07,1.63],[-0.32,-0.13,1.5],[-0.36,-0.2,1.22],[-0.46,0.01,1.04],[-0.61,0.14,0.85],[-0.69,0.41,0.6],[-0.9,0.8,0.25],[-1.21,0.61,-0.2],[-1.52,0.05,-0.4],[-1.41,-0.24,-0.65],[-1.25,0.14,-1.03],[-1.2,0.32,-1.25]],
  [[0,-0.94,-0.65],[-0.09,-1.13,0.03],[-0.14,-1.43,0.95],[-0.18,-1.79,1.49],[-0.22,-2.08,1.4],[-0.31,-2.22,1.26],[-0.37,-1.86,1.15],[-0.43,-1,1.08],[-0.56,-0.26,0.9],[-0.75,0.08,0.64],[-0.67,0.34,0.23],[-0.74,0.54,-0.13],[-0.88,0.63,-0.56],[-1.11,0.73,-0.95],[-1.2,0.53,-1.18]]
]
const drive=s=>smooth(.1,1,.65*s.lift+.35*s.wide)
function solve(q,f,c,L,R){
  const closure=clamp(c.smileClose||0)
  const l=drive(L),r=drive(R)
  const shared=Math.sqrt(l*r)
  const release=smooth(.04,1.14,c.mouthOpen+c.part)*(1-smooth(.02,.36,c.lipBite))*(1-smooth(.01,.76,c.lipSeal))
  if(!release||!(l||r))return false
  const wrap=clamp(c.lipWrap??1,0,1.4)
  const cover=clamp(c.lipCover??1.12,-1,3.2)
  const rake=Math.tan(clamp(c.lipRake??3,-18,18)*Math.PI/180)
  const load=clamp(c.lipTension??1,0,1.5)*release
  if(!load)return false
  for(let row=0;row<rows;row++)for(let j=-half;j<=half;j++){
    const a=Math.abs(j),t=smooth(-7,7,j),w=l+(r-l)*t
    const force=w*load*(.62+.38*shared)
    const k=stride*row+3*(j+half)
    const [x,y,z]=loads[row][a]
    const open=1-closure*(1-smooth(8,14,a))
    const lower=row>1
    // Extra travel towards the cheek affects both bands. Rotating the
    // last part of the slit leaves its tip and central opening in place.
    const tip=smooth(5,14,a)
    const slope=2*(14-a)*smooth(4,11,a)*rake
    const veil=lower?0:cover*(1-smooth(2,14,a))*(row===1?.82:1)
    const lateral=lower?0:.58*smooth(2,6,a)*(1-smooth(7,12,a))
    f[k]=Math.sign(j)*(x*(lower?.7+.3*open:1)+1.54*tip+lateral)*force
    // The upper elevators act mostly between the philtral columns and
    // the canine. Fade out before the shared attachment. The lower
    // margin yields slightly as it turns in towards the wet return.
    const lift=(.92+.85*smooth(0,6,a))*(1-smooth(5.5,12.2,a))
    const turn=.47*smooth(7,12,a)*(1-smooth(12,14,a))
    const sling=.87*open*(1-smooth(6,12,a))
    const roll=lower?sling*(row===2?1:.46)-turn*open:(row===0?1:.42)*lift
    f[k+1]=(y*(lower?.49+.51*open:1)+roll-slope-veil)*force
    // Turn the exposed rim up around the cheek. The upper and lower
    // margins come together as they round the insertion.
    f[k+1]+=force*(lower?.45:-.24)*smooth(7,10,a)*(1-smooth(10,12.6,a))
    const side=smooth(4,14,a)
    const rotation=[-.1-5.8*side,-3.15-2.85*side, -5.95*side, 1.15-7.15*smooth(2,14,a)][row]
    f[k+2]=(z+wrap*rotation)*force*(lower?.54+.46*open:1)
  }
  q.set(f)
  // Relax the coupled system under both corner loads. A strain-dependent
  // spring opposes excessive stretch. The two sides never share a clock.
  for(let pass=0;pass<7;pass++){
    for(let i=0;i<cols;i++){
      const j=pass%2?i:cols-1-i
      const end=j===0||j===cols-1
      if(end){
        for(let axis=0;axis<3;axis++){
          const k=3*j+axis
          const d=.25*(f[k]+f[k+stride]+f[k+2*stride]+f[k+3*stride])
          for(let row=0;row<rows;row++)q[k+row*stride]=d
        }
        continue
      }
      for(let row=0;row<rows;row++){
        const k=row*stride+j*3,other=row%2?k-stride:k+stride
        const strain=Math.max(0,Math.hypot(4+q[k+3]-q[k-3],q[k+4]-q[k-2],q[k+5]-q[k-1])-4)
        const tension=.38+1.01*shared+.36*strain
        const cross=.11+.33*smooth(8,14,Math.abs(j-half))
        for(let d=k;d<k+3;d++)q[d]=(f[d]+tension*(q[d-3]+q[d+3])+cross*q[other+d-k])/(1+2*tension+cross)
      }
    }
  }
  return load
}
function sample(q,k,s){
  const j=Math.floor(s),t=s-j,a=k+3*j
  const b=q[a],c=q[a+3],m=.5*(c-q[Math.max(k,a-3)]),n=.5*(q[Math.min(k+stride-3,a+6)]-b)
  return b+t*(m+t*(3*(c-b)-2*m-n+t*(2*(b-c)+m+n)))
}

// The muscle layer samples the same four rows as the skin. In the
// registered atlas a cheek insertion lies outside the visible aperture.
// Take the local centroid of zygomaticus and buccinator ends, separately
// on each side. The estimate is an animation handle, not a landmark scan.
function attachment(groups,sign){
  let x=0,y=0,z=0,w=0
  for(const g of groups){
    if(g.type!=='zygo'&&g.type!=='buccinator')continue
    const a=g.base
    for(let i=0;i<a.length;i+=3){
      if(a[i]*sign<0)continue
      const d=(a[i]-23*sign)**2+(a[i+1]+59)**2+(a[i+2]-12)**2
      const t=Math.exp(-d/56)
      x+=a[i]*t;y+=a[i+1]*t;z+=a[i+2]*t;w+=t
    }
  }
  return w?[x/w,y/w,z/w]:[25*sign,-57,8]
}

const attached=new Set(['mouth','zygo','angle','depressor','risorius','buccinator','lower','minor','levator','nasolabial'])
export function muscleBands(groups){
  const f=new Float64Array(stride*rows),q=f.slice()
  const nodes=[attachment(groups,-1),attachment(groups,1)]
  const links=new Map()
  for(const g of groups){
    if(!attached.has(g.type))continue
    const a=g.base,linksForGroup=[]
    const nasal=g.type==='nasolabial',elevator=nasal||g.type==='levator'||g.type==='minor'
    const oral=g.type==='mouth'||g.type==='lower'
    for(let i=0;i<a.length;i+=3){
      const x=a[i],y=a[i+1],z=a[i+2],h=y+59.5,sign=x<0?-1:1
      const [mx,my,mz]=nodes[x<0?0:1]
      const radial=((x-mx)/11)**2+((y-my)/12)**2+((z-mz)/14)**2
      const anchor=Math.exp(-radial)
      const u=clamp(Math.abs(x/mx)),s=clamp(half+sign*u*half,0,cols-1.00001)
      let weight=anchor
      if(oral)weight=Math.max(weight,smooth(-23,-8,h)*smooth(22,9,h)*smooth(-4,15,z))
      if(elevator)weight=nasal?smooth(-13,-31,y)*.43:smooth(-24,-44,y)*.68
      if(weight<.003)continue
      const upper=elevator?1:smooth(-3.2,3.2,h)
      const outer=elevator?1:smooth(.5,8,Math.abs(h))
      const mix=elevator?0:smooth(.52,.92,u)
      linksForGroup.push({i,weight,s,upper,outer,mix,end:sign<0?0:stride-3})
    }
    links.set(g,linksForGroup)
  }
  // Only the orbicularis transmits tension across the midline. Each
  // unilateral puller samples the ipsilateral motor solution in isolation.
  const sides=[q.slice(),q.slice()]
  let active=false
  return {
    prepare(c,action){
      const {left,right}=action
      active=solve(q,f,c,left,right)
      if(!active)return
      if(drive(left)===drive(right)){
        sides[0].set(q);sides[1].set(q)
      }else for(const [i,side] of [left,right].entries()){
        if(!solve(sides[i],f,c,side,side))sides[i].fill(0)
      }
    },
    apply(g,p){
      const records=links.get(g)
      if(!active||!records)return
      const field=g.type==='mouth'?q:sides[g.mesh.name.endsWith('.l')?1:0]
      for(const {i,weight,s,upper,outer,mix,end} of records){
        for(let axis=0;axis<3;axis++){
          const d=displacement(field,axis,s,upper,outer,outer)
          p[i+axis]+=weight*(d+mix*(field[end+axis]-d))
        }
      }
    }
  }
}

function displacement(q,axis,s,a,dryU,dryL){
  const inner=sample(q,axis,s),outer=sample(q,stride+axis,s)
  const wet=sample(q,2*stride+axis,s),dry=sample(q,3*stride+axis,s)
  const high=inner+(outer-inner)*dryU,low=wet+(dry-wet)*dryL
  return low+a*(high-low)
}

// A 1 mm labial envelope from the registered upper crowns, rebuilt on
// identity changes only. This is a unilateral posterior travel limit,
// not collision detection for the entire mouth or the moving lower arch.
export function upperSupport(groups){
  const nx=53,ny=43
  const grid=new Float32Array(nx*ny).fill(-50)
  let found=false
  for(const g of groups){
    if(g.layer!=='teeth'||!g.mesh.name.startsWith('Upper '))continue
    const a=g.rest
    for(let i=0;i<a.length;i+=3){
      const x=a[i]+26,y=a[i+1]+78,z=a[i+2]
      if(z<4||x<2||x>=nx-2||y<2||y>=ny-2)continue
      found=true
      for(let iy=Math.floor(y)-1;iy<=Math.floor(y)+2;iy++)
        for(let ix=Math.floor(x)-1;ix<=Math.floor(x)+2;ix++){
          const d2=(ix-x)**2+(iy-y)**2,k=iy*nx+ix
          grid[k]=Math.max(grid[k],z+.36-.48*d2)
        }
    }
  }
  if(!found)return null
  return (x,y)=>{
    const u=x+26,v=y+78,i=Math.floor(u),j=Math.floor(v)
    if(i<0||i>=nx-1||j<0||j>=ny-1)return -50
    const k=j*nx+i,t=u-i,s=v-j
    return (1-s)*((1-t)*grid[k]+t*grid[k+1])+s*((1-t)*grid[k+nx]+t*grid[k+nx+1])
  }
}

// Follow a strip from the midline to the last lower-lip point before
// the mucosa doubles back. Compare its deformed length with its material
// length. A raised corner increases extension even without added width.
function lateralLength(p,ring,step){
  let length=0
  for(let n=84;n!==84+16*step;n+=step){
    const i=3*ring[n],j=3*ring[n+step]
    length+=Math.hypot(p[i]-p[j],p[i+1]-p[j+1],p[i+2]-p[j+2])
  }
  return length
}

function bindLowerWeb(rest){
  const strip=[],pad=[]
  let lengths
  for(let i=0;i<rest.length;i+=3){
    const u=Math.abs(rest[i]),y=rest[i+1],z=rest[i+2]
    // On the lower bank register a second arc from the wet margin to
    // the chin. Reduce the projection over the convex part of the lip,
    // tapering to zero before the labiomental fold and the gingiva.
    const depth=z+.024*u*u,h=-59.5-y
    const base=smooth(3,10,h),seat=smooth(16.15,10.55,h)
    const w=smooth(0,2.1,h)*smooth(17,26,depth)*smooth(17,1,u)*seat
    if(w>0)pad.push({i,w,base,t:smooth(-13,13,rest[i])})
    if(u<3||u>36||y<-87||y>-42||z<2)continue
    strip.push(i)
  }
  return function taper(p,c,ring,action,load){
    const gain=clamp(c.lowerFan??1,0,1.5)
    const recoil=clamp(c.lowerRecoil??1,0,1.5)
    if(!(gain||recoil))return
    lengths??=[lateralLength(rest,ring,1),lateralLength(rest,ring,-1)]
    const driveWeight=side=>Math.min(1,load)*smooth(.12,1,side.surface-.2*side.press)
    const drive=(side,step)=>{
      const strain=lateralLength(p,ring,step)/lengths[step>0?0:1]-1
      return smooth(.06,.58,strain)*driveWeight(side)
    }
    const l=drive(action.left,1),r=drive(action.right,-1)
    if(!(l||r))return
    const open=1-.59*clamp(c.smileClose||0)
    const dl=driveWeight(action.left),dr=driveWeight(action.right)
    if(recoil)for(const {i,w,base,t} of pad){
      const inward=w*(recoil-.74*Math.max(0,recoil-1))*open*(dl+(dr-dl)*t)
      p[i+2]-=inward*(2.62+.32*base)
      p[i+1]+=inward*(.2+.77*base)
    }
    if(!gain)return
    const center=3*ring[84],x0=p[center],bottom=p[center+1]
    const left=3*ring[116],right=3*ring[52]
    const lx=Math.max(9,x0-p[left]),rx=Math.max(9,p[right]-x0)
    const ly=p[left+1]-action.left.rise,ry=p[right+1]-action.right.rise
    for(const i of strip){
      const x=p[i]-x0,y=p[i+1],u=x<0?-x/lx:x/rx
      if(u<=.12||u>=1.12)continue
      const tip=x<0?ly:ry
      const h=bottom+(tip-bottom+1.94)*Math.min(u*u,1)-y
      const attachment=p[x<0?left+1:right+1]
      const radius=Math.hypot((u-1)*(x<0?lx:rx),y-attachment)
      const weight=smooth(.12,.92,u)*smooth(1.12,.81,u)*smooth(3,10,p[i+2])*smooth(20,6,h)*smooth(1.25,5.3,radius)
      const dry=smooth(-3.9,6.6,h)
      const span=smooth(-5.3,-.05,h)
      const pull=gain*weight*(x<0?l:r)
      p[i]+=Math.sign(x)*pull*(.18*span-.51*dry)
      p[i+1]+=pull*(.82*open*span+2.08*dry)
      p[i+2]-=pull*(.16*span+.33*dry)
    }
  }
}

export function linkLips(rest,tri){
  const taper=bindLowerWeb(rest)
  const fascia=labialFascia(rest,tri)
  const f=new Float64Array(stride*rows),q=f.slice()
  const ids=[],depth=new Float32Array(rest.length/3)
  for(let i=0;i<rest.length;i+=3)if(rest[i+2]>-15&&Math.abs(rest[i])<51&&rest[i+1]<-27&&rest[i+1]>-96)ids.push(i)
  return function tension(p,c,action,ring,support){
    const load=solve(q,f,c,action.left,action.right)
    if(!load)return
    const pitchScale=clamp(c.lipPitch??1,0,1.35)
    const gain=clamp(c.lipFascia??1,0,1.8)
    if(gain)fascia.capture(p)
    const left=3*ring[116],right=3*ring[52],top=3*ring[0],bottom=3*ring[84]
    const x0=.5*(p[top]+p[bottom]),cy=.5*(p[top+1]+p[bottom+1])
    const lower=p[bottom+1],upper=p[top+1]
    const lx=Math.max(8,x0-p[left]),rx=Math.max(8,p[right]-x0)
    const ly=p[left+1],ry=p[right+1],lz=p[left+2],rz=p[right+2]
    for(const i of ids){
      depth[i/3]=p[i+2]
      const x=p[i]-x0,u=x<0?-x/lx:x/rx
      if(u>1.78)continue
      const y=p[i+1],z=p[i+2]
      const tip=x<0?ly:ry
      const v=Math.min(1,u),s=clamp(half+Math.sign(x)*half*v,0,cols-1.00001)
      const mid=cy+(tip-cy)*v*v
      const corner=smooth(.72,1.,u)
      const a=smooth(-2.2,2.2,y-mid)
      // The wet return rolls around the insertion. Keep the two banks
      // distinct just inside the tip, even as the deep tissue joins.
      const traction=q[2+(x<0?0:stride-3)]
      const flare=clamp(-traction/7)*smooth(.66,.84,u)*smooth(1,.86,u)
      const fold=flare*smooth(10,4,Math.abs(y-tip))
      const hi=upper+(tip-upper)*v*v
      const lo=lower+(tip-lower)*v*v
      const dryU=smooth(.06,1.32,(y-hi)/Math.max(3.8,5.2*(1-v*v)))
      const along=smooth(2,13,Math.abs(rest[i]))*(1-corner)
      const thickness=smooth(.32,8.7,-59.5-rest[i+1])
      const dryL=thickness+along*(smooth(.02,1.12,(lo-y)/Math.max(1.75,6.6*(1-v*v)))-thickness)
      const bind=smooth(-13,10,z)*smooth(1.78,1.02,u)*smooth(hi+22,hi+2,y)*smooth(lo-24,lo-3.5,y)
      if(!bind)continue
      for(let axis=0;axis<3;axis++){
        const d=displacement(q,axis,s,a,dryU,dryL)
        const node=q[axis+(x<0?0:stride-3)]
        p[i+axis]+=bind*(d+corner*(node-d))
      }
      // Pitch the short fold in depth relative to the modiolus. This
      // changes the tangent in profile even where x hardly changes.
      const dz=p[i+2]-(x<0?lz:rz)-traction
      const dx=(x<0?lx:rx)-Math.abs(p[i]-x0)
      const rise=(x<0?action.left:action.right).rise
      const h=p[i+1]-tip+(rise-1.94)*smooth(-.6,6.4,dx)
      const pitch=smooth(.52,.77,u)*smooth(1.52,1.05,u)*smooth(15,3,Math.abs(h))*smooth(0,4.35,dz)
      const run=.87*dx+.39*(dz-4.9)
      const up=3.20*smooth(7.4,-3.3,run)+.59*smooth(1.7,6,run)*smooth(13,6,run)
      const down=2.13*smooth(.44,-2.2,h)*smooth(-.45,3.8,run)*smooth(10.4,4.8,run)
      p[i+1]+=bind*(pitchScale*clamp(-traction/7)*pitch*(up-down)*(1-.22*smooth(1.95,3.8,rise))-.11*fold)
    }
    taper(p,c,ring,action,load)
    if(gain)fascia.spread(p,4*gain)
    if(support)for(const i of ids){
      const z=depth[i/3],step=z-p[i+2]
      if(step<=0||z<7||Math.abs(p[i])>24)continue
      // Only remove inward motion introduced by this solve. Sliding in
      // x/y and a pre-existing intentional bite stay untouched.
      const gap=z-support(p[i],p[i+1])
      if(gap<step)p[i+2]=z-Math.max(0,gap)
    }
  }
}
