import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {oralBorder} from '../src/lining.js'
import {frankSmile,microSmile,broadSmile} from '../src/smile-cycle.js'
const data=JSON.parse(readFileSync('assets/head.json')),rig=createRig(data),m=new Presence(),ring=oralBorder(data.tri)
const pose=c=>rig.pose(c,m.snapshot(c)).positions.slice()
const rest=pose(profiles.Nova),p=pose({...profiles.Nova,...frankSmile})
for(const j of [0,5,12,16,20,24,28,32,36,40,44,48,50,51,52,53,54,55,56,60,65,68,72,76,80,84]){
 let i=ring[j]*3
 console.log(j,...Array.from(rest.slice(i,i+3)).map(x=>x.toFixed(1)),":",...Array.from(p.slice(i,i+3)).map(x=>x.toFixed(1)))
}
