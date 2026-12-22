import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {oralBorder} from '../src/lining.js'
import {frankSmile,microSmile,broadSmile} from '../src/smile-cycle.js'
const data=JSON.parse(readFileSync('assets/head.json')),rig=createRig(data),m=new Presence(),ring=oralBorder(data.tri)
const pose=c=>rig.pose(c,m.snapshot(c)).positions.slice()
for(const [name,c] of Object.entries(profiles)){
 const rest=pose(c)
 for(const [k,s] of Object.entries({micro:microSmile,franc:frankSmile,large:broadSmile,zygo:{...frankSmile,zygoLeft:0},wide:{...frankSmile,risoriusLeft:0}})){
 const p=pose({...c,...s})
 const pts=[115,116,117].map(n=>3*ring[n])
 const mean=(q,d)=>pts.reduce((a,i)=>a+q[i+d],0)/pts.length
 const d=[0,1,2].map(n=>mean(p,n)-mean(rest,n))
 console.log(name,k,'Δx,y,z',...d.map(x=>x.toFixed(2)),'L',Math.hypot(...d).toFixed(2),'rel. centre lèvres', (mean(p,1)-.5*(p[3*520+1]+p[3*523+1])).toFixed(2))
 }
}
