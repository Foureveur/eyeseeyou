// Transverse support in skull space. x is local to the orbit, positive
// outwards on both sides. Use the same functions in shape.glsl & skin.glsl.
const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
export function headCurve(x,c){
  const half=.5*c.distance
  // Symmetric parabola about the nose. Zero at both globe centres.
  // Limit the slope for extreme experimental apertures and eye spacing.
  const sag=-.0038*x*(2*half+x)
  const lateral=ramp((x-3)/25)
  return c.faceCurve*sag/Math.sqrt(1+sag*sag/196)-3.4*c.templeDepth*lateral
}
export function outerSupport(x,c){
  // The actual sphere stays rigid. Only the continuation beyond its
  // silhouette is allowed to recede into the temple and nasal bridge.
  const start=c.globeRadius
  if(Math.abs(x)<=start)return 0
  // Match the root over a short distance. At the temple keep turning
  // all the way to the edge of the mesh (x = 26 mm at rest).
  const d=x-start
  const factor=x<0?ramp((-x-start)/10):1.55*d*d/(144+d*d)
  return headCurve(x,c)*factor
}
export function malar(x,h,root,c){
  const dx=(x-4.8)/14.8,dy=(h+12.8-.17*x)/6.7
  return 3.2*c.cheekVolume*(1-root)*Math.exp(-dx*dx-dy*dy)
}
