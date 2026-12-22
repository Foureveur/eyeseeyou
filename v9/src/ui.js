const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n}
export function interfaceFor(app){
  const c=app.state.config,$=id=>document.getElementById(id),syncs=[]
  const chips=(host,entries,key,after)=>{
    for(const [id,label] of entries){const b=el('button',{textContent:label,type:'button'});b.onclick=()=>{app.set({[key]:id});after?.()};host.append(b);syncs.push(()=>b.setAttribute('aria-pressed',String(c[key]===id)))}
  }
  chips($('shots'),Object.entries(app.shots).map(([k,v])=>[k,v.label]),'shot')
  chips($('modes'),[['pointer','Pointeur'],['auto','Autonome']],'mode')
  chips($('lights'),Object.entries(app.lights).map(([k,v])=>[k,v.label]),'light')
  const panel=$('panel')
  const section=(title,...kids)=>panel.append(el('section',{},el('h2',{textContent:title}),...kids))
  const slider=(label,key,min=0,max=1,index)=>{
    const read=()=>index===undefined?c[key]:c[key][index],i=el('input',{type:'range',min,max,step:.01}),o=el('output')
    const write=v=>{if(index===undefined)app.set({[key]:v});else{const a=[...c[key]];a[index]=v;app.set({[key]:a})}}
    i.oninput=()=>write(+i.value)
    const name=el('span',{textContent:label,title:'Double-clic : valeur d’origine'});name.ondblclick=()=>write(index===undefined?app.defaults[key]:0)
    syncs.push(()=>{if(document.activeElement!==i||+i.value!==read())i.value=read();o.textContent=(+read()).toFixed(2)})
    return el('label',{className:'slider'},name,o,i)
  }
  const row=(entries,key)=>{const d=el('div',{className:'row'});chips(d,entries,key);return d}
  section('Expression',row(Object.entries(app.moods).map(([k,v])=>[k,v.label]),'mood'),slider('Intensité','intensity',0,1.3),slider('Micro-mouvements','life',0,2),slider('Tête suit le regard','headFollow'))
  section('Structure',slider('Volume du crâne','morph',-1,1,0),slider('Longueur du visage','morph',-1,1,1),...[2,3,4,5].map(i=>slider('Morphologie '+(i-1),'morph',-1,1,i)),slider('Sillon nasogénien','nasolabial',0,2))
  section('Peau',row([[.05,'Lisse'],[.35,'Naturelle'],[1,'Marquée']],'age'),slider('Âge de la peau','age'),slider('Mélanine','melanin'),slider('Rougeurs','redness',0,1.4),slider('Sébum','sebum',0,1.5),slider('Pores et grain','pores',0,2),slider('Rides','wrinkles',0,1.6),slider('Taches de rousseur','freckles',0,1.5),slider('Diffusion sous-cutanée','scatter',0,2))
  section('Pilosité',slider('Cheveux ras','scalp'),slider('Barbe','beard'),slider('Sourcils','brows'),slider('Duvet','vellus'))
  const select=(label,key,entries)=>{
    const i=el('select',{},...entries.map(([value,textContent])=>el('option',{value,textContent})))
    i.onchange=()=>app.set({[key]:i.value});syncs.push(()=>{i.value=c[key]});return el('label',{className:'select'},el('span',{textContent:label}),i)
  }
  section('Iris',row(app.irisNames.map((n,i)=>[i,n]),'iris'),slider('Froid / chaud','irisTone',-1,1),slider('Mélanine','irisMelanin',0,1.3),slider('Saturation','irisSaturation',0,1.5),slider('Diamètre (mm)','irisSize',4.6,7.4),slider('Relief des fibres','irisRelief',0,2),slider('Limbe','limbus',0,1),slider('Largeur du limbe','limbusWidth',.02,.4),slider('Douceur du limbe','limbusSoft'))
  section('Pupille',select('Forme','pupilShape',app.pupilChoices),select('Autre œil','pupilOther',[['linked','Liée'],...app.pupilChoices]),slider('Dilatation','pupil',-1,1),slider('Transition de forme','pupilMorph'),slider('Largeur','pupilX',.25,2),slider('Hauteur','pupilY',.25,2),slider('Rotation (°)','pupilAngle',-180,180),slider('Décalage horizontal','pupilOffsetX',-.5,.5),slider('Décalage vertical','pupilOffsetY',-.5,.5),slider('Arrondi','pupilRound'),slider('Bord flou','pupilSoft'),slider('Bord irrégulier','pupilNoise'))
  section('Paupières',slider('Ouverture','opening',-.2,1),slider('Largeur','lidWidth',-1,1),slider('Inclinaison','lidTilt',-1,1),slider('Arc supérieur','upperArc',-1,1),slider('Arc inférieur','lowerArc',-1,1),slider('Sommet nez / tempe','lidPeak',-1,1),slider('Finesse côté nez','nasalTaper'),slider('Finesse côté tempe','temporalTaper'),slider('Bourrelet','lidFull',0,1.4),slider('Pli palpébral','lidFold',0,1.8),slider('Caroncule','caruncle',0,1.6))
  section('Cornée, larmes et sclère',slider('Reflet','glints',0,2),slider('Taille de la fenêtre','windowSize',.3,2),slider('Profondeur de chambre','chamber',2.4,4.7),slider('Caustique','caustic',0,1.3),slider('Larmes','tears',0,3),slider('Vaisseaux','veins',0,2),slider('Clarté de la sclère','sclera',.4,1.4),slider('Teinte de la sclère','scleraTone',-1,1))
  section('Cils',slider('Densité','lashes'),slider('Longueur','lashLength',.2,1.8),slider('Épaisseur','lashWidth',.3,2),slider('Souplesse avec le regard','lashFollow',0,2),slider('Courbure','lashCurl',-1,1),slider('Rangée basse','lashLower',0,1.8))
  section('Image',slider('Exposition','exposure',.4,2),slider('Profondeur de champ','depth',0,2),row([['auto','Auto'],['haute','Haute'],['max','Max']],'quality'))
  section('Lecture anatomique',row([[0,'Peau'],[1,'Argile'],[2,'Tension'],[3,'Épaisseur']],'view'),el('p',{textContent:'Tension : compression en rouge, étirement en bleu, mesurés sur le maillage à chaque pose. Ce sont eux qui creusent les rides.'}))
  const stats=el('p',{id:'stats'}),reset=el('button',{type:'button',textContent:'Réinitialiser'}),shot=el('button',{type:'button',textContent:'Capture PNG'})
  reset.onclick=()=>app.reset()
  shot.onclick=async()=>{const a=el('a',{href:URL.createObjectURL(await app.capture()),download:'EyeSeeYou-V9.png'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2e3)}
  panel.append(el('section',{},el('div',{className:'row'},shot,reset),stats,el('p',{innerHTML:'Morphologie et expressions : <a href="https://github.com/google/GNM">GNM Head v4</a>, Google, Apache 2.0. <a href="NOTICE.md">Sources et transformations</a>.'})))
  const open=v=>{document.body.classList.toggle('open',v);$('atelier').setAttribute('aria-pressed',String(v));panel.inert=!v}
  $('atelier').onclick=()=>open(!document.body.classList.contains('open'));open(false)
  $('generate').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await app.generate()}finally{b.disabled=false}}
  // L'interface s'efface pendant la contemplation.
  let quiet;const wake=()=>{document.body.classList.remove('quiet');clearTimeout(quiet);quiet=setTimeout(()=>{if(!document.body.classList.contains('open')&&!document.querySelector('nav :focus-visible'))document.body.classList.add('quiet')},4500)}
  for(const e of ['pointermove','pointerdown','keydown'])addEventListener(e,wake);wake()
  addEventListener('keydown',e=>{
    if(e.target.matches?.('input')||e.metaKey||e.ctrlKey)return
    const k=e.key.toLowerCase(),ids=Object.keys(app.shots)
    if(/^[1-5]$/.test(k))app.set({shot:ids[k-1]});else if(k==='l')open(!document.body.classList.contains('open'))
    else if(k==='g')app.generate();else if(k==='b')app.blink();else if(k==='h')document.body.classList.toggle('bare')
    else if(k==='f')document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
  })
  let n=0
  const ui={sync(){for(const s of syncs)s()},tick(){if(++n%20||!document.body.classList.contains('open'))return;const s=app.stats;stats.textContent=`${s.fps} i/s · processeur ${s.cpu} ms · ${s.w}×${s.h} · MSAA ×${s.samples} · ${Math.round(s.triangles/1e3)} k triangles`}}
  ui.sync();return ui
}
