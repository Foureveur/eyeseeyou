// Du cerveau (src/presence, inchangé depuis la V5) vers l'anatomie : paupières, sourcils,
// joues et tête. Les poids sont ceux des expressions OpenXR livrées avec GNM.
const pair=o=>Object.entries(o).flatMap(([k,v])=>[[k+'_l',v],[k+'_r',v]])
const mix=(both,one={})=>Object.fromEntries([...pair(both),...Object.entries(one)])
export const moods={
  neutre:{label:'Neutre',w:mix({lip_pressor:.06})},
  sourire:{label:'Sourire',w:mix({lip_corner_puller:.52,cheek_raiser:.50,dimpler:.14,lid_tightener:.12},{lip_corner_puller_l:.60})},
  complice:{label:'Complice',w:mix({lid_tightener:.30,cheek_raiser:.16},{lip_corner_puller_l:.42,dimpler_l:.3,outer_brow_raiser_l:.45,inner_brow_raiser_l:.12})},
  doute:{label:'Doute',w:mix({lid_tightener:.38,brow_lowerer:.36,lip_tightener:.3},{outer_brow_raiser_r:.7,brow_lowerer_r:.08,mouth_left:.12})},
  surprise:{label:'Surprise',w:mix({inner_brow_raiser:.85,outer_brow_raiser:.85,upper_lid_raiser:.62},{jaw_drop:.17})},
  colere:{label:'Colère',w:mix({brow_lowerer:.95,lid_tightener:.55,nose_wrinkler:.32,lip_pressor:.55,upper_lid_raiser:.3})},
  peine:{label:'Peine',w:mix({inner_brow_raiser:.92,brow_lowerer:.34,lip_corner_depressor:.55,lid_tightener:.16},{chin_raiser_b:.45})},
  degout:{label:'Dégoût',w:mix({nose_wrinkler:.72,upper_lip_raiser:.36,brow_lowerer:.42,lid_tightener:.4,cheek_raiser:.25})}
}
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),rad=Math.PI/180

export class Behaviour{
  constructor(face){
    this.face=face;this.weights=new Float32Array(face.shapes.length);this.mood=new Float32Array(face.shapes.length)
    this.last=new Float32Array(face.shapes.length).fill(9);this.lastEye=new Float32Array(face.shapes.length).fill(9)
    this.lastGaze=[9,9,9,9];this.head={yaw:0,pitch:0,roll:0};this.flush=0
  }
  /** dt nul : pose immédiate, déterministe (captures, pause). */
  step(dt,f,c){
    const {face,weights:w,mood}=this,ix=face.index,k=dt>0?1-Math.exp(-dt/.16):1
    const target=moods[c.mood]?.w??{}
    for(const name in ix){const i=ix[name],t=(target[name]??0)*c.intensity;mood[i]+=(t-mood[i])*k;w[i]=mood[i]}
    const add=(n,v)=>{w[ix[n]]+=v},t=f.time,live=c.life
    // Contractions fines, lentes et asymétriques.
    const drift=(a,b)=>Math.sin(t*a+b)*.6+Math.sin(t*a*2.31+b*1.7)*.4
    add('inner_brow_raiser_l',live*(.035+.045*drift(.37,1)));add('inner_brow_raiser_r',live*(.03+.045*drift(.37,1.3)))
    add('brow_lowerer_l',live*(.05*clamp(f.tension-.2)+.025*drift(.23,4)));add('brow_lowerer_r',live*(.05*clamp(f.tension-.2)+.025*drift(.23,4.4)))
    add('lip_pressor_l',live*.05*(1+drift(.19,2)));add('lip_pressor_r',live*.05*(1+drift(.19,2.4)))
    add('jaw_drop',live*.004*(1+f.breath))
    // Pose de bouche réglée à la main, ajoutée à l'humeur.
    const both=(n,v)=>{if(v){add(n+'_l',v);add(n+'_r',v)}}
    if(c.mouthOpen)add('jaw_drop',c.mouthOpen*.8)
    both('upper_lip_raiser',c.teethTop*.75);both('lower_lip_depressor',c.teethLow*.9)
    both(c.smile<0?'lip_corner_depressor':'lip_corner_puller',Math.abs(c.smile)*.9)
    both('lip_stretcher',c.lipStretch*.8);both('lip_pucker',c.pucker*.9);both('lip_pressor',c.lipPress*.8)
    if(c.funnel)for(const q of ['lb','lt','rb','rt'])add('lip_funneler_'+q,c.funnel*.8)
    // La tête prend une part du regard, avec retard. Les yeux compensent.
    const share=c.headFollow,hk=dt>0?1-Math.exp(-dt/.42):1
    this.head.yaw+=((f.x*28*share)*rad-this.head.yaw)*hk;this.head.pitch+=((f.y*20*share*.8)*rad-this.head.pitch)*hk
    this.head.roll+=((-f.x*3*share+live*.35*drift(.11,3))*rad-this.head.roll)*hk
    const gaze={},lids={}
    // Écran gauche = côté droit du sujet.
    for(const [side,e,s] of [[2,f.right,'l'],[3,f.left,'r']]){
      const yaw=clamp(e.x*28*rad-this.head.yaw,-.62,.62),pitch=clamp(e.y*20*rad-this.head.pitch,-.5,.42)
      gaze[side]=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];lids[side]=[yaw,pitch]
      const blink=clamp(e.blink),open=1-blink
      add('eyes_look_down_'+s,clamp(-pitch/.52)*open);add('eyes_look_up_'+s,clamp(pitch/.42)*open)
      add('eyes_look_right_'+s,clamp(-yaw/.6));add('eyes_look_left_'+s,clamp(yaw/.6))
      const tone=clamp(1-(e.upper-blink)/Math.max(.05,open),0,1)-.88 // écart au tonus de repos
      add('upper_lid_raiser_'+s,(c.opening+clamp(tone*.7,-.25,.3))*open)
      add('lid_tightener_'+s,.10*clamp(f.tension)*open)
      const i=ix['eyes_closed_'+s];w[i]=blink*1.10
      // L'orbiculaire tire la joue et le sourcil pendant la fermeture.
      add('cheek_raiser_'+s,blink*.16);add('brow_lowerer_'+s,blink*.07)
      for(const n of ['upper_lid_raiser_','lid_tightener_'])w[ix[n+s]]*=1-.8*blink
    }
    this.gaze=gaze;this.angles=lids
    this.flush+=((c.mood==='colere'?.55:c.mood==='sourire'?.16:0)*c.intensity-this.flush)*(dt>0?1-Math.exp(-dt/2.4):1)
    // Niveau de recalcul : rien, paupières, ou visage entier.
    let full=false,eyes=false
    for(let i=0;i<w.length;i++){
      const d=Math.abs(w[i]-this.last[i])
      if(face.eyeShapes[i]?Math.abs(w[i]-this.lastEye[i])>.002:d>.004){if(face.eyeShapes[i])eyes=true;else full=true}
    }
    const g=[...gaze[2].slice(0,2),...gaze[3].slice(0,2)]
    if(g.some((x,i)=>Math.abs(x-this.lastGaze[i])>.004))eyes=true
    if(full||eyes){this.lastEye.set(w);this.lastGaze=g;if(full)this.last.set(w)}
    return full?'full':eyes?'eyes':''
  }
  invalidate(){this.last.fill(9)}
}
