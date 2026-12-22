// A shared elastic film across the bridge, in local tangential coordinates (mm).
// u,v are in-plane motion, w is deflection from the resting face. No wrinkle paths.
export const N=41,M=25,H=22/(M-1)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const ease=t=>t*t*(3-2*t)
const lerp=(a,b,t)=>a+(b-a)*t

// Stationary microstructure in material coordinates. Smooth value noise avoids
// choosing the phase, count or orientation of folds in advance.
function noise(x,y,seed){
  const i=Math.floor(x),j=Math.floor(y)
  function sample(i,j){
    let h=Math.imul(i,1597334677)^Math.imul(j,3812015801)^seed
    h=Math.imul(h^(h>>>16),2246822507)
    return (h^(h>>>13))/2147483648
  }
  const t=ease(x-i)
  return lerp(lerp(sample(i,j),sample(i+1,j),t),lerp(sample(i,j+1),sample(i+1,j+1),t),ease(y-j))
}
// Smaller local charts use the same material law in scaled coordinates.
export function elasticSheet(seed=1729,{columns=N,rows=M,steps=54,rowSpacing=H,insertion=0}={}){
  return makeSheet(seed,columns,rows,steps,rowSpacing,insertion)
}
function makeSheet(seed,N,M,iterations,H,insertion){
  const size=N*M
  const array=()=>new Float64Array(size)
  const u=array(),v=array(),w=array(),speed=array(),strain=array()
  const axis=array(),guide=array(),inv=array(),factor=array(),spring=array(),stiff=array()
  const relief=array(),moment=array(),slope=array(),flux=array(),bend=array(),base=array(),free=array()
  let h=0,signature=''
  function prepare(width,tension,depth){
    const key=[width,tension,depth].join('/')
    if(signature===key)return
    signature=key
    h=width/(N-1)
    for(let j=0;j<M;j++)for(let i=0;i<N;i++){
      const n=j*N+i,x=(i-(N-1)/2)*h,y=j*H+2
      const grain=noise(x/2.26+5.1,y/3.5,seed)
      axis[n]=.24*Math.tanh(x/3)+.09*noise(x/5,y/6,seed+43)
      const thick=1+.22*grain+.08*noise(x/4.7,y/5.3,seed+7)
      // The muscle pads are supported at the sides. The mobile strip
      // widens from the nasal root towards the forehead.
      const throat=lerp(.72,1.12,ease(clamp((y-3)/16,0,1)))
      const pad=ease(Math.min(1,Math.abs(2*i/(N-1)-1)/throat))
      relief[n]=.055*noise(x/2.4,y/4.6,seed+23)+.022*grain
      // Only the upper-lid chart has an anatomical insertion. Seed an
      // inward bend there. Without compression the deflection stays zero.
      if(insertion){
        const dist=(x-.28*grain)/.86
        relief[n]-=insertion*Math.exp(-dist*dist)*(.87+.16*grain)
      }
      stiff[n]=(.98+2.6*pad)*thick
      bend[n]=.016*thick**3*(.6+.55*tension)
      base[n]=(.009+.16*pad*pad+.018*ease(clamp((y-13)/8,0,1)))*(1+.25*noise(x/3,y/4,seed+12))/depth
      spring[n]=.014-.01*pad
      free[n]=1-ease(clamp((pad-.13)/.57,0,1))
      if(i>0&&i<N-1){
        // Factor the horizontal balance matrix once per rest material.
        inv[n]=1/(stiff[n-1]+stiff[n]+h*h*(spring[n]+.026)-stiff[n-1]*factor[n-1])
        factor[n]=stiff[n]*inv[n]
      }
    }
  }
  function solve(edges,width,tension=.72,depth=1){
    const ny=M-1,nx=N-1
    prepare(width,tension,depth)
    const ih=1/h,ih2=ih*ih,iy2=1/(H*H)
    w.fill(0);speed.fill(0)
    // Anchor the skin at both insertions. The intermediate layer provides
    // distributed shear resistance, letting the bridge move across x=0.
    for(let j=0;j<M;j++){
      const k=j*8
      for(let i=0;i<N;i++){
        const a=i/nx,n=j*N+i
        u[n]=lerp(edges[k],edges[k+4],a)
        v[n]=lerp(lerp(edges[k+1],edges[k+5],a),lerp(edges[k+3],edges[k+7],a),1.3*a*(1-a))
        guide[n]=lerp(edges[k+2],edges[k+6],a)*(.2+.8*(2*a-1)**2)
      }
    }
    // Even exaggerated brow lifts must leave room between rows. Project
    // both ways so the fixed upper and lower boundaries stay in place.
    for(let n=N;n<size-N;n++)v[n]=Math.max(v[n-N]-.55*H,v[n])
    for(let n=size-N-1;n>=N;n--)v[n]=Math.min(v[n+N]+.55*H,v[n])
    const dt=Math.min(.94,3.42*h**4)
    const prestretch=.007+.006*tension
    for(let it=0;it<=iterations;it++){
      let buckling=false
      // Geometric shortening from the actual slope of each edge in 3D.
      // Eliminate in-plane extension by solving a tridiagonal system on
      // each line of material. Row-to-row shear couples adjacent lines.
      for(let j=1;j<ny;j++){
        const lo=j*N,hi=lo+nx
        for(let n=lo;n<hi;n++){
          const dz=w[n+1]-w[n],dr=relief[n+1]-relief[n],dy=v[n+1]-v[n]
          slope[n]=(dz+dr)*ih
          const geometric=.5*ih2*(dz*(dz+2*dr)+dy*dy)
          // The shallow-shell approximation overestimates shortening
          // on steep banks. Saturate before an edge could turn over.
          strain[n]=geometric<.32?geometric:.32+.24*(geometric-.32)/(geometric-.08)
          flux[n]=stiff[n]*strain[n]
        }
        let prev=u[lo]
        for(let n=lo+1;n<hi;n++){
          const shear=.013*(u[n-N]+u[n+N])
          const rhs=h*h*(spring[n]*guide[n]+shear)+h*(flux[n]-flux[n-1])
          prev=u[n]=(rhs+stiff[n-1]*prev)*inv[n]
        }
        for(let n=hi-1;n>lo;n--)u[n]+=factor[n]*u[n+1]
        for(let n=lo;n<hi;n++){
          const e=strain[n]+(u[n+1]-u[n])*ih
          strain[n]=e
          const stress=stiff[n]*(e+prestretch)
          if(stress<0)buckling=true
          const tilt=(w[n+1]-w[n])*ih
          const steep=Math.max(0,Math.abs(tilt)-.61)
          // Rising resistance to shear in the supporting tissue when
          // an edge tilts sharply. This keeps coarse triangles ordered.
          flux[n]=stress*(stress<0?slope[n]:tilt)+.34*tilt*steep*steep
          if(n>lo){
            const curvature=(w[n+1]+w[n-1]-2*w[n])*ih2
            // Outward bends stretch the outer fibres. Inward bends
            // are less resistant as these fibres shorten.
            moment[n]=bend[n]*curvature/(1+.42*Math.max(0,curvature))
          }
        }
      }
      // Finish with the in-plane solve matching the final geometry.
      if(it===iterations||(!it&&!buckling))break
      // Normal force = membrane stress + bending + transverse tension
      // + reaction of the soft bed. Damped iterations are solver time.
      for(let j=1;j<ny;j++)for(let i=1;i<nx;i++){
        const n=j*N+i
        const membrane=(flux[n]-flux[n-1])*ih
        const bending=(2*moment[n]-moment[n-1]-moment[n+1])*ih2
        // Tension along the local fibre axis. The off-axis term couples
        // diagonal neighbours, so a forming fold need not follow a column.
        const a=axis[n]
        const dxy=(w[n+N+1]-w[n+N-1]-w[n-N+1]+w[n-N-1])*(.25*ih/H)
        const vertical=.087*(iy2*(w[n-N]+w[n+N]-2*w[n])+2*a*dxy+
          a*a*ih2*(w[n+1]+w[n-1]-2*w[n]))
        const compression=-.5*(strain[n-1]+strain[n])
        const bed=base[n]*(2.1*Math.max(0,compression-prestretch)-w[n])-.19*w[n]*w[n]*w[n]/depth
        speed[n]=clamp(.74*speed[n]+dt*free[n]*(membrane+bending+vertical+bed),-.08,.08)
      }
      for(let n=N;n<size-N;n++)w[n]=clamp(w[n]+speed[n],-.86,.86)
    }
  }
  function clear(){
    u.fill(0);v.fill(0);w.fill(0);strain.fill(0)
  }
  return {solve,clear,u,v,w,strain}
}
