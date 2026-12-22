// Independent synthetic calibration and gesture probes. Coordinates use
// outer-eye distance as the unit. These are not recordings or phoneme labels
// fed into the solver. Each probe must travel through the live mapper.
import {createRetarget} from '../src/retarget.js'

export function sampleFace(scores={},options={}){
  const {angle=0,scale=.24,x=.5,y=.3,aspect=1,gap=0,riseLeft=0,riseRight=0,width=.51}=options
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const point=(u,v)=>({x:x+scale*(u*cos-v*sin),y:y+aspect*scale*(v*cos+u*sin)})
  const mesh=[]
  mesh[33]=point(-.5,0)
  mesh[263]=point(.5,0)
  mesh[61]=point(-width*.5,.68-riseRight)
  mesh[291]=point(width*.5,.68-riseLeft)
  mesh[13]=point(0,.68)
  mesh[14]=point(0,.68+gap)
  const categories=Object.entries({_neutral:0,...scores}).map(([categoryName,score])=>({categoryName,score}))
  return {faceLandmarks:[mesh],faceBlendshapes:[{categories}]}
}

function both(values){
  return Object.fromEntries(Object.entries(values).flatMap(([k,value])=>
    ['Left','Right'].map(side=>['mouth'+k+side,value])))
}

export const vowels={
  A:[{jawOpen:.61,...both({LowerDown:.32,UpperUp:.18,Smile:.43})},
    {width:.51,gap:.17,riseLeft:-.027,riseRight:-.027}],
  E:[{jawOpen:.24,mouthFunnel:.3,mouthPucker:.18},{width:.45,gap:.075}],
  I:[{jawOpen:.12,...both({Stretch:.59,Smile:.19,UpperUp:.23})},
    {width:.59,gap:.048,riseLeft:.017,riseRight:.017}],
  O:[{jawOpen:.4,mouthFunnel:.81,mouthPucker:.59},{width:.39,gap:.133,riseLeft:-.035,riseRight:-.035}],
  U:[{jawOpen:.16,mouthPucker:.89,mouthFunnel:.56},{width:.34,gap:.04}],
  Grande:[{jawOpen:.89,...both({LowerDown:.52,UpperUp:.26,Smile:.64})},
    {width:.5,gap:.246,riseLeft:-.042,riseRight:-.042}],
  Bisou:[{jawOpen:.11,mouthClose:.56,mouthPucker:.98,mouthFunnel:.22},{width:.33,gap:.001}]
}
export function vowelPoses(){
  const m=createRetarget()
  for(let t=0;t<=750;t+=50)m.sample(sampleFace(),t)
  return Object.fromEntries(Object.entries(vowels).map(([k,params],i)=>[
    k,m.sample(sampleFace(...params),800+50*i,{smoothing:0}).pose]))
}
