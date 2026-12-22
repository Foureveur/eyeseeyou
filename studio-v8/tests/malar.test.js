import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {profiles,frankSmile} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const material=rig.sub.apply(data.positions).slice()
const frame=new Presence().snapshot(defaults)
const sample=c=>rig.pose(c,frame).positions.slice()
const delta=(a,b,i)=>Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])

function regions(a,b){
  let temple=0,cheek=0,yPeak=0,ear=0
  for(let i=0;i<material.length;i+=3){
    const u=Math.abs(material[i]),y=material[i+1],z=material[i+2]
    if(u>51&&y>=1&&y<=28&&z>=-42&&z<=-7)temple=Math.max(temple,delta(a,b,i))
    if(u>=63&&z<=-51&&z>=-84&&y>=-46&&y<6)ear=Math.max(ear,delta(a,b,i))
    if(u>27&&u<58&&y<0&&y>-50&&z>-8){
      const d=delta(a,b,i)
      if(d>cheek){cheek=d;yPeak=y}
    }
  }
  return {temple,cheek,yPeak,ear}
}

test('Pommettes · le relief se forme sous le rebord orbitaire et laisse les tempes en place',()=>{
  const base=sample(defaults),raised=sample({...defaults,zygoma:1})
  const result=regions(base,raised)
  console.log('Nova · écart maximal en mm et hauteur de la zone la plus mobile',result)
  assert.ok(result.temple<.1&&result.ear<.05)
  assert.ok(result.cheek>3.5&&result.yPeak < -18)
  assert.deepEqual(sample(defaults),base)
})

test('Pommettes · le réglage de chaque couche préserve le regard au repos et au sourire',()=>{
  for(const profile of Object.values(profiles))for(const action of [{},{...frankSmile,blink:.45}]){
    const neutral={...profile,...action,zygoma:0}
    const base=sample(neutral)
    const centers=rig.eyes.map(e=>e.center.slice())
    for(const move of [{zygoma:1},{zygoma:-1},{malarRound:0},{malarHeight:-10},{malarHeight:6}]){
      const p=sample({...neutral,...move})
      assert.ok(regions(base,p).temple<.15)
      for(const [j,eye] of rig.eyes.entries()){
        assert.deepEqual(eye.center,centers[j])
        for(const v of [...eye.upper,...eye.lower])assert.ok(delta(base,p,3*v)<.001)
      }
    }
  }
})
