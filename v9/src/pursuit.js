// Poursuite du miroir : un seul filtre, entre la mesure de la caméra (15 à 30 par seconde) et l'image.
// Immobile, il lisse fort et rien ne tremble. En mouvement, il s'ouvre et prolonge la vitesse mesurée
// du temps que l'analyse a coûté : le visage arrive avec la personne, pas après elle.
const TAU=Math.PI*2,gate=v=>v*v*v/(v*v+1.2)
export class Pursuit{
  constructor(){this.map=new Map();this.stamp=-1;this.gap=.04}
  reset(){this.map.clear();this.stamp=-1}
  /** Nouvelle mesure ? `at` en millisecondes. À appeler avant les lectures d'une image. */
  begin(at,now,dt,smooth=.25){
    this.fresh=at!==this.stamp;if(this.fresh){if(this.stamp>=0)this.gap=Math.min(.2,Math.max(.008,(at-this.stamp)/1000));this.stamp=at}
    this.rest=3/(1+4*smooth);this.lead=Math.min(.075,Math.max(0,(now-at)/1000))*.6
    this.ease=dt>0?1-Math.exp(-dt/(.012+.05*smooth)):1;this.still=!(dt>0)
  }
  /** `scale` : amplitude qui vaut « un geste franc » pour cette voie. */
  read(key,value,scale=1){
    let s=this.map.get(key);if(!s||this.still){s={x:value,v:0,out:value,raw:value};this.map.set(key,s);return value}
    if(this.fresh){
      const h=this.gap,speed=(value-s.raw)/h/scale;s.raw=value;s.v+=(speed-s.v)*(1-Math.exp(-h/.035))
      const cut=this.rest+9*Math.abs(gate(s.v));s.x+=(value-s.x)*(1-Math.exp(-h*TAU*cut))
    }
    // Un geste qui s'arrête ne doit pas dépasser : la prolongation reste bornée à un huitième du geste.
    const ahead=Math.max(-.12,Math.min(.12,gate(s.v)*this.lead))*scale
    return s.out+=(s.x+ahead-s.out)*this.ease
  }
}
