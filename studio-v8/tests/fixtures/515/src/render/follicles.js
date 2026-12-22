// Tout est déterministe. Seule la base des brins est envoyée au GPU.
function seeded(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
}

// Two independent banks of tapered fibres in a straightened brow frame.
// One texel = 1/40 mm. Generate once, then let mipmaps integrate fine hairs
// at installation distance. No texture regeneration during sculpture.
export function brows(){
  const canvas=document.createElement('canvas')
  canvas.width=1600
  canvas.height=960
  const g=canvas.getContext('2d')
  g.fillStyle='black'
  g.fillRect(0,0,canvas.width,canvas.height)
  g.fillStyle='white'
  for(const s of [-1,1]){
    const random=seeded(54931+1024*s)
    const jitter=()=>random()+random()-1
    g.setTransform(40,0,0,-40,800,s<0?240:720)
    for(let i=0;i<374;i++){
      const t=random(),x=-15.1+30.7*t
      const comb=1-Math.exp(-7*t),fan=Math.sin(9*t+s)
      const width=(1.82+.24*fan)*Math.pow(1-t,.31)
      const h=(random()*2-1)*width
      const y=h-.61*(1-comb)+.31*Math.sin(t*5+s)-.37*t
      for(let j=0,n=1+3*random();j<n;j++){
        const a=x+.52*jitter(),b=y+.33*jitter()
        const len=(1.17+3.34*random())*(.78+.22*comb)*(1-.32*t*t)
        const dx=len*(.23+.76*comb+.42*jitter())
        const dy=len*(.82-.88*comb-.22*h+.08*fan+.43*jitter())
        const bow=.10+.34*random()
        const radius=.012+.025*random()
        g.globalAlpha=(.22+.46*random())*(.21+.79*Math.pow(Math.sin(Math.PI*t),.55))
        g.beginPath()
        g.moveTo(a,b)
        g.quadraticCurveTo(a+dx*.43-radius*1.73,b+dy*.70+bow+radius*1.67,a+dx,b+dy)
        g.quadraticCurveTo(a+dx*.43+radius*1.73,b+dy*.70+bow-radius*1.67,a,b)
        g.fill()
      }
    }
  }
  return canvas
}

export function lashes(upper=154,lower=83) {
  const values = []
  for (const s of [-1, 1]) for (const direction of [-1,1]) {
    const random=seeded(83467+1943*(s+1)+3557*(direction+1))
    const top = direction === 1
    const count = top ? upper : lower
    // Each lower cluster has its own pitch and root depth. Keep the RNG
    // separate so the upper fringe is unaffected by any edit to this row.
    const groups=seeded(2051+s*314)
    let comb = 0, curl = .4, centre=0, stop=0, size=1, depth=0
    for (let i=0; i<count; i++) {
      const t = (i+random())/count * 1.74 - .775
      const vigor = Math.sqrt(Math.max(.02,1-((t-.155)/1.03)**2))
      if(random()<.29) {comb = (random()-.5)*.37; curl = .22+random()*.32}
      const angle = comb+(random()-.5)*.21
      const length = (.42+.58*vigor)*(.33+.74*random())*(top?7.2:3.85)
      let base=t
      if(!top){
        if(i>=stop){
          stop=i+1+Math.floor(groups()*5)
          centre=t+(stop-i-1)*.84/count
          size=.59+.59*groups()
          depth=(groups()-.5)*.18
        }
        base=Math.min(.972,t+.35*(centre-t))
      }
      values.push(base, (random()-.48)*.35+depth, s, direction,
        length*size, angle+(centre-base)*(top?0:3.15), curl+(random()-.5)*.26, (.044+random()*.064)*(top?1:.72))
    }
  }
  return new Float32Array(values)
}

export function vessels() {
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
