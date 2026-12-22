import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {oralBorder} from '../src/lining.js'
import {frankSmile,microSmile,broadSmile} from '../src/smile-cycle.js'
import {pathToFileURL} from 'node:url'

// Average three samples on the rim to avoid relying on the single
// outermost vertex, which can change during the gesture.
export function measure(p,ring){
  const center=(i,d)=>(p[3*ring[i-1]+d]+p[3*ring[i]+d]+p[3*ring[i+1]+d])/3
  return {
    left:center(116,1),right:center(52,1),
    width:center(52,0)-center(116,0),
    // A material chord across the lower vermilion, not the mouth opening.
    span:p[3*53799]-p[3*36804],height:p[3*494+1]-p[3*492+1]
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const data=JSON.parse(readFileSync('assets/head.json'))
  const rig=createRig(data),m=new Presence(),ring=oralBorder(data.tri)
  const pose=c=>measure(rig.pose(c,m.snapshot(c)).positions,ring)
  for(const [name,c] of Object.entries(profiles)){
    const rest=pose(c)
    const series={}
    for(const [k,s] of Object.entries({repos:{},micro:microSmile,franc:frankSmile,large:broadSmile})){
      const sample=pose({...c,...s})
      sample.left-=rest.left
      sample.right-=rest.right
      series[k]=Object.fromEntries(Object.entries(sample).map(([field,v])=>[field,+v.toFixed(2)]))
    }
    console.log(name,'· mm · élévations gauche et droite, largeur de bouche, écart des repères, hauteur centrale')
    console.table(series)
  }
}
