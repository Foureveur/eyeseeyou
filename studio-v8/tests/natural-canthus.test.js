import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {Presence} from '../src/presence/index.js'
import {defaults as reference} from '../src/ref515/src/config.js'
import {outline} from '../src/ref515/src/render/contour.js'

const data=JSON.parse(readFileSync('assets/head.json','utf8')),rig=createRig(data)
const engine=new Presence()

// Coupe frontale de la peau subdivisée. Le bord visible se trouve entre
// les rangs 4 et 5, là où le retour de la paupière entre dans le globe.
function aperture(triangles,x,radius){
  const spans=[],r2=radius*radius-x*x
  function cut(a,b){
    const f=(x-a.x)/(b.x-a.x)
    return [a.y+f*(b.y-a.y),a.z+f*(b.z-a.z)]
  }
  for(const [a,b,c] of triangles){
    if(x<a.x||x>=c.x)continue
    const [y,z]=cut(a,c),[v,w]=x<b.x?cut(a,b):cut(b,c)
    const front=f=>{
      const depth=z+f*(w-z)
      return depth>0&&depth*depth+(y+f*(v-y))**2>=r2
    }
    if(!front(0)&&!front(1))continue
    let start=y,end=v
    if(front(0)!==front(1)){
      let lo=0,hi=1
      for(let j=0;j<16;j++){
        const mid=(lo+hi)/2
        if(front(mid)===front(0))lo=mid
        else hi=mid
      }
      if(front(0))end=y+lo*(v-y)
      else start=y+hi*(v-y)
    }
    spans.push([Math.min(start,end),Math.max(start,end)])
  }
  let gap=0,top=-Infinity
  for(const [low,high] of spans.sort((a,b)=>a[0]-b[0])){
    if(top>-5&&low<5)gap=Math.max(gap,low-top)
    top=Math.max(top,high)
  }
  assert.ok(top>=5&&spans[0][0]<=-5,'Coupe incomplète')
  return gap
}

for(const [blink,limit] of [[0,.05],[.5,.025],[1,.0001]]){
  test('Naturel · ouverture du coin externe, fermeture '+blink,t=>{
    const cfg={...defaults,originEye:true,spacing:56,canthusWrap:0,canthusTilt:0,opening:0,blink}
    const frame=engine.snapshot(cfg),p=rig.pose(cfg,frame).positions
    for(const {s,center:[cx,cy,cz],radius} of rig.eyes){
      const curve=outline(reference,frame,s),triangles=[]
      const point=i=>({x:s*(p[3*i]-cx),y:p[3*i+1]-cy,z:p[3*i+2]-cz})
      for(let i=0;i<data.tri.length;i+=3){
        const a=point(data.tri[i])
        if(a.x<5||a.x>20||Math.abs(a.y)>10||a.z<4)continue
        triangles.push([a,point(data.tri[i+1]),point(data.tri[i+2])].sort((a,b)=>a.x-b.x))
      }
      let error=0
      for(let j=0;j<=40;j++){
        const q=(160+j)/200,{up,low}=curve.at(q)
        const gap=aperture(triangles,curve.mid+q*curve.half,radius)
        error+=Math.abs(gap-(up-low))
      }
      const label=(s<0?'Gauche':'Droite')+' · écart absolu moyen sur 41 coupes '+(error/41).toFixed(4)+' mm'
      t.diagnostic(label)
      assert.ok(error/41<limit,label)
    }
  })
}
