// Orthographic reconstruction from the OUTER quadrilateral strip of each
// solid. Intersect the actual deformed rows with each screen meridian,
// then interpolate between intersections. The two eyes share a texture.
import {nx,ny,row,layer} from './solid.js'
import {shellZ} from './membrane.js'
// The solid covers Y = −11 … +29 mm, including the brow and forehead.
export const volumeRows=41,volumeColumns=55
const rows=volumeRows,columns=volumeColumns,cx=(columns-1)/2
const clamp=x=>Math.max(0,Math.min(1,x))
const mix=(x,y,t)=>x+(y-x)*t

function section(lid,x,R,out){
  const p=lid.positions,m=lid.material
  for(let j=0;j<ny;j++){
    const start=2*layer+j*row
    let a=start
    while(a<start+row-6&&p[a+3]<x)a+=3
    const t=clamp((x-p[a])/(p[a+3]-p[a]))
    const y=mix(p[a+1],p[a+4],t)
    const z=mix(p[a+2],p[a+5],t)
    // Remove the known macroscopic curvature before interpolation, so a
    // slanted grid does not facet the same smooth eyeball into 2 mm flats.
    const z0=shellZ(p[a]**2+p[a+1]**2,R)
    const z1=shellZ(p[a+3]**2+p[a+4]**2,R)
    out[5*j]=y
    out[5*j+1]=z-mix(z0,z1,t)
    out[5*j+2]=mix(m[a]-p[a],m[a+3]-p[a+3],t)
    out[5*j+3]=mix(m[a+1],m[a+4],t)-y
    out[5*j+4]=z-mix(p[a-2*layer+2],p[a-2*layer+5],t)
  }
}
export function project(top,bottom,c,eye,data){
  const upper=new Float64Array(5*ny),lower=new Float64Array(5*ny)
  const R=c.globeRadius,sign=eye?1:-1
  for(let i=0;i<columns;i++){
    const x=(i-cx)*sign
    section(top,x,R,upper)
    section(bottom,x,R,lower)
    const split=.5*(upper[0]+lower[0])
    for(let j=0;j<rows;j++){
      const y=j-11
      const dir=y>=split?1:-1
      const v=dir>0?upper:lower
      let a=0
      while(a<5*(ny-2)&&dir*(y-v[a+5])>0)a+=5
      const t=clamp(dir*(y-v[a])/Math.max(.001,dir*(v[a+5]-v[a])))
      const dest=4*(columns*(j+rows*eye)+i)
      data[dest]=mix(v[a+1],v[a+6],t)
      data[dest+1]=mix(v[a+2],v[a+7],t)
      const f=clamp(.5+(y-split)/3.6)
      const fade=f*f*(3-2*f)
      const shift=mix(v[a+3],v[a+8],t)
      data[dest+2]=dir>0?mix(lower[3],shift,fade):mix(shift,upper[3],fade)
      data[dest+3]=mix(v[a+4],v[a+9],t)
    }
  }
  // Integrate over the subcutaneous footprint before reconstructing Z.
  // Filter offset from the sclera, not the curvature of the eyeball itself.
  const start=eye*columns*rows*4
  const tmp=top.buffer??=new Float32Array(columns*rows)
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const a=columns*j+i,k=start+4*a
    tmp[a]=(6*data[k]+4*(data[k-(i?4:0)]+data[k+(i<columns-1?4:0)])+
      data[k-4*Math.min(i,2)]+data[k+4*Math.min(columns-1-i,2)])/16
  }
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const a=columns*j+i
    const z=(6*tmp[a]+4*(tmp[a-(j?columns:0)]+tmp[a+(j<rows-1?columns:0)])+
      tmp[a-columns*Math.min(j,2)]+tmp[a+columns*Math.min(rows-1-j,2)])/16
    data[start+4*a]=shellZ((i-cx)**2+(j-11)**2,R)+z
  }
}
