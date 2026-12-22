import {axes,isGaze} from './presence/performance.js'

const labels={x:'X · horizontal',y:'Y · vertical',TL:'TL · haut gauche',TR:'TR · haut droit',BL:'BL · bas gauche',BR:'BR · bas droit'}
export const benchControls=axes.flatMap(axis=>[
  [axis+'Drive','Pilotage',{auto:'Moteur',manual:'Manuel'}],
  [axis+'Manual','Consigne',isGaze(axis)?-1:0,1],
  [axis+'Start','Début de course',0,1],
  [axis+'Middle','Mi-course',0,1],
  [axis+'End','Fin de course',0,1]
])
const text=(tag,content)=>Object.assign(document.createElement(tag),{textContent:content})

function schema(canvas,{values:v,travel}){
  const ctx=canvas.getContext('2d')
  ctx.setTransform(2,0,0,2,0,0)
  ctx.clearRect(0,0,300,120)
  for(const [x,side] of [[78,'L'],[222,'R']]){
    const up=v['T'+side]*27,down=v['B'+side]*19
    ctx.save()
    ctx.translate(x,36)
    ctx.fillStyle='#35363b'
    ctx.beginPath();ctx.ellipse(0,0,55,30,0,0,2*Math.PI);ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-54,0)
    ctx.bezierCurveTo(-24,-up*1.35,24,-up*1.35,54,0)
    ctx.bezierCurveTo(24,down*1.35,-24,down*1.35,-54,0)
    ctx.fillStyle='#d5cec2';ctx.fill()
    ctx.clip()
    ctx.translate(v.x*29,-v.y*14)
    for(const [r,colour] of [[19,'#9b6440'],[10,'#161519']]){
      ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fillStyle=colour;ctx.fill()
    }
    ctx.restore()
  }
  ctx.textAlign='center'
  ctx.font='11px monospace'
  for(const [i,axis] of axes.entries()){
    const x=27+i*49
    ctx.fillStyle='#c1bab2';ctx.fillText(axis.toUpperCase(),x,84)
    ctx.fillStyle='#3c3b3e';ctx.fillRect(x-18,91,36,3)
    ctx.fillStyle='#f4c597';ctx.fillRect(x-18,91,travel[axis]*36,3)
    ctx.fillText(travel[axis].toFixed(2),x,110)
  }
}

export function mountBench(lab,host,choose,selected,slider,download){
  const diagram=document.createElement('canvas')
  diagram.width=600;diagram.height=240
  diagram.style.cssText='display:block;width:100%;height:auto;background:#111214;border-radius:8px;margin-top:12px;cursor:default'
  diagram.setAttribute('aria-label','Aperçu des consignes et courses simulées des six axes')
  const note=text('p','Simulation locale · Les barres indiquent les courses après réglage. Aucun envoi vers la carte.')
  const row=text('div','')
  row.className='row'
  const axis=document.createElement('select')
  axis.id='axis'
  axis.setAttribute('aria-label','Axe mécanique')
  for(const [key,title] of Object.entries(labels))axis.add(new Option(title,key))
  axis.value=selected
  axis.onchange=()=>choose(axis.value)
  const record=text('button','Capturer')
  record.id='trace'
  row.append(axis,record)
  host.append(diagram,note,row)
  for(const spec of benchControls)if(spec[0].startsWith(selected))host.append(slider(spec))
  host.append(text('p','Modifier la consigne passe cet axe en manuel. Remets-le sur « Moteur » pour suivre le personnage. Inverse les deux extrémités pour retourner le sens. Le milieu reste entre elles.'))
  let series=null,t0=0,last=-1,request
  const stop=()=>{
    if(!series)return
    const frames=series
    series=null
    record.textContent='Capturer'
    download({format:'EyeSeeYou-Motion-1',simulation:true,axes,frames},'EyeSeeYou-mouvement.json')
  }
  record.onclick=()=>{
    if(series)return stop()
    t0=performance.now()
    series=[]
    record.textContent='Exporter'
    last=-1
  }
  function tick(){
    if(!host.contains(diagram))return
    const {output,mech}=lab.frame
    if(output&&last!==lab.count){
      schema(diagram,output)
      if(series){
        series.push({ms:Math.round((performance.now()-t0)*1000)/1000,source:mech,...output})
        if(series.length===3600)stop()
      }
      last=lab.count
    }
    request=requestAnimationFrame(tick)
  }
  tick()
  return ()=>{cancelAnimationFrame(request);if(series?.length)stop()}
}
