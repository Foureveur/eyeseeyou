// HM08 head cage as indexed by scripts/source. Local IDs count from vertex
// 3800 on the +X side. The two contiguous blocks have different offsets on
// the opposite side. These are control points, never final mesh vertices.
const relief = new Map()
const zero = [0,0,0]
function sculpt(ids, lateral, superior=0, anterior=0) {
  for (const id of ids) relief.set(id, [lateral,superior,anterior])
}

// Return of the helix and the long groove of the scapha.
sculpt([114,116,117,123,118],.55,-.4)
sculpt([124,120,119,131,226],.26,0,.68)
sculpt([140,146,142,141,153,228,154,155],-.86)
sculpt([145,321,308,314,324,323,365,264],-.44)
// Upper and lower limbs of the antihelix, separated by the triangular fossa.
sculpt([360,249,243],2.08,.23,.27)
sculpt([371,167,162],1.24)
sculpt([250],-3.23)
sculpt([256],-2.94)
sculpt([375,235],-1.42)
sculpt([160,158,161],2.97,-.44)
sculpt([170,231,233,200],1.15,-.31)
sculpt([194,199,168,244,164],.37)
// Root of the helix across the conchal bowl and its fading tip.
sculpt([270,150,359,248,172,189],1.48,-.64,-.51)
sculpt([190,286,287,267],2.2,-1.05,-.56)
sculpt([262,317,261,342],2.23,-1.09,-.56)
sculpt([319,343,344,334,330,302,179,182,229,257],1.34,-.94,-.49)
sculpt([240,171,191,304,278],-.31)
// Tragus, opening of the meatus and the intertragic notch.
sculpt([112,91],-1.17,-.08,-.4)
sculpt([125,316],.07,-.76,-.28)
sculpt([147,370],.38,-1.47,-1.15)
sculpt([134],2.08,-.61,-.58)
sculpt([265],4.55,-.6,-1.62)
sculpt([156,354],4.41,-.49,-3.16)
sculpt([90,69],-.52,.11)
sculpt([113],2.12,-.36,-.46)
sculpt([271],3.36,-.72,-1.56)
sculpt([135,364],3.36,-1,-2.09)
sculpt([157,237],2.43,-.14,-2.14)
sculpt([328,144,367],2.01,1.62,-1.69)
sculpt([122,137,374,242],.91,.73,-.28)
// Antitragus and transition into the lobule.
sculpt([173,245],.92,2.94,-.84)
sculpt([174,254],1,2.54,-.67)
sculpt([165,246,196],.95,1.79,-.67)
sculpt([188,187,255,369,358],.49,.95)
sculpt([239,355],-.37,-.61)
sculpt([152,151,143],-.23,.48)
sculpt([310,115,272],.75,.78)
sculpt([107,85,398],.11,.96)
sculpt([386,387,77,71,93],.34,.04,.45)

const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Handles are expressed in the original cage space so a change of identity
// does not move a point between the lobule and the perichondrial folds.
// Fit on top of the current identity. The weight falls to zero on the
// outermost loop at the scalp. Positions in source are never overwritten.
export function shapeAuricles(source,rest,c) {
  const size=c.earSize??0, flare=c.earFlare??0, lobe=c.earLobe??0
  for (const sign of [-1,1]) {
    const index=id=>3*(3800+id-(sign<0?(id<221?2074:2072):0))
    const root=index(90)
    const x0=sign*rest[root], z0=rest[root+2]-3.2
    for (const [first,last] of blocks) for (let id=first;id<=last;id++) {
      const k=index(id), x=sign*source[k], y=source[k+1], z=source[k+2]
      const tip=smooth(63,74,x)
      // Fade across the two vertex loops immediately inside the attachment.
      const rim=id<91 || id===221 || id===222
      const w=id>=378 ? .28+.36*tip : rim ? .68+.28*tip : 1
      const foot=smooth(-29,-44,y)*smooth(-53,-63,z)
      const [u,v,t]=relief.get(id)??zero
      // Flare rotates the pinna about the preauricular attachment.
      const dx=sign*rest[k]-x0+u+.87*foot*lobe
      const dz=rest[k+2]-z0+t+.055*size*(z+63)-.113*(y+18)
      const turn=flare*.22*smooth(63,73,x)
      const cos=Math.cos(turn),sin=Math.sin(turn)
      rest[k]+=sign*w*(dx*cos-dz*sin+x0-sign*rest[k])
      rest[k+1]+=w*(v+(.181+.135*size)*(y+19)+1.2-3.4*foot*lobe)
      rest[k+2]+=w*(dz*cos+dx*sin+z0-rest[k+2])
    }
  }
}
const blocks=[[69,200],[221,401]]
