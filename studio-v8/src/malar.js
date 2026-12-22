const bell=x=>Math.exp(-x*x)
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
function ramp(a,b,x){
  const u=clamp((x-a)/(b-a),0,1)
  return u*u*(3-2*u)
}

// Work in the undeformed atlas. The deep handle can still move in three
// directions, but the superficial pad rolls down before it reaches the
// temporal plane. Both envelopes vanish at the palpebral margin.
export function sculptMalar(c,[zx,zy,zz]){
  const amount=clamp(c.zygoma,-1.45,1.45)
  const gain=clamp(c.malarRound??1,-.4,1.9)
  const height=clamp(c.malarHeight??-4.5,-11,8)
  return (x,y,z,out,i)=>{
    const u=Math.abs(x)
    if(u<=15||z<=-51||y>=-2||y<=-70)return
    const edge=-10.3+4.3*ramp(31,48,u)-6*ramp(46,61,u)
    if(y>=edge)return
    const s=Math.sign(x)
    const span=ramp(15,35,u)*ramp(-51,-12,z)
    if(amount){
      const hub=bell((u-zx)/11)*bell((z-zz)/14)
      const reach=span*ramp(edge,-28+13*hub,y)*ramp(-63,-41,y)*ramp(66,46,u)
      const bone=amount*reach*bell((u-zx)/24)*bell((y-zy+10*(1-hub))/24)*bell((z-zz)/43)
      out[i]+=s*5*bone*ramp(13,40,u)
      out[i+1]+=2*bone
      out[i+2]+=4*bone
    }
    const pad=span*ramp(-70,-50,y)*ramp(edge,-27,y)*ramp(66,49,u)
    const sweep=pad*bell((u-44)/21)
    const crest=sweep*bell((y+14)/15)
    const cushion=pad*bell((u-39)/22)*bell((y+33-.6*height)/19)
    out[i]+=s*gain*(.58*cushion-1.25*crest)
    out[i+1]+=height*sweep*bell((y+29)/23)*ramp(-10,6,z)
    out[i+2]+=gain*(1.75*cushion-.78*crest*ramp(23,46,u))
  }
}
