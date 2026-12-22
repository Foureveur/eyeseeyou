// Four material volumes. X is positive towards the temple in EACH eye,
// Y points to the brow and Z points towards the camera. Units are mm.
import {stamp} from '../cranial.js'
import {bySide,keyFor,pointKeys,browKeys} from '../config.js'
import {HZ} from '../presence/math.js'
import {outerSupport} from './face.js'
import {shellZ,socketOffset} from './membrane.js'
import {contour} from './contour.js'
import {solid,nx,ny,nz,row,layer,crest,flank} from './solid.js'
import {project,volumeRows,volumeColumns} from './project.js'
import {browProfile} from './brow.js'
import {driveFibres} from './fibres.js'
import {readStrain} from './strain.js'
export {nx,ny,nz,crest}

const sat=x=>Math.max(0,Math.min(1,x))
const ramp=x=>{const t=sat(x);return t*t*(3-2*t)}
const mix=(a,b,u)=>a+(b-a)*u
const bell=x=>Math.exp(-x*x)
const step=1/120
const geometryKeys=[...browKeys.filter(k=>k!=='browHair'),...pointKeys]
const pose=(g,s)=>({x:g.x*s,y:g.y,blink:g.blink,upper:g.upper,lower:g.lower})
export function obstacle(g,c,depth){
  const ax=g.x*28*Math.PI/180,ay=g.y*20*Math.PI/180
  const nx=Math.sin(ax)*Math.cos(ay),ny=Math.sin(ay),nz=Math.cos(ax)*Math.cos(ay)
  const r=c.corneaRadius,R=c.globeRadius,b=R+c.apex-r
  return (x,y)=>{
    const d=x*x+y*y,h=shellZ(d,R)
    const q=r*r-(x-nx*b)**2-(y-ny*b)**2
    const offset=socketOffset(d,R,depth)+outerSupport(x,c)
    if(q<=0)return h+offset
    const cap=b*nz+Math.sqrt(Math.max(.001,q))
    const facing=(nx*x+ny*y+nz*h)/Math.sqrt(d+h*h)
    return offset+mix(h,cap,ramp((cap-h+.19)/.37)*ramp((facing-.48)/.30)*ramp(q/(.14*r)))
  }
}
export function surfaceZ(x,y,g,c,side=1){
  return obstacle(g,c,c[keyFor(c,'globeDepth',side)])(x,y)
}

// Continue each column of the aperture out to the surrounding face.
// A reference body is constructed once, independent of gaze and closure.
// Translating a column in Y or bending it in Z does not change its rest mass.
function prepare(lid,shape,anatomy,c,profile){
  const dir=lid.dir,upper=dir>0
  const depth=(.45+.55*anatomy.fold[0]/.85)*c.tissueDepth
  lid.inertia=Math.min(1,depth)**1.6
  const span0=upper?15.3:11.4
  const base=lid.material
  for(let i=0;i<nx;i++){
    const aperture=(i-flank)/(nx-1-2*flank)
    const t=2*sat(aperture)-1,corner=shape.mid+t*shape.half
    // A shared midline in face coordinates. Preserve a little room
    // for the elements if an extreme aperture crosses that plane.
    const edge=t<0?Math.min(-c.distance/2,corner-.14):Math.max(26,corner+5)
    const q=Math.max(0,flank-i,i+flank+1-nx)/flank
    // More samples near the highest curvature, at the dorsal midline.
    const x=mix(corner,edge,t<0?q+.065*Math.sin(Math.PI*q):q)
    const [line,U,L]=shape.section(t)
    // Keep the lash boundary, but let the tissue turn onto the face
    // several millimetres before the corner instead of hinging there.
    const outside=Math.abs(x-corner)
    const flankBlend=ramp(outside/4.5)
    const lateral=mix(ramp((Math.abs(t)-.58)/.89),1,t<0?ramp(outside/6.4):flankBlend)
    const bone=profile.column(x)

    const medial=t<0?bone.root:0
    const seam=mix(mix(line,0,ramp(outside/9)),-shape.cy,medial)
    const y0=seam+(upper?.88*U:-.92*L)
    const gate=Math.max(0,1-t*t)
    const width=span0*(.93+.07*gate)
    const arc=shape.opening*gate
    const room=.82*L,aim=.99*c.closedDome
    const bow=aim*room/Math.sqrt(aim*aim+room*room+.0001)*gate*gate
    // Keep room for a moving margin even if an extreme brow passes through it.
    const span=upper?Math.max(4,bone.y-y0):width
    const front=upper?Math.max(10,26-y0-span-shape.cy*medial):0
    // The tarsal attachment stays on the contour. A wider fan of soft
    // tissue transmits the squeeze on both sides of that attachment.
    const tip=shape.mid+(t<0?-shape.half:shape.half)
    const fan=bell((x-tip)/(t<0?3.65:4.65))*ramp(Math.min(i,nx-1-i)/4)
    lid.columns[i]={x,t,fan,seam,U,L,arc,bow,width,gate,y0,bone,span,lateral,flankBlend}
    for(let j=0;j<ny;j++){
      const v=upper?Math.min(j/crest,1):j/(ny-1)
      const distance=span*v+front*Math.max(0,j-crest)/(ny-1-crest)
      const Y=y0+dir*distance,u=distance/width
      const rim=.86*depth*(.83+.17*gate)
      const thick=upper?
        (1.42+.82*bell((u-.275)/.246)+.28*bell((u-.74)/.26)):
        (1.39+.48*anatomy.fold[3]*bell((u-.29)/.29))
      const bulk=depth*(.78+.22*gate)*thick
      // More material sits between the orbital rim and the forehead.
      // Ramp it up only near the fixed insertion. The core and the skin
      // still use the same nodes all the way up from the eyelash roots.
      const sheet=mix(rim,bulk,ramp(u/.19))
      const support=mix(shellZ(x*x+Y*Y,c.globeRadius),.395*c.globeRadius,medial)+outerSupport(x,c)
      const envelope=bone.depth(Y)
      const space=Math.max(0,envelope-support)
      // Only soft tissue belongs in a material cell. Subtract the fixed
      // part of the arch before computing the reference tetrahedra.
      const clearance=bone.clearance(Y)
      const arch=upper?ramp((v-.27)/.68):0
      // Past the aperture there is no thin lid margin. Both sides of the
      // closed seam share the same unstretched cheek-to-forehead section.
      const tissue=mix(mix(sheet,1.3*depth,flankBlend),1.42,medial)
      const thickness=Math.min(clearance,tissue+Math.max(0,space-tissue)*mix(.26*flankBlend,.74,arch))
      for(let k=0;k<nz;k++){
        const d=k*layer+j*row+i*3
        base[d]=x
        base[d+1]=Y
        base[d+2]=thickness*k/(nz-1)
      }
    }
  }
  // Column X and the scan stay fixed until prepare() runs again.
  // Cache exact samples at stationary rows, including the medial seam.
  lid.seat??=new Float64Array(nx*ny)
  lid.envelope??=new Float64Array(nx*ny)
  lid.sampleY??=new Float64Array(nx*ny)
  lid.sampleY.fill(NaN)
  lid.reference(base)
  lid.limit=Math.min(.39,shape.half/(nx-1-2*flank)*.52)
}

// Millimetres at the two attachments. The inner corner has less freedom.
// Both lids, their lashes and the skin chart share this displacement.
export function cornerDrive(g,gain){
  const squeeze=sat(((.92-.12*g.y)*(1-g.blink)-(1-g.lower))/.27)
  const blink=g.blink*(1-.18*squeeze)
  return [gain*(.065*g.y-.116*blink+.047*squeeze),gain*(.128*g.y+.245*blink+.32*squeeze)]
}

// The edge follows the blink exactly. A graded meridional stretch
// redistributes the same material from the fold into the mobile lid.
// The reciprocal stretch predicts thickness. Actual XYZ positions then
// respond to inertia, shear, pressure and unilateral contact.
function move(lid,g,c,floor,load,reset,dt,deform){
  const {guide:q,material:base,dir}=lid
  // Sample the fixed support once per through-thickness fibre per
  // substep, in material coordinates. The globe moves independently.
  const {seat,sampleY,envelope:surface}=lid
  const upper=dir>0
  for(let i=0;i<nx;i++){
    const {x,t,fan,seam,U,L,arc,bow,width,gate,y0,bone,span,lateral}=lid.columns[i]
    const pull=g.x*.43*t*arc
    const tip=(t<0?g.nasal:g.temporal)*ramp((Math.abs(t)-.54)/.46)*(1-lid.columns[i].flankBlend)
    const line=seam-bow*ramp((g.blink-.2)/.8)+tip
    const y=upper?line+Math.max(0,U+pull)*(1-g.upper):
      line-Math.max(0,L-pull-.45*g.y*arc)*(1-g.lower)
    const extend=Math.max(.82,Math.min(1.23,1+.21*(y-y0)/width))
    const gather=-.065*gate*g.blink
    // During an active squint the malar pad rises into the lower lid.
    // Subtract the travel expected from tracking and passive blinks.
    const lift=(.92-.12*g.y)*(1-g.blink)-(1-g.lower)
    const effort=sat(.94*g.blink+1.92*Math.max(0,lift)+.39*(g.orbicularis??0))
    // Reserve room between rows on a closing lower lid. A hard pull
    // saturates progressively as the thin lateral cells lose slack.
    const action=effort*g.mobility
    const excess=Math.max(0,action-1)
    const pullTip=fan*(action-excess+excess/(1+.91*excess))
    const cheek=upper?0:ramp(lift/.38)*ramp((1-t*t)/.48)*(.77+.21*t)
    // Grade the displacement over the mobile band. Reserve material at
    // the lash line as it crosses the cornea. Velocity and its derivative
    // both die away by the time the tissue reaches the forehead.
    const tuck=load*gate
    const gatherAt=tuck*(.32*sat(c.closedDome)+.05*sat(c.closedDome-1))*(.62+.38*tuck)
    const flatten=tuck*(1-sat(c.closedDome))
    const band=1-.05*tuck-gatherAt
    const follow=Math.max(0,y-y0-.39*span*band)
    for(let j=0;j<ny;j++){
      const index=j*row+i*3
      let Y,stretch,u
      if(upper){
        const v=Math.min(1,j/crest)
        const travel=y-y0-follow
        const m=sat((v-gatherAt)/band)
        let loss=m*m*m*(10+m*(6*m-15)),slope=30*m*m*(1-m)*(1-m)/band
        if(flatten){
          loss=mix(loss,1-(1-v)**2.4,flatten)
          slope=mix(slope,2.4*(1-v)**1.4,flatten)
        }
        Y=base[index+1]+follow+travel*(1-loss)
        stretch=1-travel*slope/span
        u=(base[index+1]-y0)/width
      }else{
        u=j/(ny-1)
        const angle=u*Math.PI
        Y=y-width*extend*(u+gather*Math.sin(angle)/Math.PI)
        // Sine-squared displacement with fixed endpoints. Its derivative
        // changes the thickness predictor, preserving the reference mass.
        const pad=cheek*Math.sin(angle)**2
        Y+=pad
        stretch=extend*(1+gather*Math.cos(angle))-cheek*Math.PI/width*Math.sin(2*angle)
      }
      // Slide the whole fibre towards the slit. No shear of the wet edge,
      // brow insertion or far cheek. Limit the strain on very short spans.
      const reach=upper?crest:ny-1
      const v=j/reach
      const sweep=j&&v<1&&pullTip>.00001?
        pullTip*Math.min(1,span/10)*ramp(v/.25)*(1-ramp((v-.25)/.75)):0
      const X=x+(t<0?.29:-.51)*sweep
      Y+=(upper?-.23:.36)*sweep
      const scale=j===0?1:1+(1/stretch-1)*(.46+.54*c.volumeRigidity)
      let contact=floor(X,Y)
      // The tarsal edge follows the tear film. The more distant rows
      // hang from the orbit and can lift off a receding globe. With a
      // protruding globe the hard constraint below always wins.
      if(g.depth>0&&j){
        const q2=x*x+Y*Y
        const suspension=ramp(u*1.35)*ramp(q2/(c.globeRadius*c.globeRadius))
        contact-=socketOffset(q2,c.globeRadius,g.depth)*suspension*(.34+.63*c.skinTension)
      }
      const point=index/3
      if(sampleY[point]!==Y){
        sampleY[point]=Y
        surface[point]=bone.depth(Y)
        seat[point]=bone.bone(Y)??-Infinity
      }
      const envelope=surface[point],stop=seat[point]
      if(j||lateral){
        // Fit one continuous envelope to the moving globe and stationary
        // skull. The cubic shoulder has zero first and second derivatives
        // at either end. Neither surface is an additional rendered shell.
        const h=base[(nz-1)*layer+index+2]*scale
        const face=envelope-.56*(1-bone.root)*Math.max(0,g.depth)*bell(Y/8.5)*bell(x/9.3)*(1-ramp(j/crest))
        const gap=face-contact-h
        const radius=5.1+1.35*c.skinTension
        const overlap=Math.max(0,1-Math.abs(gap)/radius)
        const shoulder=radius*overlap**3/6*(1-ramp((j/crest-.68)/.32))
        // The lower strip comes to rest on a broad cheek, even directly
        // below the pupil. Keep the driven tear margin free of this lift.
        const cheekSeat=ramp((u-.09)/.73)*sat(c.cheekVolume)
        const weight=mix(lateral,1,upper?ramp((j/crest)/.44):mix(ramp(2*u)*ramp((Math.abs(t)-.45)/.55),1,cheekSeat))
        contact+=(Math.max(0,gap)+shoulder*(1-lateral))*weight
      }
      contact=Math.max(contact,stop)
      for(let k=0;k<nz;k++){
        const a=k*layer+index
        q[a]=X
        q[a+1]=Y
        q[a+2]=contact+base[a+2]*scale
      }
    }
  }
  softenGuide(lid,floor,c.skinTension)
  if(deform)deform(lid,g,floor)
  // A smoothing or brow step can pull the guide back behind the rim.
  // Lift all layers together so even the inversion fallback is admissible.
  for(let i=0;i<layer;i+=3){
    const shift=seat[i/3]-q[i+2]
    if(shift>0)for(let k=0;k<nz;k++)q[i+k*layer+2]+=shift
  }
  // Project the internal surface on the actual moving obstacle. Enforce
  // ordering of the other layers without clamping their lateral motion.
  function constrain(p){
    for(let i=0;i<layer;i+=3){
      p[i+2]=Math.max(p[i+2],seat[i/3],floor(p[i],p[i+1]))
      for(let k=1;k<nz;k++){
        const a=i+k*layer
        p[a+2]=Math.max(p[a+2],floor(p[a],p[a+1])+.015*k,p[a+2-layer]+.015)
      }
    }
  }
  const contract=c.muscles?driveFibres(lid,g,dt,reset):null
  lid.reductions=lid.solve(c,dt,constrain,reset,lid.limit,lid.inertia,false,contract)
  // Cold-start relaxation keeps a still pose close to the moving solution.
  if(reset)for(let it=0;it<3;it++){
    lid.reductions+=lid.solve(c,dt,constrain,false,lid.limit,lid.inertia,true,contract)
  }
}

// A fairing pass on the orbit relaxes the steepest lateral transitions.
// Move each through-thickness fibre as a unit. Since its three nodes have
// identical X and Y in the guide, this shear preserves its signed volumes.
function softenGuide(lid,floor,tension){
  const q=lid.guide,skin=(nz-1)*layer
  const stop=lid.dir>0?crest:ny-1
  const delta=lid.correction??=new Float64Array(nx*ny)
  const amount=.31+.44*tension
  for(let j=1;j<stop;j++)for(let i=1;i<nx-1;i++){
    const a=skin+j*row+i*3
    const u=(q[a]-q[a-3])/(q[a+3]-q[a-3])
    const v=(q[a+1]-q[a-row+1])/(q[a+row+1]-q[a-row+1])
    const along=mix(q[a-1],q[a+5],u),across=mix(q[a-row+2],q[a+row+2],v)
    const wing=ramp((Math.abs(lid.columns[i].t)-.43)/.48)*(1-lid.columns[i].flankBlend)
    const meridian=lid.dir>0?ramp((q[a+1]-3)/5):0
    const target=mix(along,across,.60*meridian)
    const shift=(target-q[a+2])*amount*Math.max(wing,meridian)
    delta[j*nx+i]=shift<0?Math.max(shift,floor(q[a],q[a+1])-q[a-skin+2]):shift
  }
  for(let j=1;j<stop;j++)for(let i=1;i<nx-1;i++){
    const n=j*nx+i
    for(let k=0;k<nz;k++)q[k*layer+n*3+2]+=delta[n]
  }
}

function makeLid(dir){
  return {...solid(dir>0?crest:ny-1),columns:[],material:new Float64Array(layer*nz),dir}
}
function key(c,s,a){
  return [stamp(c),c.muscles,c.symmetry,c.asymmetry,c.distance,c.upperSoftness,c.globeRadius,c.corneaRadius,
    c.apex,c.closedDome,c.tissueDepth,c.volumeRigidity,c.elasticity,c.skinTension,c.skinGravity,...a.shape,
    ...a.fold,...a.arch,...a.join,c.noseBridge,c.noseWidth,c.faceCurve,c.templeDepth,c.cheekVolume,c.templeStart,c.orbitalRim,c.cheekHeight,c.cranialWidth,c.vaultHeight,c.vaultDepth,c.foreheadSlope,c.browProjection,c.orbitScale,...geometryKeys.map(k=>c[keyFor(c,k,s)])].join('/')
}

export function createVolume(deform=null){
  const lids=[makeLid(1),makeLid(-1),makeLid(1),makeLid(-1)]
  const data=new Float32Array(volumeColumns*volumeRows*2*4),drag=new Float32Array(2)
  const previous=[],keys=[],quiet=[0,0],tips=new Float32Array(4)
  let last
  function update(frame,c){
    const tick=Math.round(frame.time*HZ),ticks=tick-last
    last=tick
    let changed=false
    for(let eye=0;eye<2;eye++){
      const side=eye?1:-1
      const old=previous[eye],a=bySide(c,side)
      const current=pose(eye?frame.right:frame.left,side)
      // Changing insertion moves the obstacle during the same substeps
      // as gaze. The rest mass and the velocity history stay intact.
      current.depth=a.globeDepth
      current.mobility=a.canthus[1]
      const shift=cornerDrive(current,current.mobility)
      tips.set(shift,eye*2)
      current.nasal=shift[0]
      current.temporal=shift[1]
      // Optional study. Interpolate the drive in time, never rebuild the rest shape.
      if(deform){
        const b=(eye?frame.right:frame.left).brow
        current.inner=b?.inner??0
        current.body=b?.body??0
        current.tail=b?.tail??0
        current.knit=b?.knit??0
      }
      if(c.muscles){
        const read=k=>frame.state==='sculpture'?0:c[keyFor(c,k,side)]
        const tight=frame.state==='sculpture'?0:Math.max(0,(.915-.12*current.y)*(1-current.blink)-(1-current.lower))
        current.orbicularis=sat(read('orbicularis')+.63*current.blink+2.35*tight)
        current.corrugator=sat(read('corrugator')+.65*(current.knit??0))
        current.frontalis=sat(read('frontalis')+.67*Math.max(0,current.body??0))
      }
      const signature=key(c,side,a),edited=keys[eye]!==signature
      const still=!edited&&Object.keys(current).every(k=>current[k]===old[k])
      if(still&&(ticks===0||ticks>0&&ticks<=HZ*.12&&quiet[eye]>=HZ/2))continue
      const top=lids[2*eye],bottom=lids[2*eye+1]
      if(edited){
        const shape=contour(c,side)
        const profile=browProfile(c,side)
        top.releaseBrow(c.muscles)
        if(!c.muscles)top.fibres=bottom.fibres=null
        prepare(top,shape,a,c,profile)
        prepare(bottom,shape,a,c,profile)
        keys[eye]=signature
      }
      changed=true
      const reset=edited||!c.elasticity||ticks<=0||ticks>HZ*.12
      const steps=reset?1:Math.ceil(ticks/2),dt=reset?step:ticks/HZ/steps
      for(let n=1;n<=steps;n++){
        const g={...current}
        if(n<steps)for(const k in g)g[k]=mix(old[k],current[k],n/steps)
        const floor=obstacle(g,c,g.depth)
        const load=ramp((1-(1-g.blink)*ramp(a.shape[1]/.48)-.37)/.63)
        move(top,g,c,floor,load,reset,dt,deform)
        move(bottom,g,c,floor,load,reset,dt)
        readStrain(top,bottom,g,c,reset,dt)
      }
      const mid=2*layer+Math.round(crest/3)*row+3*((nx-1)/2)+1
      drag[eye]=top.positions[mid]-top.guide[mid]
      project(top,bottom,c,eye,data)
      previous[eye]=current
      quiet[eye]=reset?HZ/2:still?quiet[eye]+ticks:0
    }
    return changed
  }
  return {update,data,drag,lids,tips}
}
