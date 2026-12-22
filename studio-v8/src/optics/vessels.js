// Adapted from V5.23 src/render/follicles.js. Keep one deterministic
// canvas for the pair. Three reuses the upload for identical texture sources.
let atlas
export function vesselMap(THREE) {
  if(typeof document === 'undefined') {
    const empty=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1)
    empty.needsUpdate=true
    return empty
  }
  if(!atlas){
    atlas=new THREE.CanvasTexture(vessels())
    atlas.flipY=false
  }
  return atlas.clone()
}

function seeded(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
}
function vessels() {
  const map = document.createElement('canvas')
  map.width=1536; map.height=1024
  // One CPU rasterization at startup avoids context-dependent rounding
  // of subpixel strokes between otherwise identical sculpture previews.
  const ctx=map.getContext('2d',{willReadFrequently:true}), rand=seeded(9128)
  ctx.fillStyle='black'; ctx.fillRect(0,0,map.width,map.height)
  ctx.translate(map.width/2,map.height/2)
  ctx.lineCap='round'
  function grow(x,y,theta,n,width,level) {
    let a=theta, px=x, py=y
    for(let i=0;i<n;i++){
      a+=(theta-a)*.095+(rand()-.5)*.46
      const len=2+rand()*5, dx=len*Math.cos(a), dy=len*Math.sin(a)
      ctx.lineWidth=Math.max(.4,width*(1-.82*i/n))
      ctx.strokeStyle='rgba(255,255,255,'+(.35+rand()*.45)+')'
      ctx.beginPath()
      ctx.moveTo(px,py)
      px=x+dx*.5; py=y+dy*.5
      ctx.quadraticCurveTo(x,y,px,py); ctx.stroke()
      x+=dx; y+=dy
      if(level && rand()<.058) grow(x,y,a+(rand()<.5?1:-1)*(.35+rand()*.73),.52*n,width*.53,level-1)
    }
  }
  for(const s of [-1,1]) for(let i=0;i<57;i++)
    grow(s*(390+rand()*235), (rand()-.5)*800,(s>0?Math.PI:0)+(rand()-.5)*.8,43+rand()*56,.55+rand()*1.95,2)
  return map
}
