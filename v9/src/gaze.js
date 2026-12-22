// Géométrie du regard. Tout se passe dans un même espace, en mètres : la caméra virtuelle, le point
// regardé et les deux yeux. Le cerveau décide où et quand regarder ; ici, chaque œil s'oriente vers
// ce point depuis sa propre place. Convergence, parallaxe et compensation de la tête en découlent.
import {rotation} from './render.js'
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),rad=Math.PI/180
export const gazeDefaults={parallax:1,vergence:1,kappa:2.6,crossEye:0,eyeLock:.6,viewScale:1,viewHeight:0,chin:-5}
/** Amplitude des axes du cerveau : ±1 vaut 36° en largeur, 26° en hauteur. */
export const SPAN=[36*rad,26*rad]
// La distance voyage en dioptries, comme la commande de convergence : 0 → 2 m, 1 → 14 cm.
export const nearOf=d=>clamp((1/Math.max(.05,d)-.5)/6.5),distanceOf=n=>1/(.5+6.5*clamp(n))
const turn=(m,v)=>[0,1,2].map(i=>m[i]*v[0]+m[4+i]*v[1]+m[8+i]*v[2]),back=(m,v)=>[0,1,2].map(i=>m[i*4]*v[0]+m[i*4+1]*v[1]+m[i*4+2]*v[2])
export const angles=v=>[Math.atan2(v[0],v[2]),Math.atan2(v[1],Math.hypot(v[0],v[2]))]
const dir=(yaw,pitch)=>[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)]

/** Point du monde → consigne du cerveau, vue du milieu des deux yeux. */
export function aim(point,centre){
  const v=point.map((x,i)=>x-centre[i]),[yaw,pitch]=angles(v)
  return {x:clamp(yaw/SPAN[0],-1,1),y:clamp(pitch/SPAN[1],-1,1),near:nearOf(Math.hypot(...v))}
}
/** Orientation de chaque œil, dans le repère de la tête. `h` : tête, `look` : [lacet, tangage] du monde. */
export function binocular(joints,h,look,distance,c){
  const m=rotation(h.yaw,h.pitch,h.roll,joints[1],[h.x,h.y,h.z]).m4,p=joints[1]
  const place=j=>turn(m,j).map((x,i)=>x+m[12+i]),eyes=[2,3].map(s=>place(joints[s])),mid=eyes[0].map((x,i)=>(x+eyes[1][i])/2)
  const axis=dir(...look),point=mid.map((x,i)=>x+axis[i]*distance),same=angles(back(m,axis)),out={}
  for(const s of [2,3]){
    const own=angles(back(m,point.map((x,i)=>x-eyes[s-2][i]))),side=s===2?1:-1
    // Angle kappa : la pupille pointe un peu vers la tempe quand la fovéa vise la cible.
    out[s]=[0,1].map(i=>same[i]+(own[i]-same[i])*c.vergence);out[s][0]+=side*c.kappa*rad*Math.min(1,c.vergence)
    if(c.crossEye)out[s][0]-=side*c.crossEye*rad*(s===2?1:.12)
  }
  return {out,mid,point}
}

/**
 * Où se trouve la personne, d'après la webcam : mètres, depuis la caméra, vers la droite et le haut de l'écran.
 * L'écart entre les yeux donne l'échelle ; la matrice du visage corrige la distance quand la tête tourne.
 */
export function locate(marks,matrix,aspect){
  const half=.60,tall=half/Math.max(.2,aspect),wide=aspect>=1?half:half*aspect,high=aspect>=1?tall:half // demi-champ, environ 62° sur le grand côté
  const ray=i=>[(1-2*marks[i].x)*wide,(1-2*marks[i].y)*high]
  const a=marks[33],b=marks[263],span=Math.hypot((b.x-a.x)*2*wide,(b.y-a.y)*2*high,((b.z??0)-(a.z??0))*2*wide)
  let z=.089/Math.max(.01,span)
  if(matrix?.length===16&&matrix[14]<-5){const q=-matrix[14]*.01*.613/high-.045;if(q>.1&&q<4)z=z*.35+clamp(q,z*.7,z*1.45)*.65}
  const at=i=>{const [u,v]=ray(i);return [u*z,v*z]},[x,y]=at(168)
  const off=i=>{const [u,v]=at(i);return [u-x,v-y]}
  return {x,y,z,eyeL:off(marks[473]?473:263),eyeR:off(marks[468]?468:33),mouth:off(13)}
}
/** Position lissée de la personne devant l'écran : immobile au repos, vive quand elle bouge. */
export class Viewer{
  constructor(){this.at=null;this.weight=0}
  step(dt,seen,rise){
    if(seen){
      const goal=[seen.x,seen.y+rise,seen.z];if(!this.at)this.at=goal
      this.at.forEach((v,i)=>{const e=goal[i]-v,tau=.17/(1+Math.abs(e)/(i===2?.05:.018));this.at[i]=v+e*(1-Math.exp(-dt/tau))})
    }
    this.weight+=((seen?1:0)-this.weight)*(1-Math.exp(-dt/(seen?.35:1.1)));if(!seen&&this.weight<.004){this.weight=0;this.at=null}
  }
  /** Angle de vue devant l'écran, en radians, et distance. */
  get view(){
    if(!this.at)return {yaw:0,pitch:0,z:.55}
    const [x,y,z]=this.at,w=this.weight;return {yaw:clamp(Math.atan2(x,z),-.8,.8)*w,pitch:clamp(Math.atan2(y,Math.hypot(x,z)),-.5,.5)*w,z:.55+(z-.55)*w}
  }
}
