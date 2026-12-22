// Ratios in a roll-corrected frontal frame. The scale combines width and
// height to avoid assigning all errors to the chin or to the temples.
export const landmarks=[33,133,159,145,263,362,386,374,127,356,234,454,93,323,132,361,
  172,397,136,365,150,379,152,98,327,2,61,291,0,13,14,17,107,336,105,334,70,300,55,285,52,282,46,276]
export function measurePortrait({points:p,width,height}){
  if(!(width>0&&height>0)||!landmarks.every(i=>Number.isFinite(p?.[i]?.x)&&Number.isFinite(p[i].y)))
    throw Error('Les repères du visage sont incomplets.')
  const dx=(p[263].x-p[33].x)*width,dy=(p[263].y-p[33].y)*height
  const d=Math.hypot(dx,dy)
  if(d<48)throw Error('Le visage est trop petit. Choisis une photo plus rapprochée.')
  const a=dx/d,b=dy/d
  const x=i=>(p[i].x-p[33].x)*width*a+(p[i].y-p[33].y)*height*b
  const y=i=>(p[i].y-p[33].y)*height*a-(p[i].x-p[33].x)*width*b
  const w=(l,r)=>x(r)-x(l),mid=(l,r)=>(y(l)+y(r))*.5
  const across=(w(127,356)+w(234,454)+w(93,323))/3,long=y(152)
  const scale=Math.sqrt(across*long)
  if(!(scale>50))throw Error('Choisis un visage entier vu de face.')
  const inlet=w(133,362),nose=y(2),mouth=mid(13,14)
  const stats=[
    across,long,w(132,361),w(172,397),w(136,365),w(150,379),
    (d+inlet)/2,(d-inlet)/2,
    mid(145,374)-mid(159,386),mid(133,362),
    w(98,327),nose,w(61,291),mouth,
    y(13)-y(0),y(17)-y(14),
    -mid(107,336),-mid(105,334),-mid(70,300),
    -mid(55,285),-mid(52,282),-mid(46,276)
  ].map(v=>100*v/scale)
  const skew=Math.abs(2*x(2)-d)/d,open=(y(14)-y(13))/scale
  const cropped=landmarks.some(i=>p[i].x<.004||p[i].y<.004||p[i].x>.996||p[i].y>.996)
  return {stats,skew,open,cropped}
}
