// HM08 has two blind nasal vestibules. Follow the actual edge loops, from
// skin to alar margin, inner lining and vault. The last six vertices close
// the vault with eleven quads. Both sides start at the anterior end.
const vestibules=[
  [
    [274,298,303,308,313,285,333,286,326,323,322,364],
    [327,328,329,330,331,332,334,320,325,324,321,365],
    [348,349,350,351,352,353,354,344,347,346,345,366],
    [385,386,387,388,389,390,391,381,384,383,382,392],
    [393,394,395,396,397,398]
  ],[
    [2441,2462,2466,2470,2474,2452,2493,2453,2486,2483,2482,2522],
    [2487,2488,2489,2490,2491,2492,2494,2480,2485,2484,2481,2523],
    [2507,2508,2509,2510,2511,2512,2513,2503,2506,2505,2504,2524],
    [2543,2544,2545,2546,2547,2548,2549,2539,2542,2541,2540,2550],
    [2551,2552,2553,2554,2555,2556]
  ]
]

// Material depth belongs to the tissue and uses the same Catmull–Clark
// weights as the geometry, including the shared rim and the closed end.
const lining=[0,.07,.30,.72,1]
const widen=[.09,.19,.13,.09,.07]
const rotate=[.32,.82,.84,.62,.44]
const travel=[0,0,.21,.64,1]
const tether=[0,.43,.85,.96,1]

export function createNostrils(data,sub){
  const cage=new Float32Array(data.positions.length)
  for(const rows of vestibules)for(let r=0;r<rows.length;r++){
    for(const id of rows[r])cage[3*id]=lining[r]
  }
  // sub.apply reuses its output, so extract the scalar field now.
  const attr=sub.apply(cage),depth=new Float32Array(attr.length/3)
  for(let i=0;i<depth.length;i++)depth[i]=attr[3*i]

  // Called on a fresh animated cage, before subdivision. This preserves
  // both the original index and a common normal field across the alar rim.
  function shape(p,{nostrilDepth=1,nostrilWidth=0,nostrilAngle=0},rest){
    for(const rows of vestibules){
      // The sill travels with the cheek. The deeper lining is attached
      // to the nasal frame, so it only takes up part of that motion.
      if(rest)for(let r=1;r<rows.length;r++)for(const id of rows[r]){
        for(let i=3*id;i<3*id+3;i++)p[i]+=tether[r]*(rest[i]-p[i])
      }
      const rim=rows[1],side=Math.sign(p[3*rim[0]])
      let cx=0,cy=0,cz=0
      for(const id of rim){
        cx+=p[3*id];cy+=p[3*id+1];cz+=p[3*id+2]
      }
      cx/=rim.length;cy/=rim.length;cz/=rim.length
      // The vestibule bends posteriorly, towards the septum, underneath
      // the lateral crus. Follow the inclination of each moving aperture.
      const tip=3*rim[0],base=3*rim[5]
      const tilt=Math.atan2(p[tip+1]-p[base+1],p[tip+2]-p[base+2])
      const path=tilt+.53+.07*nostrilAngle
      const up=Math.cos(path),back=Math.sin(path)
      for(let r=0;r<rows.length;r++){
        const a=.19*nostrilAngle*rotate[r]
        const s=Math.sin(a),c=Math.cos(a)-1
        const reach=4.2*nostrilDepth*travel[r]
        // The lateral wall turns in sooner. Limit the taper so even a
        // narrow deep vestibule keeps its transverse section at the cap.
        const taper=reach/(1+.24*reach)
        for(const id of rows[r]){
          const i=3*id,x=p[i]-cx,y=p[i+1]-cy,z=p[i+2]-cz
          p[i]+=x*nostrilWidth*widen[r]-side*.35*reach-(side*.32+.181*x)*taper
          p[i+1]+=s*z+c*y+up*reach
          p[i+2]+=c*z-s*y-back*reach
        }
      }
    }
  }
  return {shape,depth}
}
