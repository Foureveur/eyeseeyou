// Identity controls in the atlas frame (mm, +Y up, +Z anterior).
// Width offsets refer to both sides together. The measured extent also
// depends on the underlying identity and the shape of the vault.
export const vaultControls=[
  'Boîte crânienne',
  ['vaultSize','Taille · %',86,118,.5],
  ['vaultWidth','Largeur · mm',-18,22,.5],
  ['vaultHeight','Hauteur · mm',-14,18,.5],
  ['vaultLength','Longueur · mm',-16,20,.5],
  'Liaison',
  ['vaultLink','Couplage',0,1.35],
  'Voûte',
  ['vaultRound','Rondeur',-1,1],
  ['vaultApex','Vers l’avant · mm',-18,18,.5],
  ['vaultLean','Vers la droite · mm',-10,10,.5],
  'Front',
  ['foreheadWidth','Largeur front · mm',-14,16,.5],
  ['foreheadSlope','Recul · °',-10,16,.5],
  ['foreheadCurve','Bombé · mm',-6,8,.25],
  ['foreheadStart','Départ · mm',-6,12,.25],
  'Occiput',
  ['occipitalDepth','Relief · mm',-9,11,.5],
  ['occipitalHeight','Élévation · mm',-10,12,.5],
  ['occipitalCurve','Galbe latéral',-1,1]
]
export const vaultDefaults=Object.fromEntries(vaultControls.filter(Array.isArray)
  .map(([k])=>[k,({vaultSize:100,vaultLink:1,foreheadCurve:3.35})[k]??0]))
export const vault16={...vaultDefaults,vaultLink:0,foreheadCurve:0}
const look=changes=>({...vaultDefaults,...changes})
export const vaultLooks={
  Base:look({}),
  Ronde:look({vaultWidth:10,vaultLength:-10,vaultHeight:4,vaultRound:.52,foreheadCurve:4.65,occipitalHeight:4,occipitalCurve:.76}),
  Allongée:look({vaultWidth:-9,vaultLength:14,vaultApex:-6,foreheadSlope:6,occipitalDepth:2,occipitalCurve:.5}),
  Haute:look({vaultHeight:16,vaultWidth:-4,vaultRound:.38,vaultApex:6,foreheadSlope:-3,occipitalCurve:.26}),
  Basse:look({vaultHeight:-13,vaultWidth:6,vaultRound:-.52,foreheadSlope:10,occipitalHeight:-5}),
  Ample:look({vaultSize:111,vaultWidth:2,vaultApex:-4,foreheadWidth:2,foreheadCurve:3.6,occipitalDepth:3,occipitalCurve:.42})
}

function ease(a,b,x){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
// Keep the normal range linear. Beyond it, roll off large displacements
// continuously. These soft limits reduce the risk of folded triangles.
function limit(x,k){
  const d=Math.abs(x)-k
  return d<=0?x:Math.sign(x)*(k+1/(1/d+3/k))
}

export function sculptVault(c){
  if(c.subject==='cyclops')return null
  const p={...vaultDefaults,...c}
  if(Object.keys(vault16).every(k=>p[k]===vault16[k]))return null
  const size=limit((p.vaultSize-100)/100,.19)
  // Evaluate the linked spans once, from the independent base controls.
  // Never feed an effective width back into another control or saved file.
  const link=limit(p.vaultLink,1.4)
  const baseWidth=limit(61*size+.5*p.vaultWidth,15)
  const temple=limit(p.temple??0,1.2),spacing=limit((p.spacing??60)-60,7)
  const width=limit(baseWidth+link*(3.25*temple+.47*spacing),16)
  const flange=limit(link*(.46*baseWidth+.44*spacing),5.4)
  const socket=limit(link*(.185*baseWidth+1.12*temple),2.6)
  const start=13.5+limit(p.foreheadStart,12)
  const height=limit(89*size+p.vaultHeight,21)
  const length=limit(104*size+p.vaultLength,23)
  const round=limit(p.vaultRound,1.2)
  const apex=limit(p.vaultApex,19),lean=limit(p.vaultLean,12)
  const frontal=limit(.5*p.foreheadWidth,9),convex=limit(p.foreheadCurve+23*size,9)
  const slope=Math.tan(limit(p.foreheadSlope,17)*Math.PI/180)
  const occ=limit(p.occipitalDepth,12),rise=limit(p.occipitalHeight,13)

  const arc=limit(p.occipitalCurve,1.1)
  // Combined edits can put strongly opposing shears on the same patch.
  // Limit their joint excursion only beyond the single-control range.
  const extent=Math.hypot(width/15,height/21,length/23,round/1.2,apex/19,lean/12,
    frontal/9,convex/9,slope/.31,occ/12,rise/13,arc/1.1)
  const gain=extent>1.55?limit(extent,1.55)/extent:1
  // Shortening the skull and pushing the occiput forward both compress
  // the nape. Share a shortening allowance across those two commands.
  const shortening=Math.max(0,-length)+Math.max(0,-occ)
  const rear=gain*shortening>20?limit(gain*shortening,20)/shortening:gain

  return (x,y,z,out,i)=>{
    if(y<=-74)return
    const front=ease(-78,-6,z)
    const back=ease(-85,-141,z)
    const nape=ease(-64,4,y)
    const lateral=ease(6+15*ease(-49,-24,z),71,y)
    const upper=ease(21,64,y)
    const u=Math.abs(x)
    // Let the frontal convexity depart just above the brow, then blend
    // into the upper third. Keep the nose root and orbital margin quiet.
    const d=Math.max(0,y-start-3*ease(12,40,u))
    const brow=(1-Math.exp(-d*d/246))*Math.exp(-((y-39)**2)/1050)
      *(1+.17*ease(16,34,u))*ease(-47,1,z)*ease(97,74,y)
    const crown=ease(33,105,y)
    const vault=lateral+(1-lateral)*back*nape
    const reach=back+(ease(-49,-145,z)-back)*lateral
    const occiput=back*nape*ease(88,22,y)
    // Roll the rear shoulders forward about a fixed midline. The
    // transverse radius can vary independently of the sagittal profile.
    const roll=8*arc*occiput*x*x/(x*x+26*26)
    const dome=ease(35,104,y)
    // Carry a nearly rigid eye socket, then grade into the lateral wall.
    // The ear follows the temporal plane as a unit, without scaling.
    if((flange||socket)&&y<71&&z>-107){
      const orbit=ease(1,14,u)*ease(57,44,u)*ease(-36,-12,y)*ease(46,12,y)*ease(-47,-12,z)
      const rearSide=ease(-14,-49,z)
      const side=ease(43-14*rearSide,62.9,u)*ease(-107,-84,z)*(1-.42*rearSide)
        *ease(-35-33*rearSide,-8-38*rearSide,y)*(1-lateral)
      out[i]+=Math.sign(x)*(socket*orbit+flange*side)
    }
    out[i]+=gain*(x/67*(vault*width+lateral*front*frontal-11*round*dome)+lean*crown)
    out[i+1]+=gain*(height*ease(20,40,y)*Math.max(0,(y-24)/80)+rise*occiput)
    out[i+2]+=-rear*(length*reach*nape+occ*occiput)+gain*(apex*crown+roll
      +convex*brow-front*upper*slope*(y-33)
      -round*(z+63)*.12*dome)
  }
}

// Bone extents in rig coordinates. Use a fixed membership in the source
// frame so moving a vertex cannot change what the ruler measures.
export function vaultDimensions(groups,eyes){
  let left=Infinity,right=-Infinity,top=-Infinity,front=-Infinity,back=Infinity
  for(const {mesh,base,rest} of groups){
    if(!/^(Frontal|Parietal|Occipital|Temporal) bone/.test(mesh.name))continue
    for(let i=0;i<base.length;i+=3){
      if(base[i+1]<20)continue
      left=Math.min(left,rest[i])
      right=Math.max(right,rest[i])
      top=Math.max(top,rest[i+1])
      front=Math.max(front,rest[i+2])
      back=Math.min(back,rest[i+2])
    }
  }
  if(!Number.isFinite(top))return null
  return {width:right-left,height:top-(eyes[0].center[1]+eyes[1].center[1])/2,length:front-back,spacing:Math.hypot(...eyes[1].center.map((v,i)=>v-eyes[0].center[i]))}
}
// A few lateral fibres on the source atlas break the surface of Nova's
// forehead. Ease the paired frontalis into the subcutaneous layer at
// rest, before animation. The brow insertion and skull remain fixed.
export function seatFrontalis(base,p){
  for(let i=0;i<base.length;i+=3){
    const u=Math.abs(base[i]),y=base[i+1]
    const t=ease(20,36,y)*ease(76,54,y)*ease(25,41,u)
    if(!t)continue
    const x=p[i],dy=p[i+1]-16,dz=p[i+2]+68
    const scale=1.1*t/Math.max(1,Math.hypot(x,dy,dz))
    p[i]-=x*scale
    p[i+1]-=dy*scale
    p[i+2]-=dz*scale
  }
}
