// Lighting belongs to the presentation, independently of the character
// and of the last selected comparison mode.
function spotControls(lab,tray){
  const {settings,defaults}=lab.spot
  const storage='eyeseeyou-v8.naturel.spot'
  const toggle=document.createElement('button')
  toggle.type='button'
  toggle.id='spotToggle'
  toggle.textContent='Réglages spot'
  const panel=document.createElement('section')
  panel.id='spotPanel'
  panel.setAttribute('aria-labelledby',toggle.id)
  toggle.setAttribute('aria-controls',panel.id)
  tray.append(toggle,panel)
  function expand(open){
    panel.hidden=!open
    toggle.setAttribute('aria-expanded',String(open))
  }
  toggle.onclick=()=>expand(panel.hidden)
  // Escape closes the panel before the framing shortcut exits presentation.
  window.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||panel.hidden||!panel.getClientRects().length)return
    e.stopPropagation()
    expand(false)
    toggle.focus({preventScroll:true})
  },true)
  let saved
  try{saved=JSON.parse(localStorage.getItem(storage))}catch{}
  const rows=[
    ['width','Largeur',36,260,1],['height','Hauteur',15,320,1],
    ['softness','Douceur',.02,1,.01],['x','Horizontal',-90,90,.1],
    ['y','Vertical',-90,90,.1],['power','Puissance',.1,2,.01]
  ]
  const sync=rows.map(([key,title,min,max,step])=>{
    const row=document.createElement('div')
    const label=document.createElement('label')
    const input=document.createElement('input'),value=document.createElement('output')
    Object.assign(input,{type:'range',name:key,id:'spot-'+key,min,max,step})
    label.textContent=title
    label.htmlFor=input.id
    value.htmlFor.add(input.id)
    row.append(label,input,value)
    panel.append(row)
    function show(){
      const n=input.valueAsNumber
      value.value=key==='softness'?Math.round(100*n)+' %':
        key==='power'?'× '+n.toFixed(2).replace('.',','):input.value.replace('.',',')+' mm'
      input.setAttribute('aria-valuetext',value.value)
      input.style.setProperty('--pos',100*(n-min)/(max-min)+'%')
    }
    if(Number.isFinite(saved?.[key])&&saved[key]>=min&&saved[key]<=max){
      input.value=saved[key]
      settings[key]=input.valueAsNumber
    }
    input.oninput=()=>{
      settings[key]=input.valueAsNumber
      show()
      try{localStorage.setItem(storage,JSON.stringify(settings))}catch{}
      lab.draw()
    }
    return ()=>{input.value=settings[key];show()}
  })
  const reset=document.createElement('button')
  reset.type='button'
  reset.textContent='Réinitialiser le spot'
  reset.onclick=()=>{
    Object.assign(settings,defaults)
    try{localStorage.removeItem(storage)}catch{}
    sync.forEach(update=>update())
    lab.draw()
  }
  panel.append(reset)
  sync.forEach(update=>update())
  expand(false)
  return visible=>{
    toggle.hidden=!visible
    if(!visible)expand(false)
  }
}

// The A/B switch only redraws the same camera. No call to pose(), no
// animation clock, stored character, exposure or camera changes here.
export function installSkinStudy(lab,skin){
  const options=[['A','Original'],['B','Sans pores V6'],['C','Grain 5.15'],['D','Lumière initiale'],['E','Relief 5.15'],['F','Spot 3D']]
  const url=new URL(location.href)
  const study=url.searchParams.has('peau')
  const preference='eyeseeyou-v8.naturel.lumiere'
  const tray=document.createElement('div')
  tray.id='studyTray'
  const group=document.createElement('div')
  group.id='skinStudy'
  group.classList.toggle('compact',!study)
  group.setAttribute('role','group')
  group.setAttribute('aria-label',study?'Comparaison de la matière de peau':'Éclairage 5.15')
  const buttons=options.map(([key,label],i)=>{
    const button=document.createElement('button')
    button.type='button'
    button.dataset.skin=key
    button.setAttribute('aria-keyshortcuts',key)
    button.innerHTML='<b>'+key+'</b>'+label
    button.onclick=()=>select(i)
    if(study||i>=4)group.append(button)
    return button
  })
  tray.append(group)
  const showSpot=spotControls(lab,tray)
  let selected
  function select(index,save=true){
    selected=index
    if(save){
      const key=options[index][0]
      if(index>=4){
        try{localStorage.setItem(preference,key)}catch{}
      }
      if(study){
        const current=new URL(location.href)
        current.searchParams.set('peau',key)
        try{history.replaceState(history.state,'',current)}catch{}
      }
    }
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
    showSpot(index===5)
    lab.draw()
  }
  lab.updateStudy=()=>{
    const active=lab.c.originEye&&lab.c.subject==='face'
    tray.hidden=!active||lab.c.mode!=='skin'
    skin.studyStage.value=active?selected:4
    skin.setExtraPores(active?selected===0:undefined)
  }
  lab.canvas.parentElement.append(tray)
  let key=url.searchParams.get('peau')?.toUpperCase()
  if(!study){
    key='F'
    try{if(localStorage.getItem(preference)==='E')key='E'}catch{}
  }
  const initial=options.findIndex(([letter])=>letter===key)
  select(initial<0?4:initial,false)
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||!group.getClientRects().length||
       e.target.closest('input,textarea,select,[contenteditable]')&&!e.target.closest('#spotPanel'))return
    const i=options.findIndex(([letter])=>letter===e.key.toUpperCase())
    if(i<0||(!study&&i<4))return
    e.preventDefault()
    select(i)
  })
}
