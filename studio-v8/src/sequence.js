import {Euler,Quaternion,Vector3} from 'three'
import {composition,mixShots,projectCamera} from './framing.js'
import {neutral} from './rig.js'
import {frankSmile,sampleSmile} from './smile-cycle.js'

// Direction artistique en temps normalisé. Les deux passages suivent les
// mêmes cadres, avec un retour plus rapide après le contact visuel.
export const sequenceDuration=17_000
export const sequenceStops=[
  [.044,'eye'],[.16,'pair'],[.275,'close'],[.39,'head'],[.47,'neck'],
  [.645,'neck'],[.71,'head'],[.79,'close'],[.87,'pair'],[.975,'eye']
]
const clamp=t=>Math.max(0,Math.min(1,t))
const ease=t=>t*t*t*(10+t*(-15+6*t))
const ramp=(t,a,b)=>ease(clamp((t-a)/(b-a)))
const gesture=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d))

// Monotone cubic Hermite interpolation. Equal samples form a true hold;
// there is no overshoot, and no stop on the way through a middle shot.
function slope(u,v){return u*v<=0?0:2*u*v/(u+v)}
export function sequenceCamera(t,aspect,eyes,side=1){
  const stops=sequenceStops
  const shot=i=>composition(stops[i][1],aspect,eyes,{side})
  if(t<=stops[0][0])return shot(0)
  const k=stops.findIndex(([time])=>t<=time)
  if(k<0)return shot(stops.length-1)
  if(t===stops[k][0])return shot(k)
  const i=k-1,j=Math.max(0,i-1),l=Math.min(k+1,stops.length-1)
  const a=shot(i),b=shot(k),p=shot(j),q=shot(l)
  const start=stops[i][0],finish=stops[k][0],dt=finish-start
  const u=(t-start)/dt,w=u*u*(3-2*u)
  function sample(key,log=false){
    const read=s=>log?Math.log(s[key]):s[key]
    const x=read(a),y=read(b)
    if(x===y)return a[key]
    const v=(y-x)/dt
    const left=i===j?0:slope((x-read(p))/(start-stops[j][0]),v)
    const right=l===k?0:slope(v,(read(q)-y)/(stops[l][0]-finish))
    const result=x+(y-x)*w+u*(1-u)*dt*((1-u)*left-u*right)
    return log?Math.exp(result):result
  }
  return {x:sample('x'),y:sample('y'),z:sample('z'),h:sample('h',true),distance:sample('distance',true)}
}

// Aim at the lens in the sockets' local space. This is the inverse of the
// physical head rotation in app.js, including the offset of the neck pivot.
function fixation(camera,[a,b],yaw,pitch,roll){
  const rad=Math.PI/180
  const q=new Quaternion().setFromEuler(new Euler(-pitch*rad,yaw*rad,roll*rad,'YXZ'))
  const lens=new Vector3(camera.x,camera.y+14,camera.z+camera.distance+44)
  lens.applyQuaternion(q.invert())
  lens.y-=14
  lens.z-=44
  const axis=new Vector3().fromArray(a.center).lerp(new Vector3().fromArray(b.center),.5)
  const {x,y,z}=lens.sub(axis)
  return {x:Math.atan2(x,z)/rad,y:Math.atan2(y,Math.hypot(x,z))/rad,
    near:(b.center[0]-a.center[0])/(2*.097*z)}
}

export function sampleSequence(time,aspect,eyes,base,side=1){
  const t=clamp(time)
  const camera=sequenceCamera(t,aspect,eyes,side)
  const attend=gesture(t,.044,.127,.887,.975)
  const turn=gesture(t,.469,.531,.56,.628)
  const answer=gesture(t,.574,.633,.651,.723)
  const headYaw=side*(21.5*turn-11.4*answer)
  const headPitch=2.2*turn-3.1*answer+1.3*gesture(t,.671,.696,.701,.756)
  const headRoll=side*(-2.6*turn+3.4*answer-.9*gesture(t,.711,.742,.75,.81))
  const aim=fixation(camera,eyes,headYaw,headPitch,headRoll)
  // Eyes precede the head. A short look away, a catch-up saccade, then
  // counter-rotation during the smile keep the gaze near the viewer.
  const glance=side*(-3.9*gesture(t,.081,.086,.129,.135)
    +1.25*gesture(t,.214,.219,.246,.25)
    +14.5*gesture(t,.455,.463,.514,.522)
    -7.5*gesture(t,.574,.58,.599,.605)
    -.85*gesture(t,.841,.846,.875,.88))
  const drop=-1.24*gesture(t,.081,.086,.127,.133)
    -4.5*gesture(t,.303,.31,.334,.341)
    +1.2*gesture(t,.455,.464,.513,.522)
    -1.9*gesture(t,.574,.581,.599,.605)
  // Hold the opening macro through closure and reopening. The camera
  // starts moving 153 ms after both lids have returned to rest.
  const blink=gesture(t,.008,.016,.019,.035)+gesture(t,.174,.18,.181,.192)
    +.77*gesture(t,.438,.444,.445,.455)+gesture(t,.746,.752,.753,.764)
  const smile=sampleSmile({...base,...frankSmile,smileStyle:'direct',smileDelay:0,smileRelease:0},
    clamp((t-.58)/.211))
  const pose={...base,...neutral,...smile,motion:false,neckMode:'fixed',headYaw,headPitch,headRoll,
    x:(attend*(aim.x+.10*Math.sin(t*53))+glance)/28,
    y:(attend*(aim.y+.065*Math.sin(t*71))+drop)/20-.043*blink,
    near:attend*aim.near,blink,lift:.15*gesture(t,.12,.17,.22,.295)+.12*answer,
    pupil:base.pupil*(1+.052*gesture(t,.117,.225,.33,.41)+.078*gesture(t,.485,.613,.699,.862))}
  return {camera,pose}
}

// The controls may be left mid-blink, in a smile, or following a pointer.
// Ease out of the visible pose on play, and back into it on interruption.
// Programmatic seek/stop are synchronous and skip these handles.
const channels=['x','y','near','pupil','mouthOpen',...Object.keys(neutral)]
function mixPose(a,b,u){
  const result={...b}
  for(const k of channels)result[k]=(1-u)*(a[k]??0)+u*(b[k]??0)
  return result
}
function differs(a,b){
  return channels.some(k=>Math.abs((a[k]??0)-(b[k]??0))>.0001)
}

export function installSequence(lab,tray){
  const toggle=document.createElement('button')
  toggle.id='sequenceToggle'
  toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 2.5 13 8 4 13.5Z"/></svg><span>Plan-séquence</span>'
  const pauseButton=document.createElement('button')
  pauseButton.id='sequencePause'
  pauseButton.setAttribute('aria-keyshortcuts','Space')
  const scrub=document.createElement('input')
  Object.assign(scrub,{id:'sequenceTime',type:'range',min:0,max:1,step:.001})
  scrub.setAttribute('aria-label','Progression du plan-séquence')
  for(const node of [scrub,pauseButton,toggle])tray.insertBefore(node,document.getElementById('exitFrame'))
  let session=null,paused=false,pose=null,progress=0,previous=0,lead=0,returning=null
  function buttons(){
    const active=!!session
    document.body.classList.toggle('sequencing',active)
    scrub.hidden=pauseButton.hidden=!active
    toggle.setAttribute('aria-pressed',String(active))
    toggle.setAttribute('aria-label',active?'Arrêter le plan-séquence':'Plan-séquence')
    toggle.title=active?'Arrêter le plan-séquence · Échap':'Lire le plan-séquence'
    toggle.querySelector('path').setAttribute('d',active?'M3 3H13V13H3Z':'M4 2.5 13 8 4 13.5Z')
    toggle.querySelector('span').textContent=active?'Arrêter':'Plan-séquence'
    pauseButton.textContent=paused?'Reprendre':'Pause'
    pauseButton.title=pauseButton.textContent+' · Espace'
  }
  function acquire(){
    if(session)return true
    session=lab.quickViews.suspend()
    if(!session)return false
    lab.controls.enabled=false
    session.base={...lab.c}
    session.side=lab.closeup.side
    const {x,y,near,blink,pupil}=lab.frame
    const smile=lab.smilePhase==null?{}:sampleSmile(lab.c,lab.smilePhase)
    session.initial={...lab.c,...smile,x,y,near,blink,pupil}
    return true
  }
  function render(){
    const {clientWidth:w,clientHeight:h}=lab.canvas
    if(!session||!w||!h)return
    const sample=sampleSequence(progress,w/h,lab.rig.eyes,session.base,session.side)
    let {camera}=sample
    pose=sample.pose
    if(returning){
      const blend=ease(returning.u)
      camera=mixShots(returning.camera,session.previous(),blend)
      pose=mixPose(returning.pose,session.initial,blend)
    }else if(lead){
      const blend=ease(1-lead/850)
      camera=mixShots(session.shot,camera,blend)
      pose=mixPose(session.initial,pose,blend)
    }
    session.camera=camera
    projectCamera(lab,camera)
    scrub.value=progress
    scrub.style.setProperty('--pos',progress*100+'%')
    scrub.setAttribute('aria-valuetext',(progress*sequenceDuration/1000).toFixed(1).replace('.',',')+' secondes')
    lab.refresh({})
  }
  function start(){
    if(!acquire())return false
    returning=null
    const {scale,dx,dy,turn}=lab.closeup
    const centered=!session.interrupted&&lab.quickViews.current==='eye'&&!turn&&scale===1&&!dx&&!dy
    const neutralPose={...neutral,x:0,y:0,near:0,mouthOpen:0,pupil:lab.c.pupil}
    lead=centered&&!differs(session.initial,neutralPose)?0:850
    progress=0
    paused=false
    previous=performance.now()
    buttons()
    render()
    return true
  }
  function pause(){
    if(!session)return
    paused=true
    buttons()
  }
  function resume(){
    if(!session)return start()
    if(progress>=1&&!returning)progress=0
    previous=performance.now()
    paused=false
    buttons()
  }
  function seek(t){
    if(!Number.isFinite(t))throw new RangeError('Instant invalide')
    if(!acquire())return false
    returning=null
    lead=0
    progress=clamp(t)
    pause()
    render()
    return true
  }
  function stop(smooth=false){
    if(!session)return
    if(smooth&&!returning&&session.camera){
      const camera=session.camera,goal=session.previous()
      const delta=Math.abs(Math.log(camera.h/goal.h))
      if(delta>.001||Math.abs(camera.x-goal.x)>.001||Math.abs(camera.y-goal.y)>.001||
         lab.closeup.turn||differs(pose,session.initial)){
        returning={camera,pose,u:0,duration:Math.min(1150,415+310*delta)}
        resume()
        return
      }
    }
    const saved=session
    session=pose=returning=null
    paused=false
    buttons()
    saved.restore()
  }
  function tick(now){
    if(!session||paused)return
    const dt=Math.max(0,Math.min(120,now-previous))
    previous=now
    if(document.hidden)return
    if(returning){
      returning.u=clamp(returning.u+dt/returning.duration)
      if(returning.u===1)return stop()
    }else if(lead)lead=Math.max(0,lead-dt)
    else progress=clamp(progress+dt/sequenceDuration)
    render()
    if(progress===1&&!returning)stop(true)
  }
  toggle.onclick=()=>session?stop(true):start()
  pauseButton.onclick=()=>paused?resume():pause()
  scrub.oninput=()=>seek(scrub.valueAsNumber)
  buttons()
  return {start,pause,resume,seek,stop,tick,resize:render,duration:sequenceDuration,
    get active(){return !!session},get paused(){return paused},get progress(){return progress},get pose(){return pose}}
}
