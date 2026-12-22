import {createVolume} from './ref515/src/render/volume.js'
import {defaults as tissueDefaults} from './ref515/src/config.js'
import {naturalLids,orbitalSurface} from './natural-lids.js'
import {cornea} from './optics/cornea.js'
import {linkLips,upperSupport} from './orbicularis.js'
import {glabellaDefaults,sculptGlabella} from './glabella.js'
import {lowerLipDefaults} from './lower-lip.js'
import {upperLipDefaults} from './upper-lip.js'
import {sculptMalar} from './malar.js'
import {medialLift,browLift,browDown,pressures,inflate,noseAction} from './mimic.js'
import {ridgeDefaults,sculptRidge} from './supraorbital.js'
import {browDefaults} from './brow-shape.js'
import {eyeRestDefaults,eyePlacement} from './eye-rest.js'
import {blendLowerLid} from './infraorbital.js'
import {makeMedialCanthus} from './medial-canthus.js'
import {incisorTips} from './lip-bite.js'
import {lipDefaults} from './lip-pose.js'
import {canthusDefaults,rimSupport,lateralWall,cornerVertices,wrapCanthus} from './canthus.js'
import {sculptVault,vaultDefaults,vaultDimensions,seatFrontalis} from './vault.js'
import {templeSurface} from './temple-surface.js'
import {roundTemples} from './temples.js'
import {recruitMouth} from './perioral.js'
import {pullCorners} from './traction.js'
import {oralBorder} from './lining.js'
import {createNostrils} from './nostrils.js'
import {noseDefaults,sculptNose} from './nose.js'
import {surface} from './subdivide.js'
import {applyMasculine,applyMasculineFrame} from './masculine.js'
import {shapeAuricles} from './auricle.js'
import {placeMouth,mouthPositionDefaults} from './mouth-position.js'
import {mouthDefaults,relaxMouth} from './mouth.js'
import {fitTeeth} from './dentition.js'
import {smileMuscles,rightWeight,blend,muscleDefaults} from './smile-muscles.js'
import {fatDefaults} from './adipose.js'
import {cheekGlide} from './soft-tissue.js'
import {cheekPatch,mechanicalDefaults} from './cheek.js'
const clamp=x=>Math.min(1,Math.max(0,x))
const ramp=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
const bell=x=>Math.exp(-x*x)
export const identity={...glabellaDefaults,...ridgeDefaults,...eyeRestDefaults,lidTransition:1,innerRim:1,...vaultDefaults,...canthusDefaults,...noseDefaults,...mouthPositionDefaults,masculine:0,earSize:0,earFlare:0,earLobe:0,earPlane:1,sideTurn:1,turnStart:0,templeInset:1,faceOval:1,radixFlow:1,spacing:60,zygoma:0,malarRound:1,malarHeight:-4.5,jaw:-.24,chin:-.28,arch:-.28,bridge:-.22,tip:-.18,ala:-.14,temple:0,templeRound:1,templeBlend:1,depth:0,size:.89,opening:.87,fullness:.04,toothSize:.94,toothLength:0,toothVariation:.5}
export const neutral={smileClose:0,headYaw:0,headPitch:0,headRoll:0,lipBite:0,puffL:0,puffR:0,chinLift:0,rollUpper:0,rollLower:0,lipSeal:0,frown:0,lift:0,smile:0,cheek:0,part:0,blink:0,jawOpen:0}
export const defaults={neckMode:'rigid',...upperLipDefaults,...lowerLipDefaults,perioralMobility:1,...browDefaults,smileStyle:'direct',restraint:.82,lipTransfer:.72,...identity,...neutral,...mouthDefaults,...mechanicalDefaults,...fatDefaults,...muscleDefaults,iris:.51,pupil:.54,limbus:.76,x:0,y:0}

// Shift the acute folds of the atlas towards the enlarged Nova aperture.
// Contact with the lower rim must follow changes in height, not just width.
export function ocularSupport(name,a,c,eyes){
  if(name.startsWith('Major alar cartilage')){
    for(let i=0;i<a.length;i+=3){
      const falloff=ramp(-28,-34,a[i+1])*ramp(3,8,Math.abs(a[i]))
      a[i+1]+=1.7*falloff
    }
    return
  }
  const plate=name.includes('tarsus')
  if(!(plate||name.includes('Palpebral part')||name.includes('Lateral rectus')))return
  const eye=eyes[name.endsWith('.l')?1:0], [cx,cy,cz]=eye.center
  for(let i=0;i<a.length;i+=3){
    const dx=a[i]-cx,dy=a[i+1]-cy,dz=a[i+2]-cz
    if(name.includes('Lateral rectus')){
      a[i+2]-=1.85*ramp(0,4,dz)
      continue
    }
    const scale=1+.1*c.size
    const lift=(.68+1.9*c.opening)*ramp(14,4,Math.abs(dy))
    const d=dy+Math.tanh(dy*.65)*lift
    const contact=Math.sqrt(Math.max(0,(eye.radius+(plate?.17:.61))**2-(scale*dx)**2-d*d))
    a[i]=cx+scale*dx
    a[i+1]=cy+d
    a[i+2]=cz+Math.max(dz-1.6,contact)
  }
}

// Continuous lattice shared by every layer. The handles are taken from the
// registered bone/cartilage surfaces, not from a screen-space depth mask.
export function structure(data,c){
  const landmarks=data.landmarks
  const malar=sculptMalar(c,landmarks['Zygomatic bone.l'][0])
  const [,,fr]=landmarks['Frontal bone'][3]
  const [,jy]=landmarks.Mandible[0], [,by]=landmarks['Nasal bone.l'][0]
  const [ax,ay,az]=landmarks['Major alar cartilage.l'][0]
  const spacing=c.spacing/2-28.52
  const nasal=sculptNose(c),vault=sculptVault(c),browRim=sculptRidge(c),glabella=sculptGlabella(c)
  // A larger aperture needs more support at the lateral rim.
  const wall=c.subject==='cyclops'?0:c.orbitalWall*(.32+.68*ramp(.08,.88,c.size))
  return function deform(src,out){
    for(let i=0;i<src.length;i+=3){
      const x=src[i],u=Math.abs(x),s=Math.sign(x),y=src[i+1],z=src[i+2]
      const front=ramp(-85,-8,z)
      const orbit=front*ramp(2,17,u)*ramp(69,43,u)*ramp(46,12,Math.abs(y))
      const mand=bell((y-jy)/37)*ramp(-85,-22,z)
      const low=ramp(-38,-94,y)*ramp(-70,4,z)
      const ridge=bell((y-20)/19)*bell((u-19)/28)*bell((z-fr)/40)
      const nose=ramp(5,26,z)*bell((y-by+5)/26)*bell(x/13)
      const wing=bell((y-ay)/13)*bell((u-ax)/13)*bell((z-az)/21)
      const tip=bell((y-ay+3)/16)*bell(x/16)*ramp(15,41,z)
      let ux=u+spacing*orbit+c.jaw*9*mand*ramp(0,43,u)
      ux+=c.ala*3.4*wing*ramp(0,12,u)+c.temple*5*ramp(38,70,u)*bell((y-20)/54)
      out[i]=s*ux
      out[i+1]=y-7*c.chin*low-.9*c.tip*tip
      out[i+2]=z+3.8*c.arch*ridge+4.4*c.bridge*nose+6*c.tip*tip+1.6*c.jaw*mand
        +1.4*c.chin*low-2.6*c.depth*orbit*bell(y/16)-3*c.temple*ramp(34,66,u)*front
      malar(x,y,z,out,i)
      const support=rimSupport(x,y,z,wall)
      roundTemples(x,y,z,out,i,c.templeRound,c.earPlane*(1-.38*support),c.sideTurn*(1-.6*support),c.turnStart,c.templeInset,c.faceOval)
      lateralWall(x,y,z,out,i,wall)
      nasal(x,y,z,out,i)
      if(vault)vault(x,y,z,out,i)
      browRim(x,y,z,out,i)
      glabella(x,y,z,out,i)
      blendLowerLid(x,y,z,out,i,c)
    }
  }
}

function unpack(length,pairs){
  const a=new Float32Array(length)
  for(let i=0;i<pairs.length;i+=4)for(let k=0;k<3;k++)a[3*pairs[i]+k]=pairs[i+k+1]/100
  return a
}
export function createRig(data) {
  const orbitVolume=createVolume()
  orbitVolume.version=0
  const sub=surface(data),nostrils=createNostrils(data,sub)
  data.tri=sub.tri
  const medial=makeMedialCanthus(data,sub)
  const material=sub.apply(data.positions).slice()
  const orbit=orbitalSurface(material)
  const corners=cornerVertices(material)
  const tensionBands=linkLips(material,data.tri)
  const rim=oralBorder(data.tri),cornerIds=[rim[116],rim[52]]
  const p=new Float32Array(data.positions), rest=p.slice(), posed=p.slice()
  const d=Object.fromEntries(Object.entries(data.sources).map(([k,a])=>[k,unpack(p.length,a)]))
  const glide=cheekGlide(data),fair=templeSurface(data)
  const w=data.weights, groups=[]
  const eyes=[-1,1].map(s=>{
    const loops=s<0?data.right:data.left
    const ring=sub.refine(loops[4]), edge=(start,end,step)=>{
      const ids=[]
      for(let j=start;;j+=step){
        ids.push(ring[(j+ring.length)%ring.length])
        if(j===end)break
      }
      return s<0?ids.reverse():ids
    }
    const a=edge(88,140,1),b=edge(88,28,-1)
    return {s,loops,upper:a,lower:b,center:new Float32Array(3),radius:15}
  })
  // Lid rows follow the same contact seam at full closure, including the wet
  // edge. The inner return of the socket stays inside the sphere.
  function lids(eye,blink,gaze,squint,wide=0){
    const {loops,center:[cx,cy,cz],radius:r}=eye
    for(let row=0;row<7;row++)for(let j=0;j<28;j++){
      const i=loops[row][j]*3, x=posed[i]-cx
      const upper=j<8||j>=22
      const w=ramp(1.02,.37,Math.abs(x)/r)
      const u=clamp(x*eye.s/r*.5+.5)
      const seam=cy-2.8-1.6*w+2.3*u
      const follow=[.12,.42,.8,1,1,1,.95][row]
      const by=posed[i+1]+(upper?1:.55)*gaze*w*follow+((upper?-1.24:2.55)*squint+(upper?2.45:-.64)*wide)*w*follow
      const overlap=row===3?.24:row>=4?.74:0
      const target=seam+(upper?-1:1)*overlap*w
      posed[i+1]=by+(target-by)*blink*follow
      // Constrain the outer tissue to clear the globe, and keep the margin
      // attached across changes in palpebral aperture and gaze.
      const dy=posed[i+1]-cy
      const rr=r+[2.1,2.1,1.8,1.25,.48,-.14,-1.05][row]
      const contact=cz+Math.sqrt(Math.max(0,rr*rr-x*x-dy*dy))
      const attach=[0,.18,.48,.76,.93,1,.95][row]*ramp(1.02,.67,Math.abs(x)/r)
      const z=posed[i+2]*(1-attach)+attach*contact
      posed[i+2]=row>=5?z:Math.max(z,contact)
    }
  }
  const sockets=eyes.map(e=>({...e,center:e.center.slice()}))
  let tips,support,placeEyes,dimensions,signature=''
  function shape(c){
    const current=[c.subject,...Object.keys(identity).map(k=>c[k])].join('/')
    if(signature===current)return false
    signature=current
    const warp=structure(data,c)
    warp(p,rest)
    applyMasculine(p,rest,c.masculine)
    shapeAuricles(p,rest,c)
    for(const eye of eyes){
      warp([eye.s*28.52,.07,.03],eye.center)
      eye.center[1]-=.65
      eye.radius=14.75+1.12*c.size
    }
    for(let k=0;k<p.length;k+=3){
      const i=k/3, x=p[k],y=p[k+1],z=p[k+2]
      const fat=w.fat[i]/255
      rest[k]+=Math.sign(x)*fat*1.6*c.fullness
      rest[k+1]+=fat*.6*c.fullness
      rest[k+2]+=fat*4*c.fullness
      for(let t=k;t<k+3;t++){
        rest[t]+=c.size*d.wide[t]+c.opening*d.open[t]-.054*d.lips[t]+.13*d.press[t]
      }
    }
    for(const g of groups){
      warp(g.base,g.rest)
      applyMasculineFrame(g.base,g.rest,c.masculine)
      if(g.mesh.name.startsWith('Frontalis muscle'))seatFrontalis(g.base,g.rest)
      ocularSupport(g.mesh.name,g.rest,c,eyes)
    }
    for(const [j,e] of eyes.entries()){
      sockets[j].center.set(e.center)
      sockets[j].radius=e.radius
    }
    placeEyes=eyePlacement(c,sockets,eyes)
    if(placeEyes)for(const g of groups)placeEyes(g.base,g.rest)
    dimensions=vaultDimensions(groups,eyes)
    fitTeeth(groups,c)
    tips=incisorTips(groups,c)
    support=upperSupport(groups)
    return true
  }
  let mouthReference,patch,bindKey,unplaced
  function pose(c,frame){
    if(!mouthReference){
      shape({...defaults,malarRound:0,malarHeight:0,templeRound:0,earPlane:0,sideTurn:0,templeInset:0,faceOval:0,orbitalWall:0,canthusWrap:0,canthusTilt:0,radixFlow:0})
      mouthReference=sub.apply(rest).slice()
      patch=cheekPatch(mouthReference,data.tri)
      signature=''
    }
    const changed=shape(c)
    const binding=[c.lowerSeat,c.lowerEversion,c.lowerSulcus,c.upperSeat,c.upperTubercle,c.upperBorder,c.mouthWidth,c.mouthCorners,c.mouthCurve,c.upperLip,c.lowerLip,
      c.cupid,c.protrusion,c.cornerRoll,c.restHeightLeft,c.restHeightRight,c.lipBalance,c.smileBias,c.philtrumDepth,c.philtrumWidth,c.philtrumLength,c.philtrumRidge].join('/')
    if(changed||binding!==bindKey){
      // The reference is the sculpted, unsmiling face, including its
      // asymmetry and nasal lining. Capture before the buffer is reused.
      posed.set(rest)
      fair(posed,Math.max(0,Math.min(1.3,c.templeBlend??1)))
      nostrils.shape(posed,c,rest)
      const base=sub.apply(posed)
      // A character can first be loaded halfway through a smile. Clear
      // delayed drives as well as the instantaneous muscle channels.
      relaxMouth(base,mouthReference,{...c,...neutral,...lipDefaults,mouthOpen:0,smileTracks:null,
        skinPull:0,fatPull:0,fatCheek:0},data.tri)
      patch.bind(base)
      bindKey=binding
    }
    const {mimic:m,part}=c
    const action=smileMuscles(c),{left:L,right:R}=action
    for(let i=0;i<rest.length;i+=3){
      const n=i/3,x=p[i],s=Math.sign(x),u=Math.abs(x),y=p[i+1]
      const frown=m?browDown(m,x):c.frown,lift=m?browLift(m,x):c.lift
      const t=rightWeight(x),smile=blend(L.muscle,R.muscle,t),cheek=blend(L.pad,R.pad,t)
      const corr=w.corr[n]/255,pro=w.pro[n]/255,orb=w.orb[n]/255,zygo=w.zygo[n]/255,fat=w.fat[n]/255
      const medial=ramp(39,12,u)*ramp(0,11,u)*ramp(0,14,y)
      const front=w.frontal[n]/255
      const close=x<0?frame.left.blink:frame.right.blink
      const pulling=smile*zygo*ramp(-12,-47,y)
      const pad=cheek*fat*ramp(1,-15,y)
      const follow=.24*smile+.76*blend(L.surface,R.surface,t)
      for(let k=i;k<i+3;k++)posed[k]=rest[k]+.67*frown*d.brow[k]+.67*lift*d.raise[k]+.53*follow*d.smile[k]
        +.15*part*d.lips[k]+.13*cheek*d.squint[k]+.36*close*(d.closureL[k]+d.closureR[k])
      // Traction at the insertion of the upper lip elevators. This is
      // tangential motion only, stopping at the rim of the nose.
      const elevator=blend(L.upper,R.upper,t)
      const lipPull=y< -27&&y> -57&&u<34&&elevator?
        (elevator/(.84+.32*elevator))*ramp(7,20,p[i+2])*ramp(-27,-43,y)
          *ramp(-57,-47,y)*ramp(33,16,u)*ramp(13.5,19.5,u):0
      // Medial brow moves inwards as well as down. The canthi, nasal
      // root and tail remain free of this extra tangential motion.
      const pinch=m&&frown&&u<40&&y>5&&y<41&&p[i+2]>5?
        frown*bell((u-16)/13)*ramp(0,9,u)*ramp(40,29,u)*ramp(5,15,y)*ramp(41,21,y)*ramp(5,18,p[i+2]):0
      const medialRise=m?medialLift(m,x,y,p[i+2]):0
      posed[i]+=s*(1.9*pulling+1.05*pad-3.15*corr*medial*frown+1.2*lipPull-2.15*pinch-.20*medialRise*ramp(0,10,u))
      posed[i+1]+=1.7*lipPull+3.45*pad+1.55*pulling+cheek*orb*ramp(1,-15,y)*1.1-3.35*pro*frown+front*lift+medialRise
      posed[i+2]+=(1.05+.43*cheek)*pad-1.45*pulling+.82*frown*corr*medial+.57*pro*frown+.5*orb*close
    }

    for(const e of sockets){
      const side=e.s<0?frame.left:frame.right
      const squint=e.s<0?L.eye:R.eye
      lids(e,Math.max(side.blink,c.blink),side.y*3.25,Math.max(squint,side.squint??0),side.wide)
      if(c.originEye&&c.subject!=='cyclops'){
        naturalLids(posed,e,c,frame,Math.max(squint,side.squint??0))
        eyes[e.s>0?1:0].curve=e.curve
        eyes[e.s>0?1:0].drive=e.drive
      }
    }
    if(c.subject!=='cyclops'){
      if(L.skin||R.skin||L.pad||R.pad)glide(posed,rest,c.skinGlide??1)
      if(m&&(m.noseLift||m.sneerL||m.sneerR))for(let i=0;i<posed.length;i+=3)noseAction(posed,i,m)
      fair(posed,Math.max(0,Math.min(1.3,c.templeBlend??1)))
      nostrils.shape(posed,c,rest)
    }
    if(c.originEye&&c.subject!=='cyclops'){
      const config=orbitVolume.config={...tissueDefaults,...c.sculpt515,
        opening:Math.max(.12,Math.min(1.68,1+.36*c.opening)),distance:c.spacing,
        skinTension:c.skinTension??tissueDefaults.skinTension,skinViscosity:c.skinViscosity??tissueDefaults.skinViscosity}
      // The reference membrane uses a 9.05 mm brow pad at unit gain
      // (browProfile). Apply the same offset in mm to the head, support
      // and pad, retaining independent per-side sculpture on top.
      const dz=Math.max(-2,Math.min(5,c.ridgeProjection??ridgeDefaults.ridgeProjection))-ridgeDefaults.ridgeProjection
      const dy=Math.max(-5,Math.min(7,c.ridgeHeight??ridgeDefaults.ridgeHeight))
      config.browHeight+=dy
      config.browHeightR+=dy
      config.browProjection+=dz
      config.browPad=Math.max(0,config.browPad+dz/9.05)
      config.browPadR=Math.max(0,config.browPadR+dz/9.05)
      if(orbitVolume.update({...frame,time:frame.time??0},config))orbitVolume.version++
    }
    const result=sub.apply(posed)
    if(c.subject!=='cyclops'){
      relaxMouth(result,mouthReference,c,data.tri,action,tips,rim)
      recruitMouth(result,mouthReference,c,action)
      pullCorners(result,mouthReference,c)
      const [puffL,puffR]=pressures(c)
      if(puffL||puffR)for(let i=0;i<result.length;i+=3)inflate(result,i,result[i]<0?puffL:puffR)
      tensionBands(result,c,action,rim,support)
      patch.apply(result,c)
      wrapCanthus(sockets,result,c,corners)
    }
    // Both models sample this return from the same moving lid rings.
    medial(sockets,result,c)
    if(placeEyes)placeEyes(material,result)
    for(const e of eyes)e.cap=cornea(e,c,e.s<0?frame.left:frame.right)
    if(c.originEye&&c.subject!=='cyclops')orbit.fit(eyes,result,c,frame,orbitVolume)
    // An expression-dependent compression fold at the contracting midline.
    if(m?m.browDownL||m.browDownR:c.frown>0)for(let i=0;i<result.length;i+=3){
      const x=Math.abs(result[i]),y=result[i+1],z=result[i+2]
      if(x>15||y<0||y>38||z<12)continue
      const frown=m?browDown(m,result[i]):c.frown
      const arc=3.1+.13*(y-12)
      result[i+2]+=frown*frown*ramp(12,21,z)*(.6*bell((x-arc-2.5)/2.3)-.76*bell((x-arc)/1.4))*bell((y-20)/9)
    }
    // Lining is generated from the same unplaced edge, then moves
    // through the same coordinate field as the outer skin exactly once.
    let oralPositions=result
    if(c.subject!=='cyclops'&&(c.mouthX||c.mouthY||c.mouthZ)){
      unplaced??=new Float32Array(result.length)
      unplaced.set(result)
      oralPositions=unplaced
      placeMouth(result,c)
    }
    return {positions:result,oralPositions,changed}
  }
  return {orbitVolume,pose,shape,eyes,groups,sub,rest,medialMask:medial.mask,get dimensions(){return dimensions},nostrils,cornerIds,get tissue(){return patch}}
}
