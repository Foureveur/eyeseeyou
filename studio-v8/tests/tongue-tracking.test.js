import test from 'node:test'
import assert from 'node:assert/strict'
import {createTongueTracking,estimateTongue} from '../src/tongue-tracking.js'

const neutral={out:0,side:0,up:0}
function fixture({pose='out',angle=0,light=[1,1,1],shift=.11,skin=[190,133,98]}={}){
  const width=300,height=260,cx=150,cy=90,w=95
  const dx=w*Math.cos(angle),dy=w*Math.sin(angle)
  const point=(u,v)=>({x:(cx+dx*u-dy*v)/width,y:(cy+dy*u+dx*v)/height})
  const marks={61:point(-.5,.14),291:point(.5,.14),13:point(0,0),14:point(0,.3),17:point(0,.42)}
  const data=new Uint8ClampedArray(width*height*4)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=((x-cx)*dx+(y-cy)*dy)/(w*w),v=((y-cy)*dx-(x-cx)*dy)/(w*w)
    let rgb=skin
    if(Math.abs(u)<.43&&v>-.04&&v<.42){
      if(v<0||v>.3)rgb=[151,54,67]
      else rgb=v<.08?[216,211,198]:[65,18,24]
    }
    if(pose==='out'&&((u-shift)/.19)**2+((v-.41)/.27)**2<1)rgb=[215,96,122]
    if(pose==='in'&&Math.abs(u)<.24&&v>.05&&v<.28)rgb=[215,96,122]
    if(pose==='chin'&&Math.abs(u)<.2&&v>.52)rgb=[215,96,122]
    const i=4*(x+y*width)
    for(let k=0;k<3;k++)data[i+k]=rgb[k]*light[k]
    data[i+3]=255
  }
  return {image:{data,width,height},marks}
}

test('tongue follows mirrored direction under rotation, exposure and colour casts',()=>{
  for(const options of [{},{angle:.41,light:[.61,.53,.45]},{angle:-.55,shift:-.11,skin:[90,56,39],light:[.75,.9,1]}]){
    const {image,marks}=fixture(options)
    const {out,side,up}=estimateTongue(image,marks)
    assert.ok(out>.66&&out<=1)
    assert.ok((options.shift<0?side:-side)>.25&&Math.abs(side)<=1)
    assert.ok(up<-.25&&up>=-1)
  }
})
test('visible inside the mouth stays below the protrusion threshold',()=>{
  const {image,marks}=fixture({pose:'in'})
  const result=estimateTongue(image,marks)
  assert.ok(result.out>0&&result.out<=.2)
})
test('ignores open mouth, bright teeth, red lipstick and disconnected red patch',()=>{
  for(const pose of ['open','chin']){
    const {image,marks}=fixture({pose})
    assert.deepEqual(estimateTongue(image,marks),neutral)
  }
})
test('invalid, clipped or closed mouth skips pixel readback',()=>{
  const {image,marks}=fixture()
  const tracker=createTongueTracking()
  for(const points of [null,{}, {...marks,14:marks[13]}, {...marks,291:marks[61]}, {...marks,13:{x:0,y:.99}}]){
    assert.deepEqual(tracker.sample(image,points,0),neutral)
  }
})
test('cropped readback, flash rejection, sustained hold, release and reset',()=>{
  const tracker=createTongueTracking()
  const {image,marks}=fixture()
  const blank=fixture({pose:'open'}).image
  let source=image
  const canvas={width:image.width,height:image.height,getContext:()=>({
    getImageData(x,y,width,height){
      assert.ok(width<source.width&&height<source.height)
      const data=new Uint8ClampedArray(width*height*4)
      for(let j=0;j<height;j++){
        const i=4*(x+(j+y)*source.width)
        data.set(source.data.subarray(i,i+4*width),4*j*width)
      }
      return {data,width,height}
    }
  })}
  assert.deepEqual(tracker.sample(canvas,marks,0),neutral)
  source=blank
  assert.deepEqual(tracker.sample(canvas,marks,33),neutral)
  source=image
  for(let i=2;i<40;i++)tracker.sample(canvas,marks,i*33)
  assert.ok(tracker.sample(canvas,marks,1320).out>.66)
  source=blank
  for(let i=41;i<50;i++)tracker.sample(canvas,marks,i*33)
  assert.deepEqual(tracker.sample(canvas,marks,1650),neutral)
  source=image
  tracker.sample(canvas,marks,1683)
  assert.ok(tracker.sample(canvas,marks,1716).out>.2)
  tracker.reset()
  assert.deepEqual(tracker.sample(canvas,marks,1749),neutral)
})
