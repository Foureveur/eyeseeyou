// Artistic active fibres embedded in the middle sheet of the existing
// tetrahedral volume. The CT labels bones only. Paths and drives below
// are adjustable animation parameters, not measured muscle insertions.
import {layer,crest,flank,nx,ny,row} from './solid.js'

const sat=x=>Math.min(1,Math.max(0,x))
const node=(i,j)=>layer+row*j+3*i
function fibres(upper){
  const paths=[]
  function add(group,path,strength){
    paths.push({group,path,strength,activation:0,lambda:0,gradient:new Float64Array(3*path.length)})
  }
  // Pretarsal and orbital bundles. Fan out laterally along the two
  // material surfaces. Both stop before the fixed line of the lashes.
  for(let j=1;j<=10;j++){
    const over=Math.ceil(j/3),path=[]
    for(let i=flank-over;i<nx-flank+over;i++){
      const end=Math.max(0,flank-i,i-(nx-flank-1))/over
      path.push(node(i,Math.max(1,Math.round(j*(1-.86*end*end)))))
    }
    add(0,path,.024+.033*Math.sin(j*Math.PI/12))
  }
  if(upper){
    // Medial anchor towards the eyebrow head. Preserve the wide
    // insertion of the frontalis into the eyebrow and the fixed scalp.
    for(let i=0;i<4;i++){
      const path=[]
      for(let d=0;d<=10;d++)path.push(node(4+d,crest-5+i+Math.round(.4*d)))
      add(1,path,.061)
    }
    for(let i=flank+1;i<nx-flank-1;i++){
      const path=[]
      for(let j=ny-1;j>=crest-1;j--)path.push(node(i,j))
      add(2,path,.063*(1-.54*((i-16)/10)**2))
    }
  }
  return paths
}

function length(p,f){
  const {path}=f
  let sum=0
  for(let j=1;j<path.length;j++){
    const a=path[j-1],b=path[j]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    sum+=Math.sqrt(x*x+y*y+z*z)
  }
  return sum
}

// The moving lid guide already carries the aperture to its destination.
// The active constraint shortens the *arc length* around that pose. It
// never prescribes a second closure or changes the rest mass of a tet.
export function driveFibres(lid,g,dt,reset){
  const lines=lid.fibres??=fibres(lid.dir>0)
  const input=[g.orbicularis,g.corrugator,g.frontalis]
  const alpha=.000072/(dt*dt)
  let active=false
  for(const f of lines){
    const target=sat(input[f.group])
    const memory=reset?0:Math.exp(-dt/(target>f.activation?.022:.068))
    f.activation=target+(f.activation-target)*memory
    if(f.activation<.0001){f.activation=0;continue}
    f.goal=length(lid.guide,f)*(1-f.strength*f.activation)
    active=true
  }
  if(!active)return null
  return (p,iteration)=>{
    for(let n=0;n<lines.length;n++){
      const f=lines[iteration?lines.length-1-n:n]
      if(!f.activation)continue
      if(!iteration)f.lambda=0
      const {path,gradient:d}=f
      const count=path.length
      let total=0,norm=0
      d.fill(0)
      for(let j=1;j<count;j++){
        const a=path[j-1],b=path[j],k=3*j
        const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
        const len=Math.sqrt(x*x+y*y+z*z+1e-12)
        total+=len
        d[k-3]-=x/len;d[k-2]-=y/len;d[k-1]-=z/len
        d[k]=x/len;d[k+1]=y/len;d[k+2]=z/len
      }
      // Corrugator and frontalis have proximal attachments. The
      // orbicularis is free to slide at both ends of each arc.
      const first=f.group===0?0:1
      for(let k=3*first;k<d.length;k++)norm+=d[k]*d[k]
      // Tension only. Turn off passive resistance as activation fades.
      const compliance=alpha/(.2+.8*f.activation)
      const delta=Math.min(-f.lambda,(f.goal-total-compliance*f.lambda)/(norm+compliance))
      f.lambda+=delta
      for(let j=first;j<count;j++){
        const a=path[j],k=j*3
        for(let i=0;i<3;i++){
          const pull=delta*d[k+i]
          p[a+i]+=pull
          p[a+i+layer]+=.55*pull
        }
      }
    }
  }
}
