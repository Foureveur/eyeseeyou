import {tractionSide} from './traction.js'
import {nx,ny,count,half} from './cheek-grid.js'
import {smileSpan,sampleSmile} from './smile-cycle.js'
import {smileMuscles} from './smile-muscles.js'

export const fatControls=[
  ['fatMobility','Mobilité de la graisse',0,1.6],
  ['fatViscosity','Viscosité · ms',0,350,1],
  ['fatElasticity','Rappel élastique',.25,2],
  ['fatSkinSlip','Glissement peau / graisse',0,1],
  ['fatMuscleSlip','Glissement graisse / muscle',0,1],
  ['fatCohesion','Cohésion interne',0,2]
]
export const fatDefaults={fatMobility:1,fatViscosity:90,fatElasticity:1,
  fatSkinSlip:.48,fatMuscleSlip:.34,fatCohesion:1}

const cols=(nx+1)/2,rows=(ny+1)/2,N=cols*rows,stride=4*N
const dt=10 // ms in expression time, irrespective of RAF and play speed
const sq=x=>x*x
const clamp=t=>Math.max(0,Math.min(1,t))
function smooth(a,b,x){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}

// Two independent tangential fields on a 4 mm material lattice. The
// kinematic skin and muscle targets are reduced models of the insertions,
// expressed as displacements from rest. Each fat node is tethered to both,
// to its own septa and to adjacent nodes. Backward Euler for
// eta du/dt = Ks(S-u) + Km(M-u) - Kr u + Kc Laplacian(u).
// The normal response is supplied by the volume constraint in cheek.js.
export function mobileLayer(grid){
  const mask=new Float64Array(2*N),rim=mask.slice(),levator=mask.slice(),outward=mask.slice()
  const u=new Float64Array(stride),skin=u.slice(),force=u.slice(),den=mask.slice()
  const offset=new Float64Array(count*3),slip=new Float64Array(count)
  const tangent=new Float64Array(count*6),support=new Float64Array(count)
  let history=[],key='',signal='',generation=0,visible=false
  const stats={left:0,right:0,peak:0,steps:0}

  function bind(p){
    history=[];key='';signal=''
    for(let i=0;i<count;i++){
      const x=i%nx,y=Math.floor(i%half/nx)
      // The registered medial cheek pad tapers towards the modiolus and
      // along the orbital margin. Let the attachment stiffen before the
      // finite grid boundary, so the grid itself never acts as a septum.
      const ax=p[3*i],ay=p[3*i+1]
      const lower=smooth(-31,-56,ay)
      const radius=sq((ax-27.5-2*lower)/(13.8-4.1*lower))+sq((ay+42)/21)
      support[i]=smooth(1.17,.065,radius)*smooth(-21,-33,ay)
      if(!(x%2||y%2)){
        const k=(i>=half?N:0)+x/2+cols*y/2
        const a=p[3*i],b=p[3*i+1]
        mask[k]=Math.sqrt(grid.mobility[i])*(.55+.45*support[i])
        rim[k]=grid.nose[i]+grid.corner[i]
        levator[k]=Math.exp(-sq((a-21)/12)-sq((b+42)/15))
        outward[k]=smooth(-28,-58,b)
      }
      if(!grid.mobility[i])continue
      // Orthonormal material directions follow the sculpted cheek.
      const n=3*i,t=6*i
      let length=0,dot=0
      for(let d=0;d<3;d++){
        tangent[t+d]=p[n+3+d]-p[n-3+d]
        tangent[t+3+d]=p[n+3*nx+d]-p[n-3*nx+d]
        length+=sq(tangent[t+d])
      }
      length=Math.sqrt(length)||1
      for(let d=0;d<3;d++){
        tangent[t+d]/=length
        dot+=tangent[t+d]*tangent[t+3+d]
      }
      length=0
      for(let d=0;d<3;d++){
        tangent[t+3+d]-=dot*tangent[t+d]
        length+=sq(tangent[t+3+d])
      }
      length=Math.sqrt(length)||1
      for(let d=0;d<3;d++)tangent[t+3+d]/=length
    }
  }

  function drivers(c,action){
    const pulls=[tractionSide(c,-1),tractionSide(c,1)]
    const ks=1.5/(1+7*c.fatSkinSlip)
    const km=2.2/(1+7*c.fatMuscleSlip)
    for(let k=0;k<2*N;k++){
      if(!mask[k])continue
      const a=k<N?action.left:action.right
      const g=mask[k],l=levator[k],lower=outward[k],x=2*k
      const {pull,lift:cornerLift}=pulls[k<N?0:1]
      const lift=cornerLift+a.rise*lower
      const sx=(.26+.28*lower)*pull+.078*lift+(1.35+.95*lower)*a.wide+.40*a.deepPad
      const sy=(.40+.21*lower)*lift+.08*pull+(1.95+1.15*lower)*a.deepRaise+.80*l*a.upper
      const mx=(.5+.24*lower)*pull+.1*lift+2.1*a.deepPad+(1.45*lower+.35)*a.wide
      const my=(.66+.23*lower)*lift+.13*pull+(3.25+1.22*lower)*a.deepPad+1.06*a.lift+1.2*l*a.upper
      skin[x]=g*sx;skin[x+1]=g*sy
      force[x]=ks*skin[x]+km*g*mx
      force[x+1]=ks*skin[x+1]+km*g*my
      den[k]=ks+km+c.fatElasticity*(.14+.52*rim[k]+.6*(1-g))
    }
  }

  function solve(c,action,previous,memory){
    drivers(c,action)
    const k=.23*c.fatCohesion
    // Fixed boundary nodes outside the active cheek. Symmetric sweeps
    // avoid a persistent directional bias along either side of the nose.
    if(previous)u.set(previous)
    else u.fill(0)
    for(let j=0;j<4;j++){
      const reverse=j%2!==0
      for(let i=0;i<2*N;i++){
        const a=reverse?2*N-1-i:i
        if(!mask[a])continue
        const D=1/(den[a]+memory+4*k)
        for(let l=2*a;l<=2*a+1;l++){
          const neighbours=u[l-2]+u[l+2]+u[l-2*cols]+u[l+2*cols]
          u[l]=(force[l]+(previous?memory*previous[l]:0)+k*neighbours)*D
        }
      }
    }
    stats.steps++
  }

  function move(c){
    const clock=c.fatClock
    const enabled=!(c.bypassFat||c.bypassTissue)&&c.fatMobility>0&&c.cheekCompression>0
    const dynamic=enabled&&clock&&c.fatViscosity>0
    const goal=dynamic?{...c,smile:clock.smile,cheek:clock.cheek,skinViscosity:0,fatViscosity:0}:c
    const drag=c.cornerFollow??c
    const signature=[drag.cornerLX,drag.cornerLY,drag.cornerRX,drag.cornerRY,enabled,!!dynamic,c.smileStyle,c.restraint,goal.smile,goal.cheek,c.fatViscosity,c.fatElasticity,
      c.fatSkinSlip,c.fatMuscleSlip,c.fatCohesion,c.fatMobility,c.cheekCompression,c.smileDelay,c.smileRelease,
      c.smileLeft,c.smileRight,c.cornerRiseLeft,c.cornerRiseRight,c.zygoLeft,c.zygoRight,c.risoriusLeft,c.risoriusRight,c.levatorLeft,
      c.levatorRight,c.cheekPullLeft,c.cheekPullRight].join('/')
    const tracks=c.smileTracks
    const stamp=[signature,clock?.phase,c.smile,c.cheek,tracks?.left.smile,tracks?.left.cheek,
      tracks?.right.smile,tracks?.right.cheek].join('/')
    if(stamp===signal)return generation
    signal=stamp;generation++
    visible=enabled
    offset.fill(0);slip.fill(0);stats.peak=stats.left=stats.right=0
    if(!enabled)return generation
    if(signature!==key){key=signature;history=[new Float64Array(stride)]}
    if(dynamic){
      // Cache samples in gesture time, never in wall time. Seek/backtrack
      // and the independent left/right clocks follow exactly the same path.
      const duration=smileSpan(goal)
      const time=clamp(clock.phase)*duration/dt
      const hi=Math.ceil(time),lo=Math.floor(time)
      for(let j=history.length;j<=hi;j++){
        const t=Math.min(1,j*dt/duration)
        const action=smileMuscles({...goal,smileTracks:null,...sampleSmile(goal,t)})
        // Let the last part of the release equilibrate before a loop.
        const eta=c.fatViscosity*(1-smooth(.83,1,t))
        solve(c,action,history[j-1],eta/dt)
        history.push(u.slice())
      }
      const mix=hi===lo?0:(time-lo)/Math.min(1,duration/dt-lo)
      for(let i=0;i<stride;i++)u[i]=history[lo][i]+(history[hi][i]-history[lo][i])*mix
      drivers(c,smileMuscles(c))
    }else solve(c,smileMuscles(c),null,0)

    // Interpolate relative motion into the 2 mm material chart. Both
    // contact planes share a moving reference, hence the subtraction of S.
    const gain=c.fatMobility*Math.min(1,c.cheekCompression)
    for(let i=0;i<count;i++)if(grid.mobility[i]){
      const x=i%nx,y=Math.floor(i%half/nx),t=6*i
      const a=2*((i>=half?N:0)+(x>>1)+cols*(y>>1))
      const weight=gain*grid.mobility[i]*support[i]
      for(let d=0;d<2;d++){
        const l=a+d
        let r=u[l]-skin[l]
        if(x%2)r=.5*(r+u[l+2]-skin[l+2])
        if(y%2){
          const j=l+2*cols
          let s=u[j]-skin[j]
          if(x%2)s=.5*(s+u[j+2]-skin[j+2])
          r=.5*(r+s)
        }
        // Finite excursion of the connective tissue springs.
        const travel=weight*2.55*Math.tanh(r/2.55)
        for(let h=0;h<3;h++)offset[3*i+h]+=travel*tangent[t+3*d+h]
      }
    }
    return generation
  }

  function measure(q){
    if(!visible)return
    stats.left=stats.right=0
    for(let i=0;i<count;i++)if(grid.mobility[i]){
      let x=0,y=0
      for(let d=0;d<3;d++){
        const r=offset[3*i+d]-q[3*i+d]
        x+=r*tangent[6*i+d]
        y+=r*tangent[6*i+3+d]
      }
      slip[i]=Math.sqrt(x*x+y*y)
      if(i<half)stats.left=Math.max(stats.left,slip[i])
      else stats.right=Math.max(stats.right,slip[i])
    }
    stats.peak=Math.max(stats.left,stats.right)
  }

  // Project landmarks of the anatomical preview into the same material
  // chart. A depth bias accounts for the skin above the medial fat pad.
  function deformPad(p,i,ref){
    if(!visible)return
    const x=ref[i],u=(Math.abs(x)-.5*(ref[i+2]+5-20)-9)/2,v=(ref[i+1]+74)/2
    if(u<0||v<0||u>=nx-1||v>=ny-1)return
    const a=Math.floor(u),b=Math.floor(v),f=u-a,g=v-b
    const j=3*((x<0?0:half)+b*nx+a)
    for(let d=0;d<3;d++){
      const n=j+d,m=n+3*nx
      const x0=offset[n]+f*(offset[n+3]-offset[n])
      const x1=offset[m]+f*(offset[m+3]-offset[m])
      p[i+d]+=(d===0&&x<0?-1:1)*(x0+g*(x1-x0))
    }
  }

  return {bind,move,measure,deformPad,offset,slip,stats,get enabled(){return visible},
    get version(){return generation},get cacheSize(){return history.length}}
}
