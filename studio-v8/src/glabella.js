// The forward silhouette at 90° runs through the midline, between the
// paired orbital rims. Register its crest and saddle on the same lattice.
export const glabellaDefaults={glabellaProjection:4.5,glabellaHeight:0,radixDepth:2.05}
export const glabellaControls=[
  ['glabellaProjection','Bosse du profil · mm',-1,7,.05],
  ['glabellaHeight','Position de la bosse · mm',-4,6,.1],
  ['radixDepth','Creux à la racine du nez · mm',-1,4,.05]
]
const bell=t=>Math.exp(-t*t)
const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
function fade(a,b,x){
  const u=limit((x-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
export function sculptGlabella(c){
  const p={...glabellaDefaults,...c}
  const projection=limit(p.glabellaProjection,-3,9)
  const crest=16.8+limit(p.glabellaHeight,-6,9)
  const depth=limit(p.radixDepth,-2,5)
  if(p.subject==='cyclops'||(!projection&&!depth))return ()=>{}
  return function point(x,y,z,out,i){
    const u=Math.abs(x)
    if(u>=34||y<=-16||y>=47||z<=0)return
    const front=fade(0,14,z)*fade(34,22,u)*fade(-16,-7,y)*fade(47,32,y)
    const clearance=1-fade(7,14,u)*fade(13,5,y)
    if(!clearance)return
    const dy=y-crest
    const arch=bell(dy/(8.2+3.1*fade(-2,7,dy)))*bell(u/17)
    const root=bell((y-5.3)/7)*bell(u/9.3)
    out[i+2]+=front*clearance*(projection*arch-depth*root)
  }
}
