import {lipIds,lipLimits} from './lip-pose.js'

const labels={
  lipUpperY:'Hauteur haut',lipLowerY:'Hauteur bas',lipUpperZ:'Avancée haut',lipLowerZ:'Avancée bas',
  cornerLTilt:'Angle gauche',cornerRTilt:'Angle droit',
  lipUpperX:'Décalage haut',lipLowerX:'Décalage bas',
  lipUpperL:'Haut gauche',lipUpperR:'Haut droit',lipLowerL:'Bas gauche',lipLowerR:'Bas droit'
}
export const limitLip=(key,value)=>Math.max(lipLimits[key][0],Math.min(lipLimits[key][1],value))
export function lipControls(marks,update){
  const fine=document.createElement('details')
  fine.id='lipFine'
  fine.innerHTML='<summary>Réglages fins des lèvres</summary><p>De face, tire les cercles pour déplacer les lèvres et les losanges pour orienter les coins. De profil, glisse horizontalement pour avancer une lèvre. Double-clic pour rétablir un point.</p>'
  const slider=document.getElementById('lipAdvance')
  const ranges=[slider]
  for(const [key,title] of Object.entries(labels)){
    const row=document.createElement('label')
    row.className='lipRange'
    const range=document.createElement('input')
    const [min,max]=lipLimits[key]
    Object.assign(range,{id:key+'Range',type:'range',min,max,step:key.endsWith('Tilt')?1:.05})
    row.append(title,range,document.createElement('output'))
    fine.append(row)
    ranges.push(range)
  }
  for(const range of ranges){
    const key=range.id.replace('Range','')
    const unit=key.endsWith('Tilt')?'°':'mm'
    const field=document.createElement('input')
    field.type='number'
    field.min=range.min
    field.max=range.max
    field.step='any'
    field.id=key+'Value'
    field.setAttribute('aria-label',(labels[key]??'Avancée des lèvres')+' en '+unit)
    field.title='Pose temporaire de '+range.min+' à '+range.max+' '+unit
    const box=document.createElement('span')
    box.className='lipValue'
    box.append(field,unit)
    range.nextElementSibling.replaceWith(box)
    field.onchange=()=>{
      if(Number.isFinite(field.valueAsNumber))update(key,field.valueAsNumber)
      field.value=range.value
    }
    field.onblur=()=>{field.value=range.value}
    field.onkeydown=e=>{
      if(e.key==='Escape'){field.value=range.value;field.blur()}
      if(e.key==='Enter')field.blur()
    }
    range.oninput=()=>update(key,range.valueAsNumber)
    range.ondblclick=()=>update(key,0)
  }
  function sync(pose){
    for(const range of ranges){
      const key=range.id.replace('Range',''),v=pose[key]
      const text=key.endsWith('Tilt')?Math.round(v)+'°':v.toFixed(2).replace('.',',')+' mm'
      range.value=v
      range.style.setProperty('--pos',(v-range.min)*100/(range.max-range.min)+'%')
      const field=range.nextElementSibling.firstChild
      if(document.activeElement!==field)field.value=range.value
      range.setAttribute('aria-valuetext',text)
    }
  }

  const grips=[]
  function add(id,label,extra){
    const stem=document.createElement('i'),button=document.createElement('button')
    stem.className='lipStem'
    button.id=id
    button.className='corner '+(extra.tilt?'lipTilt':'lipPoint')
    button.setAttribute('aria-label',label)
    button.title=label+' · Double-clic pour rétablir'
    marks.prepend(stem)
    marks.append(button)
    grips.push({id,button,stem,...extra})
  }
  for(const [id,index] of Object.entries(lipIds)){
    const center=id==='lipUpper'||id==='lipLower'
    const upper=id.startsWith('lipUpper')
    add(id,center?'Centre de la lèvre '+(upper?'supérieure':'inférieure'):labels[id],{index,upper,center})
  }
  add('tiltLeft','Orienter la commissure gauche',{side:0,tilt:'cornerLTilt'})
  add('tiltRight','Orienter la commissure droite',{side:1,tilt:'cornerRTilt'})
  function locate(g,x,y,dx,dy,hide){
    g.button.hidden=hide
    const length=Math.hypot(dx,dy)
    g.stem.hidden=hide||length<6
    if(hide)return
    Object.assign(g.button.style,{left:x+dx+'px',top:y+dy+'px'})
    Object.assign(g.stem.style,{left:x+'px',top:y+'px',width:length+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'})
  }
  return {grips,locate,sync,fine}
}
