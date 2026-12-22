import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRig,defaults} from '../src/rig.js'
import {profiles,readSettings} from '../src/panel.js'
import {cheekPatch,mechanicalControls,shortening} from '../src/cheek.js'
import {Presence} from '../src/presence/index.js'
import {microSmile,frankSmile,broadSmile,sampleSmile} from '../src/smile-cycle.js'
import {muscleLooks} from '../src/smile-muscles.js'
import {noses} from '../src/nose.js'

const data=JSON.parse(readFileSync('assets/head.json'))
const rig=createRig(data),motor=new Presence()
const draw=(c,phase)=>{
  const scene=phase===undefined?c:{...c,...sampleSmile(c,phase)}
  return rig.pose(scene,motor.snapshot(scene)).positions.slice()
}
const neutral=draw(defaults)
const near=(x,y,tol)=>assert.ok(Math.abs(x-y)<tol,x+' ≠ '+y)

test('compression directionnelle détectée même à aire constante',()=>{
  near(shortening(1,0,1,.64,0,1.5625),.2,1e-8)
  near(shortening(2,.3,1,2,.3,1),0,1e-8)
  assert.equal(shortening(1,0,1,1.1,0,2),0)
})
test('un déplacement rigide ne crée aucune contrainte, un écrasement suffit sans sourire',()=>{
  const shell=cheekPatch(neutral,data.tri)
  const rest=Float64Array.from(neutral)
  shell.bind(rest)
  const p=rest.slice(),cos=Math.cos(.2),sin=Math.sin(.2)
  for(let i=0;i<p.length;i+=3){
    p[i]+=4
    p[i+1]=cos*rest[i+1]-sin*rest[i+2]+2
    p[i+2]=sin*rest[i+1]+cos*rest[i+2]
  }
  shell.apply(p,defaults)
  assert.ok(shell.stats.deflection<1e-8)
  for(let i=0;i<p.length;i+=3)p[i+1]*=.87
  shell.apply(p,defaults)
  assert.ok(shell.stats.deflection>.18)
  assert.ok(shell.stats.volumeAfter<shell.stats.volumeBefore)
  assert.ok(shell.stats.peak>.1)
  shell.apply(rest,defaults)
  assert.equal(shell.stats.deflection,0)
  assert.ok(shell.field.every(v=>v===0))
})
test('le volume se rapproche de la référence et la zone nasale travaille au même titre que les coins',()=>{
  for(const base of Object.values(profiles)){
    const c={...base,...frankSmile}
    const off=draw({...c,bypassTissue:true}),on=draw(c)
    const {volumeBefore,volumeAfter,peak}=rig.tissue.stats
    assert.ok(volumeAfter<volumeBefore*.8)
    const regions=new Set()
    for(let i=0;i<on.length;i+=3){
      const x=Math.abs(neutral[i]),y=neutral[i+1]
      const delta=Math.hypot(on[i]-off[i],on[i+1]-off[i+1],on[i+2]-off[i+2])
      if(x<12||y> -19||y< -71)assert.equal(delta,0)
      if(delta>.12&&x<23&&y< -29&&y> -42)regions.add('nez'+Math.sign(neutral[i]))
      if(delta>.12&&x>24&&x<34&&y< -51&&y> -62)regions.add('coin'+Math.sign(neutral[i]))
    }
    assert.equal(regions.size,4)
    draw({...base,...microSmile})
    assert.ok(rig.tissue.stats.peak>0&&rig.tissue.stats.peak<peak*.5)
  }
})
test('les six paramètres matériels agissent séparément, sans persistance des déformations',()=>{
  const c={...defaults,...frankSmile,...muscleLooks.crooked},p=draw(c,.27)
  for(const [k,,lo,hi] of mechanicalControls){
    assert.equal(readSettings({[k]:hi+10})[k],hi)
    assert.notDeepEqual(draw({...c,[k]:lo},.27),p,k)
    assert.deepEqual(draw(c,.27),p)
  }
  const n=rig.tissue.stats.solves
  assert.deepEqual(draw(c,.27),p)
  assert.equal(rig.tissue.stats.solves,n)
  draw(c,.71)
  assert.deepEqual(draw(c,.27),p)
})
test('la référence suit le nez et la bouche sculptés. Les bornes de raideur restent finies',()=>{
  for(const nose of Object.values(noses)){
    const c={...profiles.Eliott,...nose,restHeightLeft:.35,mouthWidth:.28,cupid:-.4,mouthCurve:.17}
    const p=draw(c)
    assert.equal(rig.tissue.stats.peak,0)
    for(const high of [false,true]){
      const controls=Object.fromEntries(mechanicalControls.map(([k,,lo,hi])=>[k,high?hi:lo]))
      const q=draw({...c,...controls,...broadSmile,...muscleLooks.crooked,cheekCompression:1.8,smilePad:1.8})
      assert.ok(q.every(Number.isFinite))
      assert.ok(rig.tissue.stats.deflection<6)
    }
    assert.deepEqual(draw(c),p)
  }
})
