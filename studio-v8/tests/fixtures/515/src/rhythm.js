// Mesure des intervalles affichés et résolution adaptative à hystérésis.
// Le mode de qualité fixe du banc court-circuite le contrôleur.
export class Rhythm {
  constructor(dpr=1) {
    this.dpr=dpr
    this.top=Math.min(1.75,dpr)
    this.scale=this.top
    this.reset()
  }
  reset(){
    this.sum=this.count=this.good=this.last=0
    this.fps=this.average=0
  }
  tick(now, adaptive) {
    const ms=this.last?now-this.last:0
    this.last=now
    if(ms<=0||ms>250) return
    this.sum+=ms
    this.count++
    if(this.sum<1000) return
    this.average=this.sum/this.count
    this.fps=1000/this.average
    this.count=this.sum=0
    if(!adaptive) return
    if(this.average>19.5) {
      this.scale=Math.max(.65,this.scale-.16)
      this.good=0
    } else if(this.average<17.45){
      if(++this.good>=6){this.scale=Math.min(this.top,this.scale+.08);this.good=0}
    } else this.good=0
  }
  ratio(quality){
    return {eco:.8, high:Math.min(1.65,this.dpr),max:Math.max(2,this.dpr),auto:this.scale}[quality]
  }
}
