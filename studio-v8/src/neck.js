import {Quaternion,Vector3} from 'three'

const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

// Bind once in neutral HM08 material coordinates (mm). The attachment
// climbs towards the nape, but stays below the chin and behind the jaw.
// The 200 boundary vertices lie at y = −125 to −124.3 mm after subdivision.
export function bindNeck(reference){
  const indices=[],weights=[]
  for(let i=0;i<reference.length;i+=3){
    const y=reference[i+1],z=reference[i+2]
    if(y>=-50||z>=-24)continue
    const top=-50-51*smooth((z+100)/76)
    if(y>=top)continue
    indices.push(i)
    weights.push(smooth((top-y)/(top+124)))
  }
  const inv=new Quaternion(),rotation=new Quaternion()
  const shift=new Vector3(),point=new Vector3()
  // Apply once to fresh posed skin before recomputing its normals. A
  // rigid inverse cancels head motion at the collar. Interpolating the
  // rotation separately avoids shrinking the neck during a turn.
  return function compensate(positions,head,amount=1){
    if(!(amount>0))return positions
    const {quaternion:q,position:t}=head
    if(!q.x&&!q.y&&!q.z&&!t.x&&!t.y&&!t.z)return positions
    inv.copy(q).invert()
    shift.copy(t).negate().applyQuaternion(inv)
    const strength=Math.min(amount,1)
    for(let j=0;j<indices.length;j++){
      const i=indices[j],w=strength*weights[j]
      rotation.identity().slerp(inv,w)
      point.fromArray(positions,i).applyQuaternion(rotation).addScaledVector(shift,w).toArray(positions,i)
    }
    return positions
  }
}
