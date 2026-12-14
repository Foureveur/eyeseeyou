import {Presence,HZ} from '../src/presence/index.js'
import {studies} from '../src/presence/mimic.js'

// Record once at the motor frequency. Seeks, slomo and repeated trials all
// sample the exact same virtual visitor, gaze, blink and pupil diameter.
export function sequence(){
  const engine=new Presence({seed:431})
  const still=engine.snapshot({x:0,y:0,pupil:.385,blink:0})
  const frames=[engine.frame]
  let arrival=Infinity
  for(let i=1;i<=Math.ceil(studies.visit.duration*HZ);i++){
    const t=(i-1)/HZ
    const target=t>=.48&&t<4.04?{kind:'face',x:.23-.22*Math.min(1,(t-.48)/.69),y:.02,near:.32}:null
    const frame=engine.step(1/HZ,{target})
    if(frame.state==='alerte'&&arrival===Infinity)arrival=frame.time
    frames.push(frame)
  }
  return {
    arrival,
    sample(t,visit=false){
      const i=Math.round(t*HZ)
      return visit?frames[Math.min(frames.length-1,Math.max(0,i))]:
        {...still,time:i/HZ,mech:{...still.mech,time:i/HZ,seq:i}}
    }
  }
}
