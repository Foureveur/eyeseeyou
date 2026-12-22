import test from 'node:test'
import assert from 'node:assert/strict'
import {landmarks} from '../src/portrait-measures.js'
import {fitPortrait} from '../src/portrait-fit.js'
import {readCharacter} from '../src/panel.js'

// Rounded image-space coordinates on a synthetic, front-facing Nova.
const coords=[311,389,388,398,343,372,346,407,557,389,478,400,525,372,521,408,
  260,395,609,396,262,431,607,433,267,469,602,472,275,510,593,512,298,588,
  568,589,314,614,551,614,335,636,528,636,430,676,392,507,473,507,432,512,
  368,567,498,568,432,551,432,568,432,569,431,598,393,335,474,335,321,326,
  547,327,282,348,586,349,398,357,469,358,326,340,542,341,289,356,578,356]
function input(angle=0,scale=1){
  const points=[],canvas={width:865,height:840}
  const a=scale*Math.cos(angle),b=scale*Math.sin(angle)
  landmarks.forEach((id,i)=>{
    const x=coords[2*i]-432,y=coords[2*i+1]-420
    points[id]={x:(432+a*x-b*y)/865,y:(420+b*x+a*y)/840}
  })
  return {points,canvas}
}
test('Portrait · rotation dans le plan et taille du visage ne changent pas les proportions',async()=>{
  const base={masculine:.35,neckMode:'fixed',lipBite:.4,smile:.2,headYaw:15}
  const {patch,warning}=await fitPortrait(input(),base)
  assert.equal(warning,'')
  assert.deepEqual((await fitPortrait(input(-.25,.78),base)).patch,patch)
  assert.equal(Object.keys(patch).length,18)
  assert.deepEqual(readCharacter(patch),patch)
  assert.equal(patch.eyeTiltL,patch.eyeTiltR)
  assert.equal(patch.browTiltL,patch.browTiltR)
  for(const key in base)assert.ok(!(key in patch))
})
test('Portrait · largeur sensible à la bouche, confiance réduite quand elle est ouverte',async()=>{
  const narrow=input()
  narrow.points[61].x+=.01
  narrow.points[291].x-=.01
  const {patch}=await fitPortrait(narrow,{})
  assert.ok(patch.mouthWidth<(await fitPortrait(input(),{})).patch.mouthWidth)
  narrow.points[14].y+=.02
  assert.match((await fitPortrait(narrow,{})).warning,/Bouche ouverte/)
})
test('Portrait · refus du profil, du recadrage et des entrées invalides',async()=>{
  for(const [idx,x] of [[2,.65],[127,.001],[13,NaN]]){
    const data=input()
    data.points[idx].x=x
    await assert.rejects(fitPortrait(data,{}),/face|incomplets/)
  }
  await assert.rejects(fitPortrait(input(0,.1),{}),/petit/)
  await assert.rejects(fitPortrait(input(),{},AbortSignal.abort()),{name:'AbortError'})
})
