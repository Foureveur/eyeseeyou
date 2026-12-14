// Transverse support in skull space. x is local to the orbit, positive
// outwards on both sides. Use the same functions in shape.glsl & skin.glsl.
const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
export function headCurve(x,c){
  const half=.5*c.distance
  // Symmetric parabola about the nose. Zero at both globe centres.
  // Limit the slope for extreme experimental apertures and eye spacing.
  const sag=-.0038*x*(2*half+x)
  // Rounded transition from the frontal arc to the side plane. The
  // hinge does not move with the canthus or the gaze. Its derivative
  // tends towards the side slope instead of flattening out again.
  const d=x-c.templeStart
  const side=.5*(d+Math.sqrt(d*d+12.25))*ramp(x/12)
  return c.faceCurve*sag/Math.sqrt(1+sag*sag/196)-.62*c.templeDepth*side
}
export function outerSupport(x,c){
  // The actual sphere stays rigid. Only the continuation beyond its
  // silhouette is allowed to recede into the temple and nasal bridge.
  const start=c.globeRadius
  if(Math.abs(x)<=start)return 0
  // Match the root over a short distance. At the temple keep turning
  // all the way to the edge of the mesh (x = 26 mm at rest).
  const d=x-start
  const factor=x<0?ramp((-x-start)/10):1.08*d*d/(26+d*d)
  return headCurve(x,c)*factor
}
// Periorbital support. An oblique elliptical aperture defines the rim of
// the orbit. Its upper lip runs into the frontal arch, the lower one into
// the cheek. The zygoma sits lateral to the pupil. Keep the brow and nose
// adjustable in browProfile, which also supplies the physical solver.
export function orbitSection(x,h,root,c){
  const u=x/16.6,v=(h-.075*x)/13.4,q=u*u+v*v
  const band=(q-1.05)/.71
  // The infraorbital rim is buried by a wider malar pad. Carry most
  // of the change in depth above and beside the eye, not below it.
  const rim=(.34+2.32*ramp((h+10)/16))*Math.exp(-band*band)-1.8*Math.exp(-q*1.4)
  const dx=(x-9.6)/13.5,dy=(h+13.2-c.cheekHeight-.20*x)/6.7
  const malar=3.57*c.cheekVolume*Math.exp(-dx*dx-dy*dy)
  return (1-root)*(c.orbitalRim*rim+malar)
}
