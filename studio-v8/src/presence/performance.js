// Rendering, replay and the bench all sample the same presence engine.
// These are normalized travel fractions, never angles or PWM instructions.
export const axes=['x','y','TL','TR','BL','BR']
export const isGaze=axis=>axis==='x'||axis==='y'
export const axisDefaults=Object.fromEntries(axes.flatMap(axis=>[
  [axis+'Drive','auto'],[axis+'Manual',isGaze(axis)?0:.9],
  [axis+'Start',0],[axis+'Middle',.5],[axis+'End',1]
]))

const bounded=(value,lo=0,hi=1)=>Math.min(hi,Math.max(lo,value))
const number=(value,fallback)=>Number.isFinite(value)?value:fallback
export function mapOutput(intent,settings={}){
  const values={},travel={}
  for(const key of axes){
    const gaze=isGaze(key),manual=settings[key+'Drive']==='manual'
    const raw=manual?settings[key+'Manual']:intent[key]
    const v=bounded(number(raw,0),gaze?-1:0,1)
    values[key]=v
    const u=gaze?.5+.5*v:v
    const a=bounded(number(settings[key+'Start'],0))
    const b=bounded(number(settings[key+'End'],1))
    const mid=bounded(number(settings[key+'Middle'],.5),Math.min(a,b),Math.max(a,b))
    travel[key]=u<.5?a+(mid-a)*(2*u):mid+(b-mid)*(2*u-1)
  }
  return {seq:intent.seq,time:intent.time,values,travel}
}

// The engine owns timing, gaze coupling and lid closure. There is deliberately
// no second random behaviour or gaze-to-lid mapping in the mechanical output.
export function sampleGaze(engine,c,dt,observation={}){
  const settings={...c,motion:c.amplitude,pupilGain:c.pupil/.39}
  const frame=c.motion?engine.step(dt,{light:c.lightLevel,...observation},settings):engine.snapshot(c,settings)
  frame.output=mapOutput(frame.mech,c)
  return frame
}
