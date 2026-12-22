// Monocular, local colour cue, not a landmark for the tip. Values up to
// .20 mean visible inside the mouth. Higher values require crossing the
// outer lip. Coordinates and thresholds are expressed in mouth widths.
const zero=()=>({out:0,side:0,up:0})
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const N=48
function frame(width,height,marks){
  const [a,b,u,l,v]=[61,291,13,14,17].map(i=>marks?.[i])
  if(![a,b,u,l,v].every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)))return
  const dx=(b.x-a.x)*width,dy=(b.y-a.y)*height,w=Math.hypot(dx,dy)
  if(w<22||w>width*.8||dx<.52*w)return
  const below=p=>((p.y-u.y)*height*dx-(p.x-u.x)*width*dy)/(w*w)
  const gap=below(l),rim=below(v)
  if(gap<.057||gap>.92||rim<gap||rim>1.12)return
  const x=.5*(u.x+l.x)*width+.5*dy*gap,y=u.y*height
  const rows=Math.ceil((rim+.43)*N)
  // Rotate a tight bounding rectangle for a single small pixel read.
  const X=[-.73*dx,.73*dx],Y=[-.73*dy,.73*dy]
  const x0=Math.floor(x+X[0]-Math.max(0,rows/N*dy))-1
  const x1=Math.ceil(x+X[1]-Math.min(0,rows/N*dy))+1
  const y0=Math.floor(y+Math.min(...Y))-1
  const y1=Math.ceil(y+Math.max(...Y)+rows/N*dx)+1
  if(x0<0||y0<0||x1>width||y1>height)return
  return {x,y,dx,dy,gap,rim,rows,x0,x1,y0,y1}
}

// A red surface under warm light differs from surrounding skin mainly
// by its green deficit. Compare chromaticity locally on both cheeks.
function detect({data,width},f,x0=0,y0=0){
  const {dx,dy,gap,rim,rows}=f
  const x=f.x-x0,y=f.y-y0
  const index=(u,v)=>4*(Math.floor(x+dx*u-dy*v)+width*Math.floor(y+dy*u+dx*v))
  const chroma=(r,g,b)=>(r-g)/(r+g+12)+.54*(b-g)/(b+g+12)
  const refs=[],lights=[]
  for(const s of [-1,1])for(let a=0;a<5;a++)for(let b=0;b<6;b++){
    const i=index(s*(.55+.035*a),(.11+.13*b)*rim)
    const r=data[i],g=data[i+1],blue=data[i+2]
    if(g<12||r<20||r>=253)continue
    refs.push(chroma(r,g,blue))
    lights.push(g)
  }
  if(refs.length<21)return zero()
  const median=a=>a.sort((a,b)=>a-b)[a.length>>1]
  const ref=median(refs),light=median(lights)
  const mask=new Uint8Array(N*rows)
  const origin=(N-1)/2
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<N;i++,k++){
    const offset=index((i-origin)/N,(j+.5)/N)
    const r=data[offset],g=data[offset+1],b=data[offset+2]
    if(g<Math.max(11,light*.31)||r<g+11||b<g*.63||r<34)continue
    const excess=chroma(r,g,b)-ref
    if(excess>.064)mask[k]=excess>.102?2:1
  }

  // Flood candidate surfaces from the aperture only. A red lower lip,
  // isolated reflection or coloured object on the chin cannot seed one.
  const queue=new Uint16Array(mask.length)
  let best=zero()
  for(let seed=0;seed<N*N*(gap-.032);seed++){
    if(!mask[seed]||Math.abs(seed%N-origin)>N*.32)continue
    let size=0,top=rows,bottom=0,strong=0,inside=0,below=0
    queue[size++]=seed
    strong+=mask[seed]===2
    mask[seed]=0
    for(let n=0;n<size;n++){
      const k=queue[n],j=Math.floor(k/N),i=k%N
      top=Math.min(top,j);bottom=Math.max(bottom,j)
      if(j+.5<(gap-.032)*N&&Math.abs(i-origin)<.31*N)inside++
      if(j+.5>rim*N)below++
      for(const next of [k-N,k+N,i?k-1:-1,i<N-1?k+1:-1]){
        if(!mask[next])continue
        queue[size++]=next
        strong+=mask[next]===2
        mask[next]=0
      }
    }
    const height=bottom-top+1
    if(size<55||height<6||inside<24||strong<size*.22||size/height<6)continue
    let tip=0,count=0
    for(let i=0;i<size;i++){
      const k=queue[i]
      if(Math.floor(k/N)<bottom-3)continue
      tip+=k%N-origin
      count++
    }
    if(count<12)continue
    const delta=(bottom+.5)/N-rim
    const exposed=below>=22&&delta>.041
    if(!exposed&&(gap<.16||inside<.08*N*N||height<N*.18))continue
    const out=exposed?clamp(.24+2.55*(delta-.04)):.2*clamp(inside/(.18*N*N))
    if(out>best.out)best={out,side:clamp(-tip/count/(.25*N),-1,1),
      up:clamp(.27-2.8*delta,-1,1)}
  }
  return best
}

export function estimateTongue(image,marks){
  const f=image&&frame(image.width,image.height,marks)
  return f?detect(image,f):zero()
}

export function createTongueTracking(){
  let last,seen,filtered
  function reset(){
    last=null;seen=0;filtered=zero()
  }
  reset()
  function sample(canvas,marks,timeMs){
    const f=canvas&&frame(canvas.width,canvas.height,marks)
    if(!f||!Number.isFinite(timeMs)){reset();return zero()}
    if(last!=null&&(timeMs-last>180||timeMs<last))reset()
    const {x0,y0,x1,y1}=f
    const ctx=canvas.getContext('2d')
    const pixels=ctx.getImageData(x0,y0,x1-x0,y1-y0)
    const signal=detect(pixels,f,x0,y0)
    const dt=last==null?0:timeMs-last
    last=timeMs
    seen=signal.out?seen+1:0
    // Reject a single flash, release quickly, forget all per-frame pixels.
    if(seen<2)signal.out=0
    const follow=1-Math.exp(-dt/(signal.out>filtered.out?42:65))
    for(const k in filtered)filtered[k]+=follow*(signal[k]-filtered[k])
    if(filtered.out<.015)filtered=zero()
    return {...filtered}
  }
  return {sample,reset}
}
