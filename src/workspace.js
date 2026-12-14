import {defaults,normalize} from './config.js'
import {eyeDesign} from './eye-styles.js'
import {Presence} from './presence/index.js'

// A separate, immutable snapshot keeps the live motor, blink queue and clock
// intact. Both the scene and the sculpting overlay read this exact pose.
const neutral={x:0,y:0,near:0,blink:0,pupil:.385}
const pose=new Presence().snapshot(neutral,{syncLids:true,vergence:0})
for(const part of [pose.left,pose.right,pose.mech,pose.stats])Object.freeze(part)
export const sculptureFrame=Object.freeze({...pose,state:'sculpture',focus:'axe'})

// Render-only overrides. Anatomy, lighting, framing and edits remain live.
// Never pass this projection to profile storage or undo/redo.
export function sculptureConfig(c){
  return {...c,...neutral,bareSkull:false,mode:'manual',legacy:false,tracking:false,reflection:false,
    grain:false,vergence:0,syncLids:true,pupilGain:1,pupilShape:'human',pupilOther:'linked',
    morph:0,pupilReact:'off',pupilX:1,pupilY:1,pupilAngle:0,pupilOffsetX:0,pupilOffsetY:0,
    pupilRound:0,pupilSoft:0,pupilNoise:0}
}

const storageKey='partiqle.eye5.workspace.1'
const safe=c=>({...normalize(c),reflection:false})
const keep=key=>Object.hasOwn(defaults,key)&&!['reflection','legacy'].includes(key)

function profile(name,c,kind){
  const config=safe(c)
  if(kind!=='eyes')return {name,config}
  // Keep the source pairing to interpret independent contours on recall.
  return {name,kind,config:{symmetry:config.symmetry,...eyeDesign(config,config,true)}}
}

// User profiles and the current controls are stored together. Temporal history
// contains only edit snapshots. Sensor permissions never enter either store.
export class Workspace{
  locked=new Set()
  profiles=[]
  undo=[]
  redo=[]
  expert=false
  previousKey=''
  constructor(bench=false){this.bench=bench}
  restore(){
    if(this.bench)return
    try{
      const data=JSON.parse(localStorage.getItem(storageKey)||'null')
      if(!data)return
      const current=safe(data.current)
      this.locked=new Set(data.locked.filter(keep))
      this.expert=data.expert===true
      for(const row of data.profiles){
        if(typeof row.name==='string')this.profiles.push(profile(row.name,row.config,row.kind))
      }
      return current
    }catch{this.failed=true}
  }
  save(c){
    if(this.bench)return
    try{
      localStorage.setItem(storageKey,JSON.stringify({current:safe(c),locked:[...this.locked],
        expert:this.expert,profiles:this.profiles}))
      this.failed=false
    }catch{this.failed=true}
  }
  toggle(k){
    if(this.locked.has(k))this.locked.delete(k)
    else if(keep(k))this.locked.add(k)
  }
  merge(c,params){
    const target={...params}
    for(const k of this.locked)target[k]=c[k]
    return target
  }
  before(c,key=''){
    const now=performance.now()
    if(!key||key!==this.previousKey||(!key.startsWith('gesture')&&now-this.time>640)){
      this.undo.push(safe(c))
      if(this.undo.length>100)this.undo.shift()
    }
    this.time=now
    this.previousKey=key
    this.redo=[]
  }
  move(c,back){
    const [from,to]=back?[this.undo,this.redo]:[this.redo,this.undo]
    if(!from.length)return
    this.previousKey=''
    to.push(safe(c))
    return {...from.pop(),reflection:c.reflection}
  }
  duplicate(name,c,kind='scene'){
    name=name.trim()||(kind==='eyes'?'Mon regard':'Étude')
    let label=name, i=1
    while(this.profiles.some(row=>row.name===label))label=name+' · '+(++i)
    this.profiles.push(profile(label,c,kind))
    return label
  }
}
