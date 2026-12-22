// Work on the coarse cage before subdivision. Fit a separate quadratic
// height field around each cheek point. Re-evaluate the coordinates of the
// moving patch so an upward slide is not mistaken for a bulge at rest.
function smooth(a,b,v){
  const u=Math.max(0,Math.min(1,(v-a)/(b-a)))
  return u*u*u*(10+u*(6*u-15))
}
const diag=Math.SQRT1_2
// Symmetric, positive definite normal system with a small regularizer.
// Only the intercept of the fitted paraboloid is needed.
function intercept(A){
  for(let k=0;k<6;k++){
    const pivot=7*k
    A[pivot+k]+=k<3?1e-6:.003
    for(let i=k+1;i<6;i++){
      const row=7*i,t=A[row+k]/A[pivot+k]
      for(let j=k+1;j<=6;j++)A[row+j]-=t*A[pivot+j]
    }
  }
  for(let i=5;i>=0;i--){
    const row=i*7
    for(let j=i+1;j<6;j++)A[row+6]-=A[row+j]*A[7*j+6]
    A[row+6]/=A[row+i]
  }
  return A[6]
}
export function templeSurface({positions:p,left,right,quads}){
  const lid=new Set([...left.flat(),...right.flat()])
  const area=new Float64Array(p.length/3)
  // Area weights prevent densely packed orbital loops dominating the fit.
  for(let i=0;i<quads.length;i+=4){
    const a=3*quads[i],b=3*quads[i+1],c=3*quads[i+2],d=3*quads[i+3]
    const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2]
    const u=p[d]-p[b],v=p[d+1]-p[b+1],w=p[d+2]-p[b+2]
    const weight=.125*Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)
    for(let j=0;j<4;j++)area[quads[i+j]]+=weight
  }
  // Flood the exterior from the two lateral rim vertices. The buried
  // socket occupies the same projected coordinates as the outer skin.
  const neighbors=Array.from({length:p.length/3},()=>[])
  for(let i=0;i<quads.length;i++)neighbors[quads[i]].push(quads[i%4===3?i-3:i+1])
  const outer=new Set([147,2323])
  for(const id of outer)for(const j of neighbors[id]){
    if(!lid.has(j)&&Math.abs(p[j*3])>22&&Math.abs(p[j*3+1])<60&&p[j*3+2]>-46)outer.add(j)
  }
  const sources=[],rows=[]
  for(let i=0;i<p.length;i+=3){
    const u=Math.abs(p[i]),y=p[i+1],z=p[i+2]
    if(u<24||z< -44||y< -58||y>45||u+z<12||!outer.has(i/3))continue
    sources.push(i)
    const inner=43.05-13*smooth(-3,-18,y)
    const weight=smooth(inner,inner+11,u)*smooth(-32,-13,z)
      *smooth(24,7,y)*smooth(-38,-17,y)
    if(weight)rows.push({i,weight,sign:Math.sign(p[i]),near:[]})
  }
  for(const {i,near} of rows)for(const j of sources){
    if((p[j]-p[i])**2+(p[j+1]-p[i+1])**2+(p[j+2]-p[i+2])**2<34**2)near.push(j)
  }
  const delta=new Float64Array(rows.length),A=new Float64Array(42),q=new Float64Array(7)
  q[0]=1
  return function fair(posed,strength){
    if(!strength)return
    for(let n=0;n<rows.length;n++){
      const {i,weight,sign,near}=rows[n]
      A.fill(0)
      for(const j of near){
        const x=sign*(posed[j]-posed[i]),z=posed[j+2]-posed[i+2]
        const a=(x-z)*diag/21,b=(posed[j+1]-posed[i+1])/27
        const d=1-a*a-b*b
        if(d<=0)continue
        const w=area[j/3]*d*d*d
        q[1]=a;q[2]=b;q[3]=a*a;q[4]=a*b;q[5]=b*b;q[6]=(x+z)*diag
        for(let k=0;k<6;k++){
          const v=q[k]*w
          for(let l=0;l<=6;l++)A[7*k+l]+=v*q[l]
        }
      }
      const fit=intercept(A)
      delta[n]=diag*weight*strength*1.6*Math.tanh(fit/1.6)
    }
    for(let n=0;n<rows.length;n++){
      const {i,sign}=rows[n]
      posed[i]+=sign*delta[n]
      posed[i+2]+=delta[n]
    }
  }
}
