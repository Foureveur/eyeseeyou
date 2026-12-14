// Two independent damped membranes in the eye's orthographic plane.
// A node has one degree of freedom along Z, in millimetres. +Z faces us.
// The paired channels become an RG32F texture. No change to gaze or lashes.
import {HZ} from '../presence/math.js'
import {bySide} from '../config.js'

export const columns=37,rows=27
const size=2*columns*rows,stride=columns*2
const sat=x=>Math.max(0,Math.min(1,x))
const ramp=x=>{const t=sat(x);return t*t*(3-2*t)}
const ease=x=>{const t=sat(x);return t*t*t*(10+t*(6*t-15))}
const mix=(a,b,u)=>a+(b-a)*u

// Same spherical shoulder and conjunctival continuation as ocularShell in GLSL.
export function shellZ(q,r){
  const limit=r*r*.70139
  const shoulder=Math.sqrt(r*r-Math.min(q,limit))
  const drop=shoulder-.395*r
  return shoulder-drop*(1-Math.exp(-Math.max(0,q-limit)/(2*shoulder*drop)))
}

// Positive depth is posterior (-Z). The cornea and spherical part move as
// one body. Only the extrapolated support rolls back into the fixed socket.
// Match socketOffset in shape.glsl. No displacement at the orbital rim.
export function socketOffset(q,r,depth){
  return depth===0?0:-depth*(1-ramp((q/(r*r)-.80)/.66))
}

function pose(g){
  return [g.x,g.y,g.blink,g.upper]
}

export function createMembrane(){
  const data=new Float32Array(size),floor=new Float32Array(size)
  const rest=new Float32Array(size),v=new Float32Array(size),next=new Float32Array(size)
  const shell=new Float32Array(size/2),invLength=new Float32Array(size/2)
  const drag=new Float32Array(2),fold=new Float64Array(2),foldV=new Float64Array(2)
  const quiet=[0,0]
  let lastTick,previous,shapeKey,previousRadius

  function dimensions(radius){
    if(previousRadius===radius)return
    previousRadius=radius
    for(let i=0;i<shell.length;i++){
      const x=i%columns-18,y=Math.floor(i/columns)-11
      const q=x*x+y*y
      shell[i]=shellZ(q,radius)
      invLength[i]=1/Math.sqrt(q+shell[i]*shell[i])
    }
  }

  // This is a unilateral contact constraint, not a bilateral spring to
  // the cornea. Tissue is free to lift away from a receding surface.
  function targets(c,side,from,to,u,thickness,opening,depth){
    const ax=mix(from[0],to[0],u)*28*Math.PI/180
    const ay=mix(from[1],to[1],u)*20*Math.PI/180
    const nx=Math.sin(ax)*Math.cos(ay),ny=Math.sin(ay),nz=Math.cos(ax)*Math.cos(ay)
    const radius=c.corneaRadius,base=c.globeRadius+c.apex-radius
    const cx=nx*base,cy=ny*base,cz=nz*base
    const blink=mix(from[2],to[2],u)
    const closed=1-(1-blink)*ramp(opening/.48)
    const load=c.closedDome*ease((closed-.015)/.975)
    for(let i=0;i<shell.length;i++){
      const x=i%columns-18,y=Math.floor(i/columns)-11
      const q=radius*radius-(x-cx)**2-(y-cy)**2
      const facing=(nx*x+ny*y+nz*shell[i])*invLength[i]
      const cap=cz+Math.sqrt(Math.max(.001,q))
      const weight=ramp((cap-shell[i]+.19)/.37)*ramp((facing-.48)/.30)*ramp(q/(.14*radius))
      const j=2*i+side
      const offset=socketOffset(x*x+y*y,c.globeRadius,depth)
      floor[j]=mix(shell[i],cap,weight)+offset+.74*thickness
      // Broad pretarsal padding moves in the same frame as the contact.
      const pad=sat((facing-.49)/.51)
      rest[j]=shell[i]+.92*thickness+.27+load*2.94*pad*pad
        +offset*(1-c.skinTension*.44*ramp((x*x+y*y)/(c.globeRadius**2)))
    }
    return mix(from[3],to[3],u)
  }

  // Projected Gauss-Seidel at rest. Use the same equilibrium equation as
  // the transient solver, including fixed boundary values around the socket.
  function settle(side,k,upper){
    fold[side]=upper
    foldV[side]=drag[side]=0
    for(let j=side;j<size;j+=2){
      data[j]=Math.max(rest[j],floor[j])
      v[j]=0
    }
    for(let it=0;it<56;it++){
      let error=0
      for(let y=1;y<rows-1;y++){
        const end=(y+1)*stride-2
        for(let j=y*stride+2+side;j<end;j+=2){
          const neighbours=data[j-2]+data[j+2]+data[j-stride]+data[j+stride]
          const z=Math.max(floor[j],(rest[j]+k*neighbours)/(1+4*k))
          error=Math.max(error,Math.abs(z-data[j]))
          data[j]=z
        }
      }
      if(error<.00002)break
    }
  }

  // Semi-implicit velocity with implicit damping, fixed 240 Hz tick. The
  // fastest grid mode stays below the stability limit even at full tension.
  function advance(side,k,upper,elasticity){
    const w=(86-33*elasticity)/HZ,stiff=w*w,damp=1/(1+2*w*(1-.18*elasticity))
    foldV[side]=damp*(foldV[side]+stiff*(upper-fold[side]))
    fold[side]+=foldV[side]
    drag[side]=Math.max(-.55,Math.min(.55,elasticity*(upper-fold[side])*2.4))
    for(let y=0;y<rows;y++){
      for(let x=0;x<columns;x++){
        const j=(y*columns+x)*2+side
        if(!x||!y||x===columns-1||y===rows-1){
          next[j]=Math.max(rest[j],floor[j])
          continue
        }
        const lap=data[j-2]+data[j+2]+data[j-stride]+data[j+stride]-4*data[j]
        const speed=damp*(v[j]+stiff*(rest[j]-data[j]+k*lap))
        const z=data[j]+speed
        next[j]=Math.max(z,floor[j])
        // Inelastic projection. Do not retain inward momentum on contact.
        v[j]=z<floor[j]?Math.max(0,speed):speed
      }
    }
    for(let j=side;j<size;j+=2)data[j]=next[j]
  }

  function update(frame,c){
    const tick=Math.round(frame.time*HZ),dt=tick-lastTick
    const current=[pose(frame.left),pose(frame.right)]
    const anatomy=[bySide(c,-1),bySide(c,1)]
    const key=anatomy.map(a=>[c.globeRadius,c.corneaRadius,c.apex,c.closedDome,c.elasticity,
      c.skinTension,a.globeDepth,a.fold[0],a.shape[1]].join('/'))
    const edited=key.map((value,s)=>shapeKey?.[s]!==value)
    const same=current.map((a,s)=>!edited[s]&&a.every((x,j)=>x===previous[s][j]))
    lastTick=tick
    if(same.every((still,s)=>still&&(dt===0||quiet[s]>=HZ/2)))return false
    dimensions(c.globeRadius)
    const k=.48+1.84*c.skinTension
    for(let s=0;s<2;s++){
      if(same[s]&&(dt===0||quiet[s]>=HZ/2))continue
      const reset=edited[s]||dt<=0||dt>HZ*.12||!c.elasticity
      quiet[s]=reset?HZ/2:same[s]?quiet[s]+dt:0
      const thickness=anatomy[s].fold[0],opening=anatomy[s].shape[1]
      if(reset){
        const upper=targets(c,s,current[s],current[s],1,thickness,opening,anatomy[s].globeDepth)
        settle(s,k,upper)
      }else{
        for(let step=1;step<=dt;step++){
          const upper=targets(c,s,previous[s],current[s],step/dt,thickness,opening,anatomy[s].globeDepth)
          advance(s,k,upper,c.elasticity)
        }
      }
    }
    shapeKey=key
    previous=current
    return true
  }
  return {update,data,floor,drag}
}
