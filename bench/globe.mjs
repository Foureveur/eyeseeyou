import {flank} from '../src/render/solid.js'
import {nx,obstacle} from '../src/render/volume.js'

// Where the aperture extends beyond the sphere, show the continuation
// under the corners from the actual contact field, not an empty triangle.
export function cornerFaces(faces,project,g,c,depth,lids){
  const floor=obstacle(g,c,depth),[top,bottom]=lids.map(l=>l.positions)
  const limit=.69*c.globeRadius**2
  for(const dir of [1,-1]){
    let previous
    for(let i=flank;i<=Math.floor(nx/2);i++){
      const n=3*(dir<0?nx-1-i:i)
      const x=top[n],a=bottom[n+1],b=top[n+1]
      const strip=[]
      for(let j=0;j<=10;j++){
        const y=a+(b-a)*j/10
        strip.push(project(x,y,floor(x,y)-.06))
        if(!previous||!j||x*x+y*y<limit*.74)continue
        const p=previous[j-1],q=previous[j],r=strip[j],s=strip[j-1]
        const fill='hsl(194 31% '+(16+12*Math.min(1,c.globeRadius/Math.max(1,Math.abs(x))))+'%)'
        faces.push({depth:(p[2]+q[2]+r[2]+s[2])/4,p,q,r,s,fill,globe:true})
      }
      if(x*x<limit*.5)break
      previous=strip
    }
  }
}

// Globe in local XYZ. Material points on the corneal cap are cast
// radially from the centre of rotation. The colour identifies the cap.
export function globeFaces(faces,project,g,c,depth){
  const ax=g.x*28*Math.PI/180,ay=g.y*20*Math.PI/180
  const ca=Math.cos(ax),sa=Math.sin(ax),cb=Math.cos(ay),sb=Math.sin(ay)
  const R=c.globeRadius,r=c.corneaRadius,base=R+c.apex-r
  const rings=32,steps=48
  let previous
  for(let j=0;j<=rings;j++){
    const angle=Math.PI*j/rings
    const radius=Math.sin(angle),forward=Math.cos(angle)
    const cap=base*forward+Math.sqrt(Math.max(0,r*r-(base*radius)**2))
    const dist=Math.max(R,cap)
    const strip=[]
    for(let i=0;i<steps;i++){
      const phi=2*Math.PI*i/steps
      const x=radius*Math.cos(phi),y=radius*Math.sin(phi)
      const z=cb*forward-sb*y
      const u=ca*x+sa*z,v=cb*y+sb*forward,w=ca*z-sa*x
      const point=project(dist*u,dist*v,dist*w-depth)
      strip.push(point)
      if(i&&j)tile(previous[i-1],previous[i],strip[i],strip[i-1])
    }
    if(j)tile(previous.at(-1),previous[0],strip[0],strip.at(-1))
    previous=strip
    function tile(p,q,r,s){
      const X=r[0]-p[0],Y=r[1]-p[1],U=s[0]-q[0],V=s[1]-q[1]
      const cross=X*V-Y*U
      if(cross<=0)return
      const light=Math.max(0,Math.min(1,.38+.55*(p[2]+q[2]+r[2]+s[2])/4/R-.17*Math.cos(angle)))
      const value=j<=2?10:cap>R?24+40*light:17+29*light
      const fill='hsl('+(cap>R?'180 45% ':'194 33% ')+value+'%)'
      faces.push({depth:(p[2]+q[2]+r[2]+s[2])/4,p,q,r,s,fill,globe:true})
    }
  }
}
