import {vaultControls,vaultLooks} from './vault.js'

export const vaultViews={face:'Face',angle:'¾',profil:'Profil',dessus:'Dessus',dos:'Dos'}

function row(parent,css){
  const node=document.createElement('div')
  node.className=css
  parent.append(node)
  return node
}
function button(parent,label,action){
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=action
  parent.append(b)
  return b
}

export function vaultSwitch(list,active,select){
  const nav=row(list,'vault-nav')
  for(const [key,text,target] of [['vaultExit','Visage',false],['anchorsOpen','Ancrages','pins'],['vaultOpen','Boîte crânienne',true]]){
    const b=button(nav,text,()=>{if(active!==target)select(target)})
    b.id=key
    b.setAttribute('aria-pressed',String(active===target))
  }
}

export function mountVault(lab,list,slider,compare,apply,view,linkedControls){
  const presets=row(list,'nose-grid vault-looks')
  for(const [name,look] of Object.entries(vaultLooks)){
    button(presets,name,()=>apply(look)).dataset.vaultLook=name
  }
  const views=row(list,'nose-views vault-views')
  for(const [key,label] of Object.entries(vaultViews)){
    const id='vault-'+key
    const b=button(views,label,()=>view(id))
    b.dataset.vaultView=id
    if(key==='angle')b.setAttribute('aria-label','Trois quarts')
  }
  const ruler=row(list,'vault-measure')
  ruler.id='vaultMeasure'
  ruler.setAttribute('role','group')
  ruler.setAttribute('aria-label','Mesures de la voûte osseuse')
  ruler.title='Os de la voûte en millimètres. Hauteur depuis le centre des yeux.'
  const fields=[]
  for(const [key,label] of [['width','Largeur'],['height','Hauteur'],['length','Longueur'],['spacing','Entraxe']]){
    const field=document.createElement('span')
    const value=document.createElement('b')
    field.append(label,value)
    ruler.append(field)
    fields.push([key,value])
  }
  lab.readVault=d=>{
    for(const [key,value] of fields)value.textContent=d?d[key].toFixed(1).replace('.',',')+' mm':'—'
  }
  lab.readVault(lab.rig.dimensions)
  const bar=row(list,'side-preview vault-diff')
  const note=document.createElement('span')
  note.textContent='Maintenir pour comparer'
  bar.append(note,compare('beforeVault','16','Revoir la boîte crânienne d’origine avec le même visage'))
  const groups=row(list,'vault-sections')
  const sections=[]
  const select=active=>{
    for(const [section,b] of sections){
      section.hidden=section!==active
      b.setAttribute('aria-pressed',String(section===active))
    }
  }
  for(const part of vaultControls){
    if(typeof part==='string'){
      const section=row(list,'vault-fields')
      const b=button(groups,sections.length?part:'Taille',()=>select(section))
      sections.push([section,b])
      if(part==='Liaison')for(const control of linkedControls)section.append(slider(control))
    }else sections[sections.length-1][0].append(slider(part))
  }
  select(sections[0][0])
  const hints=[
    'La taille agit sur les trois axes. Les mesures indiquent les dimensions des os, avec la hauteur prise depuis le centre des yeux.',
    'Les tempes, l’écartement des yeux et la largeur du crâne évoluent ensemble. À zéro, chaque réglage est indépendant. L’entraxe affiché au-dessus est la distance finale entre les yeux.',
    'Déplace le sommet vers l’avant ou l’arrière, puis vers ta droite ou ta gauche en vue de face.',
    'Le départ déplace la naissance du bombé au-dessus des sourcils. Une valeur négative la rapproche des arcades.',
    'De profil, ajuste la saillie et la hauteur de l’arrière du crâne. Vu du dessus, le galbe arrondit les côtés sans déplacer le centre.'
  ]
  sections.forEach(([section],i)=>{
    const help=document.createElement('p')
    help.textContent=hints[i]
    section.append(help)
  })
}
