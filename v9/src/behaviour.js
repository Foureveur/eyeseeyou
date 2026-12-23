// Du cerveau (src/presence, inchangé depuis la V5) vers l'anatomie : paupières, sourcils,
// joues et tête. Les poids sont ceux des expressions OpenXR livrées avec GNM.
import {SPAN,binocular,distanceOf} from './gaze.js'
import {Pursuit} from './pursuit.js'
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

// Gestes brefs, repris des études de la V8 : montée, maintien, relâche, en secondes. Le côté dominant porte l'asymétrie.
const gestures={
  salut:{rise:.15,hold:.10,fall:.46,w:{inner_brow_raiser:.42,outer_brow_raiser:.46,upper_lid_raiser:.26}},
  sursaut:{rise:.09,hold:.16,fall:.7,w:{inner_brow_raiser:.60,outer_brow_raiser:.52,upper_lid_raiser:.50}},
  question:{rise:.57,hold:.8,fall:.85,lean:.85,w:{outer_brow_raiser:.52,inner_brow_raiser:.16,lid_tightener:.12}},
  amorce:{rise:.75,hold:1.3,fall:1.3,lean:.55,w:{lip_corner_puller:.24,cheek_raiser:.18,dimpler:.12,lid_tightener:.10}},
  effort:{rise:.48,hold:.9,fall:.82,lean:.12,w:{brow_lowerer:.34,lid_tightener:.24,inner_brow_raiser:.08}},
  retenue:{rise:.35,hold:.55,fall:.7,lean:.25,w:{lip_pressor:.38,lip_tightener:.18,chin_raiser_b:.14}}
}
// L'œil seul va rarement au-delà de 20° : passé ce confort il freine, et n'atteint jamais son maximum.
const soft=(x,a,m)=>{const v=Math.abs(x);return v<=a?x:Math.sign(x)*(a+(m-a)*(1-Math.exp(-(v-a)/(m-a))))}
const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
const pulse=(t,g)=>ease(t/g.rise)*(1-ease((t-g.rise-g.hold)/g.fall))
const between=(a,b)=>a+Math.random()*(b-a)

export class Behaviour{
  constructor(face){
    this.face=face;this.weights=new Float32Array(face.shapes.length);this.mood=new Float32Array(face.shapes.length)
    this.last=new Float32Array(face.shapes.length).fill(9);this.lastEye=new Float32Array(face.shapes.length).fill(9)
    this.lastGaze=[9,9,9,9];this.head={yaw:0,pitch:0,roll:0,x:0,y:0,z:0};this.flush=0
    this.acts=[];this.state='repos';this.next=6;this.pose={yaw:0,pitch:0,roll:0,until:0};this.idle={yaw:0,pitch:0,roll:0};this.warm=0
  }
  play(name,gain=1,t=this.now??0){const side=Math.random()<.62?1:-1;this.acts.push({g:gestures[name],t,gain,side})}
  /** Ce que l'attention fait au visage : il remarque, s'interroge, cherche, se retient. */
  react(f,c){
    const t=f.time,k=c.react;this.now=t
    if(f.state!==this.state){
      const from=this.state;this.state=f.state
      if(f.state==='alerte')this.play(from==='repos'||from==='recherche'?'salut':'sursaut',k*(1-.6*f.habituation),t)
      else if(f.state==='recherche')this.play('effort',k,t+.15)
      else if(f.state==='détour'&&Math.random()<.3)this.play(Math.random()<.6?'retenue':'question',k*between(.35,.8),t)
    }
    // Attention installée : un geste léger de temps en temps, jamais à intervalle fixe.
    if(t>this.next){
      if(f.engagement>.6&&f.attentionTime>1.5)this.play(['question','amorce','effort','amorce'][Math.floor(Math.random()*4)],k*between(.5,1),t)
      this.next=t+between(4,10)*(1.5-f.curiosity)
    }
    this.acts=this.acts.filter(a=>t-a.t<a.g.rise+a.g.hold+a.g.fall)
    for(const {g,t:at,gain,side} of this.acts){
      const p=t<at?0:pulse(t-at,g)*gain,lean=g.lean??.08
      for(const [n,v] of Object.entries(g.w)){
        if(n+'_l' in this.face.index){this.weights[this.face.index[n+'_l']]+=v*p*(side>0?1:1-lean);this.weights[this.face.index[n+'_r']]+=v*p*(side<0?1:1-lean)}
        else this.weights[this.face.index[n]]+=v*p
      }
    }
  }
  /** dt nul : pose immédiate, déterministe (captures, pause). */
  step(dt,f,c,cam=null){
    // cam.sample : expression mesurée (miroir) · cam.echo : ce que la personne exprime, repris avec retard.
    const sample=cam?.sample??null;if(sample)this.held=sample
    this.blend=dt>0?(this.blend??0)+((sample?1:0)-(this.blend??0))*(1-Math.exp(-dt/(sample?.18:.45))):+!!sample
    if(this.blend<.002){this.blend=0;this.held=null;this.seen=null;this.pursuit?.reset()}
    const mk=this.blend
    const {face,weights:w,mood}=this,ix=face.index,k=dt>0?1-Math.exp(-dt/.16):1
    const target=moods[c.mood]?.w??{}
    for(const name in ix){const i=ix[name],t=(target[name]??0)*c.intensity;mood[i]+=(t-mood[i])*k;w[i]=mood[i]}
    const both=(n,v)=>{if(v){add(n+'_l',v);add(n+'_r',v)}}
    const add=(n,v)=>{w[ix[n]]+=v},t=f.time,live=c.life*(1-mk)
    if(dt>0&&live)this.react(f,c)
    // Contractions fines, lentes et asymétriques.
    const drift=(a,b)=>Math.sin(t*a+b)*.6+Math.sin(t*a*2.31+b*1.7)*.4
    add('inner_brow_raiser_l',live*(.035+.045*drift(.37,1)));add('inner_brow_raiser_r',live*(.03+.045*drift(.37,1.3)))
    add('brow_lowerer_l',live*(.05*clamp(f.tension-.2)+.025*drift(.23,4)));add('brow_lowerer_r',live*(.05*clamp(f.tension-.2)+.025*drift(.23,4.4)))
    add('lip_pressor_l',live*.05*(1+drift(.19,2)));add('lip_pressor_r',live*.05*(1+drift(.19,2.4)))
    add('jaw_drop',live*.005*(1+f.breath))
    // Regard tenu : le front se concentre et la paupière basse se tend tant que l'attention dure.
    const held=live*c.react*(f.engagement??0)*ease(((f.attentionTime??0)-.3)/1.1)*(1-.6*(f.habituation??0))
    add('brow_lowerer_l',held*.13);add('brow_lowerer_r',held*.10);add('inner_brow_raiser_l',held*.07);add('inner_brow_raiser_r',held*.05)
    // Contagion : le sourire ou la surprise d'en face gagne le visage en une demi-seconde.
    const echo=this.echo??={smile:0,brow:0,jaw:0},ek=dt>0?1-Math.exp(-dt/.42):0
    for(const q in echo)echo[q]+=(((cam?.echo?.[q]??0)*c.echo)-echo[q])*ek
    if(echo.smile>.004){add('lip_corner_puller_l',echo.smile*.56);add('lip_corner_puller_r',echo.smile*.47);both('cheek_raiser',echo.smile*.44);both('dimpler',echo.smile*.12)}
    if(echo.brow>.004){both('inner_brow_raiser',echo.brow*.45);both('outer_brow_raiser',echo.brow*.40);both('upper_lid_raiser',echo.brow*.18)}
    if(echo.jaw>.004)add('jaw_drop',echo.jaw*.10)
    // Miroir : les muscles mesurés, lissés entre deux images de la caméra.
    if(mk){
      const m=this.held,s=this.seen??={w:{},head:{},eyes:{left:{},right:{}}},p=this.pursuit??=new Pursuit()
      p.begin(m.at??0,performance.now(),dt,c.mirrorSmooth)
      for(const n in m.w){
        const zone=/brow/.test(n)?c.mirrorBrows:/nose|cheek_puff/.test(n)?1:c.mirrorMouth
        add(n,clamp((s.w[n]=p.read(n,m.w[n]))*zone*c.mirrorGain,0,1.5)*mk)
      }
      for(const n of ['yaw','pitch','roll'])s.head[n]=p.read(n,m.head[n],.5)
      for(const n of ['tx','ty','tz'])s.head[n]=p.read(n,m.head[n],20)
      for(const e of ['left','right'])for(const n of ['x','y','blink','wide','squint'])s.eyes[e][n]=p.read(e+n,m.eyes[e][n])
    }
    // Pose de bouche réglée à la main, ajoutée à l'humeur.
    if(c.mouthOpen)add('jaw_drop',c.mouthOpen*.8)
    both('upper_lip_raiser',c.teethTop*.75);both('lower_lip_depressor',c.teethLow*.9)
    both(c.smile<0?'lip_corner_depressor':'lip_corner_puller',Math.abs(c.smile)*.9)
    both('lip_stretcher',c.lipStretch*.8);both('lip_pucker',c.pucker*.9);both('lip_pressor',c.lipPress*.8)
    if(c.funnel)for(const q of ['lb','lt','rb','rt'])add('lip_funneler_'+q,c.funnel*.8)
    if(c.tongueOut)add('jaw_drop',c.tongueOut*.24)
    // Langue : consigne réglée à la main ; bouche entrouverte, elle bouge un peu et revient se poser.
    const jaw=clamp(w[ix.jaw_drop]*4-.3),slack=live*jaw*(1-.8*(c.tongueOut||0)),tongue=face.tongue
    tongue.out=c.tongueOut||0;tongue.up=clamp((c.tongueUp||0)+slack*(.14*drift(.31,7)+.10*Math.max(0,drift(.83,2))),-1,1);tongue.side=clamp((c.tongueSide||0)+slack*.16*drift(.23,9),-1,1)
    this.smile(w,ix,1-mk)
    // La tête prend une part du regard, avec retard. Les yeux compensent.
    const share=c.headFollow,hk=dt>0?1-Math.exp(-dt/.42):1
    // Les yeux partent seuls pour un petit écart ; au-delà de 8 à 10°, la tête suit pour de bon.
    const lead=(v,k)=>v*k*1.45*Math.abs(v)/(Math.abs(v)+.14)
    this.head.yaw+=(lead(f.x*SPAN[0],share)-this.head.yaw)*hk;this.head.pitch+=(lead(f.y*SPAN[1],share*.8)-this.head.pitch)*hk
    this.head.roll+=((-f.x*3*share+live*.35*drift(.11,3))*rad-this.head.roll)*hk
    // Posture : de petits changements d'appui, puis la respiration.
    const still=dt>0&&live?1:0,po=this.pose,id=this.idle
    if(still&&t>po.until){
      const near=f.engagement>.5?1:.6;Object.assign(po,{yaw:between(-2,2)*near,pitch:between(-1.6,1.2)*near,roll:between(-2.6,2.6)*near,until:t+between(2.2,6.5)})
    }
    const ik=still?1-Math.exp(-dt/.75):1
    for(const q of ['yaw','pitch','roll'])id[q]+=(still*po[q]*c.posture*rad-id[q])*ik
    const air=still*f.breath*c.breathing
    this.out={yaw:this.head.yaw+id.yaw,pitch:this.head.pitch+id.pitch+air*.22*rad,roll:this.head.roll+id.roll,x:0,y:air*.0007,z:air*.0004}
    if(mk){
      const h=this.seen.head,k=c.mirrorHead,o=this.out,to=(n,v)=>{o[n]+=(v-o[n])*mk}
      to('yaw',h.yaw*k);to('pitch',h.pitch*k);to('roll',h.roll*k);to('x',h.tx*.0015*k);to('y',h.ty*.0014*k);to('z',h.tz*.0013*k)
    }
    // Port de tête : le modèle lève le menton ; les yeux compensent et restent sur leur cible.
    const carriage=(c.chin??0)*rad;this.out.pitch+=carriage
    const gaze={},lids={},sight=binocular(face.joints,this.out,[f.x*SPAN[0],f.y*SPAN[1]],distanceOf(f.near),c)
    this.eyes=sight.mid
    // Miroir : la moyenne des deux yeux donne la direction, leur écart le louchage. Un regard presque
    // posé sur l'écran s'y pose vraiment, sinon l'imprécision de la webcam casse le contact.
    let seen=null
    if(mk){
      const {left:l,right:r}=this.seen.eyes,g=c.mirrorEyes,o=this.out,x=(l.x+r.x)/2*g*28*rad,y=(l.y+r.y)/2*g*20*rad-carriage
      const far=Math.hypot(o.yaw+x,o.pitch+y),pull=c.eyeLock*(1-ease((far-.10)/.16)),cross=(l.x-r.x)/2*g*28*rad*c.vergence
      const toe=(Math.atan(.0315/.55)*c.vergence-c.kappa*rad*Math.min(1,c.vergence))
      const X=x-(o.yaw+x)*pull,Y=y-(o.pitch+y)*pull;seen={2:[X-cross-toe,Y],3:[X+cross+toe,Y]}
    }
    // Écran gauche = côté droit du sujet.
    for(let [side,e,s,m] of [[2,f.right,'l',this.seen?.eyes.right],[3,f.left,'r',this.seen?.eyes.left]]){
      let yaw=soft(sight.out[side][0],.35,.51),pitch=soft(sight.out[side][1],.30,.42),ly=f.y*SPAN[1]/(20*rad)
      if(mk){
        const g=c.mirrorEyes,b=clamp(m.blink*Math.max(1,g)),up=clamp(.12-(m.y>0?.13:.32)*m.y),mix=(a,b)=>a+(b-a)*mk
        yaw=mix(yaw,soft(seen[side][0],.35,.51));pitch=mix(pitch,soft(seen[side][1],.30,.42));ly=mix(ly,m.y)
        const low=clamp(.08+.12*m.y+m.squint*.26)
        e={blink:mix(e.blink,b),upper:mix(e.upper,up+(1-up)*b),lower:mix(e.lower,low+(1-low)*b)}
        add('upper_lid_raiser_'+s,m.wide*.65*g*mk)
      }
      gaze[side]=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];lids[side]=[yaw,pitch]
      const blink=clamp(e.blink),open=1-blink
      add('eyes_look_down_'+s,clamp(-pitch/.52)*open);add('eyes_look_up_'+s,clamp(pitch/.42)*open)
      add('eyes_look_right_'+s,clamp(-yaw/.6));add('eyes_look_left_'+s,clamp(yaw/.6))
      const tone=clamp(1-(e.upper-blink)/Math.max(.05,open),0,1)-.88 // écart au tonus de repos
      add('upper_lid_raiser_'+s,(c.opening+clamp(tone*.7,-.25,.3))*open)
      // Paupière basse : le plissement calculé par l'attention, sans la part due au regard.
      const low=clamp((e.lower-blink)/Math.max(.05,open))-.08-.12*ly
      add('lid_tightener_'+s,(.06*clamp(f.tension)+clamp(low*3.2*Math.max(live,mk),-.05,.7))*open)
      add('upper_lid_raiser_'+s,(s==='l'?1:-1)*.05*(c.asym??0)*open)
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
    const tg=face.tongue,tl=this.lastTongue??={out:9,up:9,side:9};if(['out','up','side'].some(k=>Math.abs(tg[k]-tl[k])>.012))full=true
    const g=[...gaze[2].slice(0,2),...gaze[3].slice(0,2)]
    if(g.some((x,i)=>Math.abs(x-this.lastGaze[i])>.004))eyes=true
    if(full||eyes){this.lastEye.set(w);this.lastGaze=g;if(full){this.last.set(w);Object.assign(tl,tg)}}
    return full?'full':eyes?'eyes':''
  }
  /** Sourire dents visibles : le modèle remonte les deux lèvres d'un bloc. La basse doit rester au bord des dents, la haute s'arrêter à la gencive. */
  smile(w,ix,free=1){
    // Un vrai sourire monte jusqu'aux yeux : joues hautes, paupière basse tendue, front relâché. Au miroir, c'est la personne qui décide.
    if(free>0)for(const s of ['l','r']){
      const g=k=>w[ix[k+'_'+s]],q=clamp(g('lip_corner_puller')),e=free*ease((q-.08)/.75),t=ease(g('upper_lip_raiser')/.4),up=(k,v)=>{const i=ix[k+'_'+s];w[i]+=Math.max(0,v-w[i])*free}
      up('cheek_raiser',q*(.80+.25*t));up('lid_tightener',q*(.20+.22*t));up('dimpler',q*.16)
      w[ix['upper_lid_raiser_'+s]]-=e*(.10+.16*t);w[ix['outer_brow_raiser_'+s]]+=e*.10
      w[ix['inner_brow_raiser_'+s]]*=1-.9*e;w[ix['brow_lowerer_'+s]]*=1-.8*e;w[ix['lip_pressor_'+s]]*=1-e
      // Les dents se découvrent par les coins : ils montent davantage, la mâchoire se desserre un peu.
      w[ix['lip_corner_puller_'+s]]+=e*t*.22;w[ix['lip_stretcher_'+s]]+=e*t*.10;w[ix.jaw_drop]+=e*t*.025
    }
    const p=(w[ix.lip_corner_puller_l]+w[ix.lip_corner_puller_r])/2,r=(w[ix.upper_lip_raiser_l]+w[ix.upper_lip_raiser_r])/2
    if(p<.02||r<.02)return
    const over=4.65*p+10.2*r-7.2,cut=over>0?Math.min(.85,over/(10.2*r)):0,show=ease(r/.40)
    for(const s of ['l','r']){w[ix['upper_lip_raiser_'+s]]*=1-cut;w[ix['lower_lip_depressor_'+s]]+=show*p*.62}
  }
  invalidate(){this.last.fill(9)}
}
