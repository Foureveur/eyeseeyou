import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig} from '../src/rig.js'
import {profiles} from '../src/panel.js'
import {Presence} from '../src/presence/index.js'
import {oralBorder} from '../src/lining.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const center=1725,columns=[23390,31792],rim=oralBorder(data.tri)
const plain={philtrumDepth:-1,philtrumRidge:-1}
const strong={philtrumDepth:1,philtrumRidge:1,philtrumLength:1}
function pose(patch={}){
  const c={...profiles.Nova,...patch}
  return rig.pose(c,motor.snapshot(c)).positions.slice()
}
const dz=(a,b,id)=>b[3*id+2]-a[3*id+2]

test('Philtrum · profondeur, écartement, relief et longueur agissent sur la même surface',()=>{
  const flat=pose(plain),soft=pose(),deep=pose({philtrumDepth:1})
  assert.ok(dz(flat,soft,center)<-.45&&dz(soft,deep,center)<-.45)
  const high=pose({philtrumRidge:1})
  for(const id of columns)assert.ok(dz(soft,high,id)>.25)
  const narrow=pose({philtrumWidth:-1}),wide=pose({philtrumWidth:1})
  // Inner points move back as each crest migrates laterally.
  for(const id of [47160,63947])assert.ok(dz(narrow,wide,id)<-.2)
  for(const id of [46984,63781])assert.ok(dz(narrow,wide,id)>.15)
  const short=pose({philtrumLength:-1}),long=pose({philtrumLength:1})
  for(const id of [343,9103])assert.ok(dz(short,long,id)<-.09)
  assert.deepEqual(pose(),soft)
})

test('Philtrum · les deux colonnes suivent le nez et la lèvre en conservant la gouttière',()=>{
  for(const profile of Object.values(profiles)){
    const c={...profile,...strong}
    const p=pose(c),up=pose({...c,lipUpperY:3.6,lipAdvance:4.7})
    const nose=pose({...c,noseLength:.75})
    for(const id of columns){
      assert.ok(up[3*id+1]-p[3*id+1]>1.4)
      assert.ok(dz(p,up,id)>1.9)
      assert.ok(nose[3*id+1]-p[3*id+1]<-.6)
      assert.ok(up[3*id+2]-up[3*center+2]>.5)
    }
  }
})

test('Philtrum · vestibules, base du nez, bord des lèvres et doublure orale intacts',()=>{
  const outline=Array.from(rim)
  for(const profile of Object.values(profiles)){
    const c={...profile,lipUpperY:3,lipAdvance:3.5,noseLength:.52}
    const a=pose({...c,...plain}),b=pose({...c,...strong,philtrumWidth:1})
    for(let i=0;i<rig.nostrils.depth.length;i++)if(rig.nostrils.depth[i]>0)assert.equal(dz(a,b,i),0)
    for(const id of [...outline,317,35882,588,571,9454,36629])
      assert.deepEqual(a.slice(3*id,3*id+3),b.slice(3*id,3*id+3))
  }
})
