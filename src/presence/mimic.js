import {clamp, ease} from './math.js'

// The amplitudes and envelopes are artistic trials, not physiological limits.
// Time in seconds, displacement in mm, tightening as a fraction of open travel.
export const studies={
  hello:{name:'Salutation',inner:.94,body:1.04,tail:.51,knit:0,tight:.035,
    onset:.36,rise:.145,hold:.085,release:.42,asym:6,delay:8,duration:1.8},
  query:{name:'Interrogation',inner:.28,body:.96,tail:1.18,knit:.12,tight:.09,
    onset:.26,rise:.57,hold:.29,release:.85,asym:73,delay:16,duration:2.55},
  focus:{name:'Concentration',inner:-.43,body:-.25,tail:.12,knit:.86,tight:.22,
    onset:.28,rise:.48,hold:.5,release:.82,asym:-9,delay:0,duration:2.6},
  visit:{name:'Rencontre',inner:.72,body:.88,tail:.54,knit:.56,tight:.16,
    onset:.08,rise:.215,hold:.11,release:.52,asym:11,delay:8,duration:5.6}
}
// Installation. A sustained fixation adds a small transient contraction.
// Keep automatic feedback optional. Neither a blink nor a saccade is a trigger.
export function frown(frame,c){
  if(!c.skinContact||!c.volumetric||c.legacy||frame.state==='sculpture')return frame
  let drive=c.browKnit
  if(c.browResponse&&!c.reduced&&c.mode!=='manual'&&c.motion>0){
    const t=frame.attentionTime
    const attention=ramp((t-.24)/.76)*frame.engagement*(1-.82*frame.habituation)
    const release=.38+.62*Math.exp(-Math.max(0,t-1.08)/2.3)
    drive+=attention*release*(.55+.45*frame.tension)*Math.min(c.motion,1)
  }
  // Hand-set muscle drives are independent of brow shape. Only couple
  // the lower margin to the fraction of travel left after the blink.
  const free=c.symmetry==='free'
  if(!(drive>0)&&!c.browLift&&!c.cheekLift&&!(free&&(c.browLiftR||c.cheekLiftR)))return frame
  const bias=c.symmetry==='mirror'?0:c.browBias
  function pose(eye,side){
    const knit=Math.min(1.8,drive)*(1-Math.max(0,-side*bias))
    const right=free&&side===1
    const lift=(right?c.browLiftR:c.browLift)??0
    const tight=(right?c.cheekLiftR:c.cheekLift)??0
    if(!knit&&!lift&&!tight)return eye
    return {...eye,lower:eye.lower+(1-eye.lower)*tight,brow:{
      inner:.86*lift,body:lift-.13*knit,tail:.52*lift,knit,weight:ramp((knit+Math.abs(lift))/.16)}}
  }
  const left=pose(frame.left,-1),right=pose(frame.right,1)
  const mech=left.lower===frame.left.lower&&right.lower===frame.right.lower?frame.mech:
    {...frame.mech,BL:1-left.lower,BR:1-right.lower}
  return {...frame,left,right,mech}
}
export const peak=p=>p.onset+p.rise+p.hold*.5
const ramp=x=>ease(clamp(x))
function pulse(t,p){
  const u=t-p.onset
  return ramp(u/p.rise)*(1-ramp((u-p.rise-p.hold)/p.release))
}

// Optional layer, evaluated from a snapshot. All variants read the same motor
// sequence. Neither the engine nor the frame held by the viewer is modified.
export function express(frame,p,{mode='full',gain=1,arrival=null}={}){
  if(mode==='base'||!gain)return frame
  const visit=arrival!==null
  function eye(e,side){
    const t=frame.time-(visit?arrival:0)-Math.max(0,side*p.delay)/1000
    const scale=gain*(1-Math.max(0,-side*p.asym/100))
    const lift=k=>scale*pulse(t-k,p)
    // An arrival triggers the lift once. Sustained attention drives the knit.
    const attention=visit?ramp((t-.58)/1.08)*frame.engagement*(1-frame.habituation):0
    const knit=scale*p.knit*(visit?attention:pulse(t-.035,p))
    const inner=p.inner*lift(0),body=p.body*lift(.012),tail=p.tail*lift(.028)
    const weight=ramp((Math.abs(inner)+Math.abs(body)+Math.abs(tail)+knit)/.16)
    const tension=mode==='brows'?0:clamp(p.tight*gain*(visit?attention:pulse(t-.07,p)),0,.42)
    return {...e,brow:{inner,body,tail,knit,weight},lower:e.lower+(1-e.lower)*tension}
  }
  const left=eye(frame.left,-1),right=eye(frame.right,1)
  return {...frame,left,right,mech:{...frame.mech,BL:1-left.lower,BR:1-right.lower}}
}
