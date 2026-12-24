import {sculptGroups} from './sculpt.js'
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n}
export function interfaceFor(app){
  const c=app.state.config,$=id=>document.getElementById(id),syncs=[]
  const chips=(host,entries,key,after)=>{
    for(const [id,label] of entries){const b=el('button',{textContent:label,type:'button'});b.onclick=()=>{app.set({[key]:id});after?.()};host.append(b);syncs.push(()=>b.setAttribute('aria-pressed',String(c[key]===id)))}
  }
  // Tracé des sourcils : cinq poignées par sourcil, posées sur la peau et déplacées à même le visage.
  const dots=el('div',{id:'brow-dots',hidden:true});document.body.append(dots)
  const names=['Tête','Corps','Milieu','Sommet','Queue'],handles=[-1,1].flatMap(side=>names.map((n,knot)=>{
    const b=el('button',{type:'button',title:n});b.setAttribute('aria-label',`Sourcil ${side<0?'gauche':'droit'} à l’écran, ${n.toLowerCase()}`)
    let last=null;const mm=()=>app.browHandles().find(h=>h&&h.side===side&&h.knot===knot)?.mm??.2
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY,mm()];e.stopPropagation()}
    b.onpointermove=e=>{if(!last)return;const k=last[2];app.moveBrow(side,knot,(e.clientX-last[0])*k,-(e.clientY-last[1])*k);last=[e.clientX,e.clientY,k]}
    b.onpointerup=b.onpointercancel=()=>{last=null}
    b.onkeydown=e=>{const d={ArrowLeft:[-.5,0],ArrowRight:[.5,0],ArrowUp:[0,.5],ArrowDown:[0,-.5]}[e.key];if(d){e.preventDefault();e.stopPropagation();app.moveBrow(side,knot,...d)}}
    dots.append(b);return b
  }))
  const place=()=>{if(!dots.hidden)app.browHandles().forEach((h,i)=>{handles[i].hidden=!h;if(h)handles[i].style.transform=`translate(${h.x}px,${h.y}px)`})}
  const brows=()=>{
    const edit=el('button',{type:'button',textContent:'Éditer le tracé'}),clear=el('button',{type:'button',textContent:'Effacer le tracé'})
    edit.onclick=()=>{dots.hidden=!dots.hidden;edit.setAttribute('aria-pressed',String(!dots.hidden));if(!dots.hidden&&['oeil','profil'].includes(c.shot))app.set({shot:'regard'});place()}
    edit.setAttribute('aria-pressed','false');clear.onclick=()=>app.set({browPath:Array(20).fill(0)})
    return el('div',{},el('div',{className:'row'},edit,clear),row([[1,'Symétrique'],[0,'Chacun le sien']],'browLinked'))
  }
  chips($('shots'),Object.entries(app.shots).map(([k,v])=>[k,v.label]),'shot')
  chips($('modes'),[['pointer','Pointeur'],['auto','Auto'],['follow','Te suit'],['mirror','Miroir']],'mode')
  chips($('lights'),Object.entries(app.lights).map(([k,v])=>[k,v.label]),'light')
  const panel=$('panel')
  // Une catégorie à la fois : les onglets restent en haut, les sections de la catégorie en dessous.
  const tabs={
    'Yeux':['Regard','Yeux : position','Paupières','Iris','Pupille','Cornée, larmes et sclère','Cils','Sourcils'],
    'Visage':['Silhouette','Visage','Pommettes et joues','Mâchoire et menton','Oreilles','Morphologie globale'],
    'Structure':['Charpente','Os de la mâchoire'],
    'Nez':['Nez'],
    'Bouche':['Bouche','Bouche : pose','Lèvres','Dents, gencives, langue'],
    'Peau':['Peau'],
    'Cheveux':['Coiffure','Cheveux : matière','Cheveux : couleur et implantation','Barbe et moustache','Pilosité'],
    'Vie':['Expression','Présence','Caméra'],
    'Image':['Image','Lecture anatomique']
  },home=Object.fromEntries(Object.entries(tabs).flatMap(([t,l])=>l.map(s=>[s,t]))),pages={}
  const bar=el('div',{id:'tabs'});panel.append(bar);let tab
  const show=t=>{tab=t;for(const k in pages){pages[k].page.hidden=k!==t;pages[k].b.setAttribute('aria-pressed',String(k===t))}panel.scrollTop=0}
  for(const t in tabs){const b=el('button',{type:'button',textContent:t}),page=el('div');b.onclick=()=>show(t);bar.append(b);panel.append(page);pages[t]={b,page,made:{}}}
  const section=(title,...kids)=>{const p=pages[home[title]??'Image'];p.made[title]=el('details',{},el('summary',{},el('h2',{textContent:title.replace(/^(Yeux|Bouche|Cheveux) : (.)/,(_,a,b)=>b.toUpperCase())})),...kids)}
  const arrange=()=>{for(const t in tabs){const m=pages[t].made;pages[t].page.append(...tabs[t].filter(s=>m[s]).map(s=>m[s]),...Object.keys(m).filter(s=>!tabs[t].includes(s)).map(s=>m[s]));pages[t].page.firstChild.open=true}show('Yeux')}
  const slider=(label,key,min=0,max=1,index,wide=0)=>{
    const read=()=>index===undefined?c[key]:c[key][index],i=el('input',{type:'range',min,max,step:.01}),o=el('output')
    const write=v=>{if(index===undefined)app.set({[key]:v});else{const a=[...c[key]];a[index]=v;app.set({[key]:a})}}
    i.oninput=()=>write(+i.value)
    const name=el('span',{textContent:label,title:'Double-clic : valeur d’origine'});name.ondblclick=()=>write(index===undefined?app.defaults[key]:0)
    if(wide)syncs.push(()=>{const k=c.extreme?wide:1;i.min=Math.min(min*k,read());i.max=Math.max(max*k,read())})
    syncs.push(()=>{if(document.activeElement!==i||+i.value!==read())i.value=read();o.textContent=(+read()).toFixed(2)})
    return el('label',{className:'slider'},name,o,i)
  }
  const row=(entries,key)=>{const d=el('div',{className:'row'});chips(d,entries,key);return d}
  section('Expression',row(Object.entries(app.moods).map(([k,v])=>[k,v.label]),'mood'),slider('Intensité','intensity',0,1.3),slider('Micro-mouvements','life',0,2))
  section('Regard',slider('Parallaxe (caméra)','parallax',0,1.6),slider('Convergence','vergence',0,2),slider('Axe des pupilles','kappa',-2,8),slider('Louchage','crossEye',-25,25),slider('Tête suit le regard','headFollow'),slider('Contact en miroir','eyeLock'),slider('Distance de mise au point','viewScale',.3,2),slider('Webcam au-dessus du centre (cm, 0 : auto)','viewHeight',-20,40))
  section('Présence',row([['neutral','Neutre'],['curious','Curieux'],['charming','Charmeur'],['uncanny','Inquiétant']],'personality'),slider('Réactions du visage','react',0,2),slider('Curiosité','curiosity'),slider('Tension','tension'),slider('Menton baissé / levé (°)','chin',-20,20),slider('Mouvements de tête','posture',0,2.5),slider('Respiration','breathing',0,2.5),slider('Asymétrie naturelle','asym',-2,2))
  section('Caméra',row([['follow','Te suit'],['mirror','Miroir'],['pointer','Éteinte']],'mode'),slider('Toi dans la pupille','feed',0,2),slider('Contagion des expressions','echo',0,1.5),slider('Miroir : amplitude','mirrorGain',.3,2.5),slider('Miroir : bouche','mirrorMouth',0,2),slider('Miroir : sourcils','mirrorBrows',0,2),slider('Miroir : yeux','mirrorEyes',0,1.6),slider('Miroir : tête','mirrorHead',0,1.5),slider('Miroir : lissage','mirrorSmooth'),row([[1,'Aperçu visible'],[0,'Aperçu masqué']],'preview'),el('p',{textContent:'Analyse sur ton appareil : aucune image n’est envoyée ni enregistrée. La caméra s’éteint dès que tu changes de mode ou d’onglet.'}))
  const zone=(label,key,min=-1,max=1,wide=2.5)=>slider(label,key,min,max,undefined,wide)
  const toggle=(key,entries)=>row(entries,key)
  section('Silhouette',slider('Masculin / féminin','gender',-1.2,1.2),slider('Corpulence','weight',-1,1.4,undefined,2.5),toggle('extreme',[[0,'Plages réalistes'],[1,'Valeurs extrêmes']]))
  for(const [title,list] of Object.entries(sculptGroups))section(title,...(title==='Nez'?[row(Object.entries(app.noseShapes).map(([k,v])=>[k,v.label]),'noseShape')]:[]),...list.map(([k,n])=>title==='Nez'?zone(n,k,-2,2,1.6):k==='structure'?slider(n,k,0,2):title==='Charpente'||title==='Os de la mâchoire'?zone(n,k,-1,1,2):zone(n,k)),...(title==='Bouche'?[slider('Sillon nasogénien','nasolabial',0,2)]:title==='Oreilles'?[slider('Relief du cartilage','earRelief',0,1.8),slider('Lumière traversante','earGlow',0,2.5)]:[]))
  section('Bouche : pose',slider('Ouverture','mouthOpen'),slider('Sourire','smile',-1,1),slider('Expression de la photo','photoMood'),slider('Dents du haut','teethTop'),slider('Dents du bas','teethLow'),slider('Étirement','lipStretch'),slider('Moue','pucker'),slider('Lèvres en avant','funnel'),slider('Lèvres serrées','lipPress'),slider('Langue sortie','tongueOut'),slider('Langue bas / haut','tongueUp',-1,1),slider('Langue gauche / droite','tongueSide',-1,1))
  section('Lèvres',slider('Couleur','lipColor',0,2),slider('Froid / chaud','lipTone',-1,1),slider('Brillance','lipGloss',0,1.6),slider('Ridules','lipLines',0,2.5),slider('Soignées / abîmées','lipWear',0,1.4),slider('Contour net / fondu','lipBlend',0,1),row([[0,'Naturelles'],[1,'Rouge'],[2,'Rose'],[3,'Nude'],[4,'Prune'],[5,'Noir']],'paint'),slider('Intensité du fard','paintAmount'))
  section('Dents, gencives, langue',slider('Blancheur','teethWhite'),slider('Écart entre les dents','teethGap',-.3,1),slider('Longueur des dents','teethLong',-1,1),slider('Gencives foncées','gumTone'),slider('Salive','saliva',0,2))
  section('Sourcils',brows(),slider('Densité','brows'),slider('Plus clairs / plus foncés','browTone',-1,1),zone('Hauteur','browHeight'),zone('Inclinaison','browTilt'),zone('Arc','browArch'),zone('Écartement','browGap'),zone('Longueur','browLong'),slider('Épaisseur','browThick',.3,2.2),slider('Longueur des poils','browHair',.4,2),slider('Désordre','browMess',0,2.5),zone('Hauteur de l’arcade','browY'))
  section('Morphologie globale',slider('Volume du crâne','morph',-1,1,0),slider('Longueur du visage','morph',-1,1,1),...[2,3,4,5].map(i=>slider('Morphologie '+(i-1),'morph',-1,1,i)))
  section('Peau',row([[.05,'Lisse'],[.35,'Naturelle'],[1,'Marquée']],'age'),slider('Âge de la peau','age'),slider('Mélanine','melanin'),slider('Saturation','skinSat',.4,1.9),slider('Sous-ton rosé / doré','skinTint',-1,1),slider('Rougeurs','redness',0,1.4),slider('Sébum','sebum',0,1.5),slider('Pores et grain','pores',0,2),slider('Grain de peau','skinGrain',0,2),slider('Creux de l’orbite','socketShade',0,1.6),slider('Rides','wrinkles',0,1.6),slider('Rides du front','foreheadLines',0,2),slider('Rides du lion','frownLines',0,2),slider('Peau détendue','skinLoose',0,2),slider('Tracé des rides','foldMap',1,24),slider('Taches de rousseur','freckles',0,1.5),slider('Diffusion sous-cutanée','scatter',0,2))
  section('Coiffure',row(Object.entries(app.hairStyles).map(([k,v])=>[k,v.label]),'hairStyle'),slider('Longueur','hairLength',0,1.2),slider('Côtés et nuque','hairSides',.02,1),slider('Dégradé','hairLayers'),slider('Volume','hairVolume',0,2),slider('Cheveux dressés','hairLift'),slider('Dessus plat','hairFlat'),slider('Vers l’avant / l’arrière','hairBack',-1,1),slider('Position de la raie','hairPart',-1,1),slider('Netteté de la raie','hairPartAmt'),slider('Frange','hairFringe'),slider('Visage dégagé','hairFace'),slider('Derrière les oreilles','hairTuck'),row([[0,'Lâchés'],[1,'Queue'],[2,'Chignon']],'hairTie'),slider('Hauteur de l’attache','hairTieHeight'))
  section('Cheveux : matière',slider('Boucles','hairCurl'),slider('Taille des boucles','hairCurlSize'),slider('Mèches','hairClump'),slider('Frisottis','hairFrizz',0,2),slider('Densité','hairDensity',.1,1),slider('Épaisseur','hairWidth',.5,2),slider('Brillance','hairGloss',0,2),slider('Souplesse','hairSway',0,1.6),slider('Vent','hairWind'))
  section('Cheveux : couleur et implantation',slider('Clair / foncé','hairTone'),slider('Reflet roux','hairRed'),slider('Cheveux blancs','hairGrey'),slider('Pointes foncées / claires','hairTips',-1,1),row(app.hairDyes.map(([n],i)=>[i,n]),'hairDye'),slider('Force de la teinture','hairDyeAmt'),slider('Recul du front','hairLine'),slider('Golfes','hairTemple'),slider('Tonsure','hairCrown'))
  section('Pilosité',slider('Cheveux ras','scalp'),slider('Duvet','vellus'))
  section('Barbe et moustache',row(Object.entries(app.beardStyles).map(([k,v])=>[k,v.label]),'beardStyle'),slider('Densité','beard'),slider('Longueur','beardLength'),slider('Moustache','beardMous'),slider('Mouche','beardSoul'),slider('Menton','beardChin'),slider('Joues','beardCheek'),slider('Pattes','beardBurn'),slider('Hauteur sur les joues','beardLine'),slider('Cou','beardNeck'),slider('Frisée','beardCurl',0,1.5),slider('Plus claire / plus foncée','beardTone',-.6,.6),slider('Poils blancs','beardGrey'))
  const select=(label,key,entries)=>{
    const i=el('select',{},...entries.map(([value,textContent])=>el('option',{value,textContent})))
    i.onchange=()=>app.set({[key]:i.value});syncs.push(()=>{i.value=c[key]});return el('label',{className:'select'},el('span',{textContent:label}),i)
  }
  section('Iris',row(app.irisNames.map((n,i)=>[i,n]),'iris'),slider('Froid / chaud','irisTone',-1,1),slider('Mélanine','irisMelanin',0,1.3),slider('Saturation','irisSaturation',0,1.5),slider('Diamètre (mm)','irisSize',4.6,7.4),slider('Relief des fibres','irisRelief',0,2),slider('Limbe','limbus',0,1),slider('Largeur du limbe','limbusWidth',.02,.4),slider('Douceur du limbe','limbusSoft'))
  section('Pupille',select('Forme','pupilShape',app.pupilChoices),select('Autre œil','pupilOther',[['linked','Liée'],...app.pupilChoices]),slider('Dilatation','pupil',-1,1),slider('Transition de forme','pupilMorph'),slider('Largeur','pupilX',.25,2),slider('Hauteur','pupilY',.25,2),slider('Rotation (°)','pupilAngle',-180,180),slider('Décalage horizontal','pupilOffsetX',-.5,.5),slider('Décalage vertical','pupilOffsetY',-.5,.5),slider('Arrondi','pupilRound'),slider('Bord flou','pupilSoft'),slider('Bord irrégulier','pupilNoise'))
  section('Paupières',slider('Ouverture','opening',-.2,1),slider('Largeur','lidWidth',-1,1),slider('Inclinaison','lidTilt',-1,1),slider('Arc supérieur','upperArc',-1,1),slider('Continuité de l’arc','lidRound'),slider('Arc inférieur','lowerArc',-1,1),slider('Sommet nez / tempe','lidPeak',-1,1),slider('Finesse côté nez','nasalTaper'),slider('Finesse côté tempe','temporalTaper'),slider('Bourrelet','lidFull',0,1.4),slider('Bosse de la cornée','corneaBump',0,2),slider('Pli palpébral','lidFold',0,1.8),slider('Caroncule','caruncle',0,1.6),slider('Vie du coin','cornerLife',0,1.4))
  section('Cornée, larmes et sclère',slider('Reflet','glints',0,2),slider('Taille de la fenêtre','windowSize',.3,2),slider('Profondeur de chambre','chamber',2.4,4.7),slider('Caustique','caustic',0,1.3),slider('Larmes','tears',0,3),slider('Vaisseaux','veins',0,2),slider('Clarté de la sclère','sclera',.4,1.4),slider('Teinte de la sclère','scleraTone',-1,1))
  section('Cils',slider('Densité','lashes'),slider('Longueur','lashLength',.2,1.8),slider('Épaisseur','lashWidth',.3,2),slider('Souplesse avec le regard','lashFollow',0,2),slider('Courbure','lashCurl',-1,1),slider('Rangée basse','lashLower',0,1.8))
  section('Image',slider('Focale : selfie / portrait','lens'),slider('Exposition','exposure',.4,2),slider('Profondeur de champ','depth',0,2),row([['auto','Auto'],['haute','Haute'],['max','Max']],'quality'))
  section('Lecture anatomique',row([[0,'Peau'],[1,'Argile'],[2,'Tension'],[3,'Épaisseur']],'view'),el('p',{textContent:'Tension : compression en rouge, étirement en bleu, mesurés sur le maillage à chaque pose. Ce sont eux qui creusent les rides.'}))
  arrange()
  // Vignette : ce que voit la caméra, l'état du suivi, et de quoi l'arrêter.
  const say=el('span'),recal=el('button',{type:'button',textContent:'Recalibrer'}),me=el('button',{type:'button',textContent:'Me recréer',title:'Crée le visage à partir de l’image de la caméra'}),cut=el('button',{type:'button',textContent:'Couper'}),thumb=el('div',{className:'thumb'})
  const cam=el('div',{id:'camera',hidden:true},thumb,el('div',{className:'said',role:'status'},say),el('div',{className:'row'},me,recal,cut));document.body.append(cam)
  recal.onclick=()=>app.camera.recalibrate();cut.onclick=()=>app.set({mode:'pointer'});let gone
  const camera=(text,tone)=>{
    if(!thumb.firstChild&&app.camera)thumb.append(app.camera.view)
    if(say.textContent!==text)say.textContent=text
    const on=tone==='live'||tone==='wait';cam.dataset.tone=tone;cam.hidden=!text;recal.hidden=!on||c.mode!=='mirror';cut.hidden=!on;me.hidden=tone!=='live';thumb.hidden=!on||!c.preview||!app.camera?.session?.stream
    clearTimeout(gone);if(tone==='off')gone=setTimeout(()=>{cam.hidden=true},7000)
  }
  const stats=el('p',{id:'stats'}),reset=el('button',{type:'button',textContent:'Réinitialiser'}),shot=el('button',{type:'button',textContent:'Capture PNG'})
  reset.onclick=()=>app.reset()
  shot.onclick=async()=>{const a=el('a',{href:URL.createObjectURL(await app.capture()),download:'EyeSeeYou-V9.png'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2e3)}
  panel.append(el('section',{},el('div',{className:'row'},shot,reset),stats,el('p',{innerHTML:'Morphologie et expressions : <a href="https://github.com/google/GNM">GNM Head v4</a>, Google, Apache 2.0. <a href="NOTICE.md">Sources et transformations</a>.'})))
  const open=v=>{document.body.classList.toggle('open',v);$('atelier').setAttribute('aria-pressed',String(v));panel.inert=!v}
  // Visage depuis une photo : fichier, glisser-déposer, ou l'image de la caméra en cours.
  const pick=el('input',{type:'file',accept:'image/*',hidden:true});document.body.append(pick);let busy=false
  const portrait=async source=>{
    if(busy)return;busy=true;$('photo').disabled=true;camera('Lecture du visage…','info')
    try{
      const got=await app.portrait(source)
      if(!got)camera('Aucun visage trouvé. Essaie une photo de face, bien éclairée.','off')
      else{await app.set({shot:'visage'});camera(Math.abs(got.pose.yaw)>.3?'Visage créé. De face, il serait plus ressemblant.':'Visage créé. Affine le nez et les cheveux dans l’Atelier.','off')}
    }catch(e){console.warn('Photo',e);camera(e.message||'La photo n’a pas pu être lue.','off')}finally{busy=false;$('photo').disabled=false}
  }
  const file=async f=>{if(!f)return;if(f.type&&!f.type.startsWith('image/'))return camera('Ce fichier n’est pas une image.','off');let i;try{i=await createImageBitmap(f)}catch{return camera('Ce format d’image n’est pas lisible ici.','off')}await portrait(i);i.close()}
  $('photo').onclick=()=>pick.click();pick.onchange=()=>{file(pick.files[0]);pick.value=''}
  addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();file(e.dataTransfer?.files[0])})
  me.onclick=()=>portrait(app.camera.video)
  $('atelier').onclick=()=>open(!document.body.classList.contains('open'));open(false)
  $('generate').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await app.generate()}finally{b.disabled=false}}
  // L'interface s'efface pendant la contemplation.
  let quiet;const wake=()=>{document.body.classList.remove('quiet');clearTimeout(quiet);quiet=setTimeout(()=>{if(!document.body.classList.contains('open')&&!document.querySelector('nav :focus-visible'))document.body.classList.add('quiet')},4500)}
  for(const e of ['pointermove','pointerdown','keydown'])addEventListener(e,wake);wake()
  addEventListener('keydown',e=>{
    if(e.target.matches?.('input')||e.metaKey||e.ctrlKey)return
    const k=e.key.toLowerCase(),ids=Object.keys(app.shots)
    if(/^[1-7]$/.test(k))app.set({shot:ids[k-1]});else if(k==='l')open(!document.body.classList.contains('open'))
    else if(k==='g')app.generate();else if(k==='b')app.blink();else if(k==='h')document.body.classList.toggle('bare')
    else if(k==='f')document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
  })
  let n=0
  const ui={camera,sync(){for(const s of syncs)s()},tick(){place();if(++n%20||!document.body.classList.contains('open'))return;const s=app.stats;stats.textContent=`${s.fps} i/s · processeur ${s.cpu} ms · ${s.w}×${s.h} · MSAA ×${s.samples} · ${Math.round(s.triangles/1e3)} k triangles`}}
  ui.sync();return ui
}
