import {choices,ranges,defaults,bounds,keyFor,softLower,localKeys,browKeys,wrinkleKeys} from './config.js'

const el=id=>document.getElementById(id)
function create(parent,tag,cls,label){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(label)node.textContent=label
  parent.append(node)
  return node
}

export function controls({c,change,ws,side,sync,save,notify,selectSide,focusBrow,sculptBrow}){
  const updates=[]
  function row(parent,spec){
    const [key,name,unit='']=spec
    // Keep percentages in [0,1] in presets and in the renderer.
    const scale=unit==='%'?100:1
    const display=x=>scale===1?x:+(x*scale).toPrecision(14)
    const target=()=>keyFor(c,key,side())
    const root=create(parent,'div','field')
    const label=create(root,'label','caption',name)
    label.htmlFor='set-'+key
    const numeric=ranges[key]
    const input=create(root,choices[key]?'select':'input')
    input.id='set-'+key
    const reset=()=>change({[target()]:defaults[target()]})
    label.ondblclick=reset
    label.title='Double-clic pour réinitialiser'
    let number
    if(numeric){
      const [min,max,step]=numeric
      root.classList.add('numeric')
      Object.assign(input,{type:'range',min:display(min),max:display(max),step:display(step)})
      input.ondblclick=reset
      const box=create(root,'div','numBox')
      number=create(box,'input','value')
      Object.assign(number,{id:'num-'+key,type:'text',inputMode:'decimal',autocomplete:'off',spellcheck:false})
      number.setAttribute('aria-label',name+' · saisir une valeur')
      const [lo,hi]=bounds[key]
      number.title='Plage conseillée '+display(min)+' à '+display(max)+' · limites '+display(lo)+' à '+display(hi)+' '+unit
      create(box,'span','unit',unit)
      number.onfocus=()=>number.select()
      function commit(){
        const raw=number.value.trim().replace(',','.')
        const x=Number(raw)/scale
        if(raw&&Number.isFinite(x)){
          if(x<lo||x>hi)notify(name+' · limite '+display(Math.max(lo,Math.min(x,hi)))+' '+unit)
          if(x!==c[target()])change({[target()]:x})
        }else notify('Saisir une valeur numérique')
        number.value=String(display(c[target()]))
      }
      number.onblur=commit
      number.onkeydown=e=>{
        if(e.key==='Escape'){number.value=String(display(c[target()]));number.blur()}
        if(e.key==='Enter'){number.blur();e.preventDefault()}
        if(['ArrowDown','ArrowUp'].includes(e.key)){
          e.preventDefault()
          const sign=e.key==='ArrowDown'?-1:1
          const x=Number(number.value.replace(',','.'))/scale
          change({[target()]:+((Number.isFinite(x)?x:c[target()])+sign*step*(e.shiftKey?10:e.altKey?.1:1)).toFixed(6)},null,'num-'+target())
          number.value=String(display(c[target()]))
        }
      }
    }else if(choices[key]){
      for(const [k,text] of Object.entries(choices[key]))input.add(new Option(text,k))
    }else input.type='checkbox'
    input.oninput=()=>{
      const k=target()
      const val=typeof defaults[k]==='boolean'?input.checked:typeof defaults[k]==='number'?Number(input.value)/scale:input.value
      change({[k]:val},null,numeric?k:'')
    }
    const pin=create(root,'button','lock advanced')
    pin.setAttribute('aria-label','Verrouiller '+name)
    pin.title='Conserver lors des changements de préréglage'
    pin.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>'
    if(key==='reflection')pin.style.visibility='hidden'
    pin.onclick=()=>{ws.toggle(target());save();sync()}
    updates.push(()=>{
      const k=target(),x=c[k]
      if(input.type==='checkbox')input.checked=x
      else input.value=numeric?display(x):x
      if(numeric){
        if(number!==document.activeElement)number.value=String(display(x))
        const [min,max]=numeric
        input.style.setProperty('--n',100*Math.min(1,Math.max(0,(x-min)/(max-min)))+'%')
        root.classList.toggle('extreme',x<min||x>max)
      }
      pin.setAttribute('aria-pressed',String(ws.locked.has(k)))
    })
  }
  function fields(id,entries,heading='',advanced=false){
    let target=el(id)
    if(heading){
      const fold=create(target,'details','group'+(advanced?' advanced':''))
      create(fold,'summary',null,heading)
      target=create(fold,'div','groupBody')
      const reset=create(fold,'button','resetGroup advanced','Rétablir ce groupe')
      reset.onclick=()=>change(Object.fromEntries(entries.map(([k])=>{
        const key=keyFor(c,k,side())
        return [key,defaults[key]]
      })))
    }
    for(const entry of entries)row(target,entry)
  }
  fields('attention',[['mode','Attention'],['speed','Vitesse','×']])
  fields('manual',[['x','Horizontal'],['y','Vertical'],['near','Proximité'],['blink','Fermeture'],['pupil','Pupille']])
  fields('optical',[['tracking','Suivre les visages'],['gain','Sensibilité','×']])
  fields('videoControls',[['reflection','Reflet vidéo'],['videoMix','Opacité vidéo','%'],['videoPower','Intensité vidéo','×']])
  fields('behaviour',[['personality','Profil'],['curiosity','Curiosité'],['tension','Tension'],['fatigue','Fatigue'],
    ['blinkRate','Clignements','×'],['motion','Amplitude','×'],['reduced','Mouvement réduit']])
  fields('dynamics',[['saccadeSpeed','Saccades','×'],['trackingSpeed','Poursuite','×'],['microGain','Micro-saccades','×'],
    ['tremorGain','Tremblement','×'],['vergence','Convergence','×']],'Motricité')
  fields('dynamics',[['blinkSpeed','Vitesse du geste','×'],['partials','Partiels'],['skew','Désynchronie','×'],
    ['contraction','Contraction','s'],['dilation','Dilatation','s']],'Clignement et réflexe')
  fields('formMode',[['symmetry','Symétrie'],['distance','Écart','mm']])
  fields('anatomy',[['opening','Ouverture','×'],['tilt','Inclinaison','mm'],['radius','Rayon iris','mm'],
    ['skinWrinkles','Rides','×']])
  fields('anatomy',[['temporalFolds','Coin externe','%'],['nasalFolds','Coin interne','%'],
    ['lowerFolds','Sous l’œil','%'],['upperFolds','Sous l’arcade','%'],
    ['foreheadFolds','Front','%'],['cheekFolds','Pommette','%']],'Plis du visage',true)
  fields('anatomy',[['browLift','Lever le sourcil','mm'],['cheekLift','Plisser l’œil','%']],'Mise en tension',true)
  const poseTools=create(el('set-browLift').closest('.groupBody'),'div','browTools')
  const poseHelp=create(poseTools,'p')
  updates.push(()=>{
    poseHelp.textContent=el('sculpt').getAttribute('aria-pressed')==='true'?'Pose neutre pendant la sculpture.':
      !c.volumetric||!c.skinContact?'Active le contact et les tissus en volume pour voir le geste.':
      'Lève le sourcil pour comprimer le front, abaisse-le pour charger le pli supérieur. Le plissement soulève la pommette. À zéro, le regard reprend son mouvement habituel.'
  })
  const foldTools=create(el('set-temporalFolds').closest('.groupBody'),'div','browTools')
  const foldNote=create(foldTools,'p')
  updates.push(()=>{
    foldNote.textContent=!c.skinContact||!c.volumetric?'Active le contact et les tissus en volume pour voir les plis locaux.':
      c.skinWrinkles===0?'Rides est à zéro. Augmente ce réglage pour voir les plis.':
      'Rides règle les six zones. À 0 %, les plis de la zone disparaissent. Le pli principal reste réglable dans Relief des paupières.'
  })
  const foldStudy=create(foldTools,'button','applyLower','Comparer les plis en mouvement ↗')
  foldStudy.id='foldStudy'
  foldStudy.onclick=()=>compareFolds('tempe')
  function compareFolds(coins){
    const args=new URLSearchParams({coins})
    for(const k of [...wrinkleKeys,'skinTension','skinGravity','skinViscosity'])args.set(k,c[keyFor(c,k,side())])
    const page=location.protocol==='file:'?'./Mimique.html':'./bench/mimique.html'
    window.open(page+'?'+args,'_blank','noopener')
  }
  fields('anatomy',[['asymmetry','Asymétries','×'],['syncLids','Synchroniser les paupières'],['width','Largeur','mm'],
    ['level','Hauteur','mm'],['cornerY','Axe des coins','mm'],['upperArc','Arc supérieur','mm'],
    ['lowerArc','Arc inférieur','mm'],['peak','Décalage arc'],['seam','Fermeture','mm'],
    ['nasal','Arrondi nasal'],['temporal','Arrondi externe'],['notch','Creux interne','mm']],'Courbes et commissures',true)
  fields('anatomy',[['lidThickness','Marge','mm'],['foldHeight','Hauteur du pli','mm'],['foldDepth','Profondeur pli'],
    ['upperSoftness','Douceur du haut','%'],['wrapGlobe','Sur le globe'],['closedDome','Galbe œil fermé','×']],'Relief des paupières',true)
  fields('anatomy',[['faceCurve','Courbure du visage','×'],['templeDepth','Recul des tempes','×'],
    ['cheekVolume','Pommettes','×'],['faceReveal','Étendue visible','%']],'Galbe du visage',true)
  const faceTools=create(el('set-faceCurve').closest('.groupBody'),'div','browTools')
  create(faceTools,'p','','Le galbe relie les deux orbites. L’étendue visible règle le fondu vers le noir sans déplacer la peau.')
  const faceSection=create(faceTools,'button','applyLower','Voir le visage en coupe ↗')
  faceSection.id='faceSection'
  faceSection.onclick=()=>openSection(side(),'face')
  fields('anatomy',[['showNose','Afficher le nez'],['noseReveal','Visibilité du nez','%'],
    ['noseBridge','Saillie','×'],['noseWidth','Largeur','mm']],'Racine du nez',true)
  el('cutout').append(el('set-showNose').closest('.field'),el('set-noseReveal').closest('.field'))
  const noseTools=create(el('set-noseBridge').closest('.groupBody'),'div','browTools')
  create(noseTools,'p','','La saillie et la largeur modèlent les deux côtés. À 0 % de visibilité, le nez disparaît dans le noir.')
  const bridge=create(noseTools,'button','applyLower','Voir les deux yeux en coupe ↗')
  bridge.id='noseSection'
  bridge.onclick=()=>openSection(side(),'nose')
  fields('anatomy',[['globeDepth','Enfoncement','mm']],'Profondeur du globe',true)
  const depthGroup=el('set-globeDepth').closest('.groupBody')
  const depthTools=create(depthGroup,'div','browTools')
  const depthSides=create(depthTools,'div','line')
  for(const s of [-1,1]){
    const button=create(depthSides,'button','',s<0?'Gauche':'Droite')
    button.onclick=()=>selectSide(s)
    updates.push(()=>{
      depthSides.hidden=c.symmetry!=='free'
      button.setAttribute('aria-pressed',String(side()===s))
    })
  }
  const depthNote=create(depthTools,'p')
  updates.push(()=>{
    const target=c.symmetry==='free'?(side()<0?'Œil gauche':'Œil droit'):'Les deux yeux'
    depthNote.textContent=target+' · Une valeur positive recule le globe. Une valeur négative le rapproche.'+
      (c.skinContact&&c.volumetric?'':' La coupe montre les tissus en volume. Active le contact et le volume pour les voir dans le rendu.')
  })
  const depthSection=create(depthTools,'button','applyLower','Déplacer le globe en coupe ↗')
  depthSection.id='depthSection'
  depthSection.onclick=()=>openSection(c.symmetry==='free'?side():c.focus||side(),'depth')
  fields('anatomy',[['browHeight','Hauteur','mm'],['browPeak','Sommet · X','mm'],
    ['browArch','Courbure','mm'],['browHead','Tête · nez','mm'],['browTail','Queue · tempe','mm'],
    ['browPad','Saillie','×'],['browBreadth','Épaisseur','mm'],['browHair','Densité du poil','×'],
    ['socketShade','Ombre commune','×']],'Galbe du sourcil',true)
  const group=el('set-browHeight').closest('details')
  const browTools=create(group,'div','browTools')
  group.querySelector('.groupBody').before(browTools)
  const sides=create(browTools,'div','line')
  for(const s of [-1,1]){
    const button=create(sides,'button','',s<0?'Sourcil gauche':'Sourcil droit')
    button.onclick=()=>focusBrow(s)
    updates.push(()=>{
      sides.hidden=c.symmetry==='mirror'
      button.setAttribute('aria-pressed',String(side()===s))
    })
  }
  const actions=create(browTools,'div','line')
  const edit=create(actions,'button','','Sculpter le sourcil')
  edit.id='sculptBrow'
  edit.onclick=sculptBrow
  updates.push(()=>edit.textContent=el('sculpt').getAttribute('aria-pressed')==='true'?'Terminer la sculpture':'Sculpter le sourcil')
  const section=create(actions,'button','','Coupe du sourcil ↗')
  section.id='browSection'
  fields('anatomy',[['browKnit','Resserrement','mm'],['browBias','Biais G ↔ D','%'],
    ['glabellaGain','Relief des plis','%'],['browResponse','Réagir au contact']],'Glabelle · entre les sourcils',true)
  const bridgeBody=el('set-browKnit').closest('.groupBody')
  const glabellaTools=create(bridgeBody,'div','browTools')
  const info=create(glabellaTools,'p')
  info.id='glabellaReading'
  const note=create(glabellaTools,'p')
  updates.push(()=>{
    el('set-browBias').closest('.field').hidden=c.symmetry==='mirror'
    note.textContent=!c.volumetric||!c.skinContact?'Active le contact et les tissus en volume pour voir le geste.':
      !c.showNose||!c.noseReveal?'Active le nez et sa visibilité dans Scène pour voir les plis.':
      c.browResponse&&(c.mode==='manual'||c.reduced||!c.motion)?'La réaction automatique est suspendue dans ce mode.':
      'Les plis se forment quand la peau se comprime. La tension et l’épaisseur se règlent dans Élasticité et contact.'
  })
  const study=create(glabellaTools,'button','applyLower','Voir le geste et le maillage ↗')
  study.id='glabellaStudy'
  study.onclick=()=>window.open(location.protocol==='file:'?'./Mimique.html?glabelle':'./bench/mimique.html?glabelle','_blank','noopener')
  fields('anatomy',[['skinContact','Contact avec le globe'],['volumetric','Tissus en volume'],
    ['tissueDepth','Épaisseur','×'],['volumeRigidity','Tenue du volume','%'],
    ['elasticity','Élasticité','%'],['skinTension','Tension de la peau','%'],
    ['skinGravity','Gravité','%'],['skinViscosity','Viscosité','%']],'Élasticité et contact',true)
  const matter=create(el('set-skinGravity').closest('.groupBody'),'div','browTools')
  updates.push(()=>{matter.hidden=!c.skinContact||!c.volumetric})
  create(matter,'p','','La gravité attire les tissus vers le bas. Observe la viscosité en mouvement, surtout au relâchement.')
  const movement=create(matter,'button','applyLower','Voir le mouvement sous l’arcade ↗')
  movement.id='matterStudy'
  movement.onclick=()=>compareFolds('haut')
  const view=create(el('set-volumetric').closest('details'),'button','resetGroup advanced','Voir la coupe 3D ↗')
  view.onclick=()=>openSection(c.symmetry==='free'?side():1,'')
  section.onclick=()=>openSection(side(),'brow')
  function openSection(s,tab){
    // No camera data or other settings are shared. The cut is a snapshot.
    const params={symmetry:c.symmetry,eye:s}
    for(const k of ['asymmetry','distance','globeRadius','corneaRadius','apex','upperSoftness',
      'closedDome','elasticity','skinTension','skinGravity','skinViscosity','volumeRigidity','tissueDepth','noseBridge','noseWidth','faceCurve','templeDepth','cheekVolume',...localKeys]){
      // The horizontal section needs the complete pair, also when the
      // user switches to it after opening a single-eye section.
      for(const eye of [-1,1]){
        const target=keyFor(c,k,eye)
        if(c[target]!==defaults[target]||(target!==k&&c[target]!==c[k]))params[target]=c[target]
      }
    }
    const url=location.protocol==='file:'?'./Coupe.html':'./bench/volume.html'
    if('BroadcastChannel' in window&&typeof crypto.randomUUID==='function'){
      params.token=crypto.randomUUID()
      const port=new BroadcastChannel('eye-section-'+params.token)
      port.onmessage=({data})=>{
        if(data==='close')return port.close()
        if(data==='ready')return port.postMessage('connected')
        if(!data||typeof data!=='object')return
        // Explicit apply only. Never transfer other controls or change sides
        // behind the user's back after a symmetry switch.
        if(c.symmetry!==params.symmetry)return port.postMessage('symmetry')
        const patch={}
        for(const k of [...browKeys,'globeDepth','noseBridge','noseWidth','faceCurve','templeDepth','cheekVolume'])if(Number.isFinite(data[k])){
          const target=keyFor(c,k,s)
          if(c[target]!==data[k])patch[target]=data[k]
        }
        if(Object.keys(patch).length){
          selectSide(s)
          change(patch)
        }
        port.postMessage('applied')
      }
    }
    window.open(url+(tab?'?'+tab:'')+'#'+encodeURIComponent(JSON.stringify(params)),'_blank','noopener')
  }
  fields('anatomy',[['pouch','Galbe inférieur','×'],['lowerGap','Écart du pli','mm'],
    ['lowerDepth','Profondeur du pli','×'],['lowerShadow','Ombre du pli','×'],
    ['lowerBlend','Fondu vers la joue','%'],['lowerHollow','Creux côté nez','×']],'Paupière inférieure',true)
  const soften=create(el('set-lowerBlend').closest('.groupBody'),'button','applyLower','Appliquer le galbe diffus')
  soften.id='applyLower'
  soften.title='Uniquement le relief inférieur, sur le côté sélectionné en mode Indépendante'
  soften.onclick=()=>{
    const values={}
    for(const [k,v] of Object.entries(softLower)){
      const key=keyFor(c,k,side())
      if(!ws.locked.has(key))values[key]=v
    }
    if(Object.keys(values).length)change(values)
    else notify('Les réglages du galbe sont verrouillés')
  }
  fields('anatomy',[['skin','Peau texturée'],['skinGain','Éclat cutané'],['pores','Microrelief'],
    ['lashes','Cils'],['length','Longueur','×'],['tear','Ligne humide'],['veins','Vaisseaux']])
  fields('anatomy',[['skinRough','Rugosité'],['skinSpec','Spéculaire'],['skinFlush','Rougeur'],['skinScatter','Diffusion']],'Matière cutanée',true)
  fields('anatomy',[['upperCount','Cils du haut'],['lowerCount','Cils du bas'],['lowerLength','Longueur bas','×'],
    ['lowerFan','Éventail du bas','%'],
    ['curl','Courbure'],['spread','Dispersion'],['lashWidth','Diamètre','×']],'Implantation des cils',true)
  fields('anatomy',[['tearWidth','Ménisque'],['tearSpec','Éclat'],['filmGain','Film humide'],['caruncle','Caroncule']],'Larmes et coin interne',true)
  fields('anatomy',[['globeRadius','Rayon globe','mm'],['corneaRadius','Rayon cornée','mm'],['apex','Saillie','mm'],
    ['ior','Indice optique'],['roughness','Rugosité'],['sclera','Blanc de l’œil'],['scleraTone','Teinte sclère']],'Globe et cornée',true)
  fields('morph',[['pupilShape','Forme'],['pupilOther','Œil droit'],['morph','Transformation'],['pupilGain','Diamètre auto','×'],
    ['pupilReact','Déclencheur'],['pupilDelay','Délai contact','s']])
  fields('pupilParams',[['pupilX','Largeur','×'],['pupilY','Hauteur','×'],['pupilAngle','Rotation','°'],
    ['pupilRound','Arrondi'],['pupilSoft','Flou du bord'],['pupilNoise','Irrégularité'],['pupilOffsetX','Décalage X'],['pupilOffsetY','Décalage Y']],'Contour et déformation',true)
  fields('stroma',[['iris','Froid / ambre'],['relief','Relief du stroma']])
  fields('stroma',[['saturation','Saturation'],['irisDepth','Profondeur','mm'],['limbus','Limbe']],'Pigment et profondeur',true)
  fields('lighting',[['environment','Ambiance'],['angle','Azimut','°'],['elevation','Hauteur','°'],['ev','Exposition','EV'],
    ['warmth','Chaleur'],['glints','Reflets globaux','×'],['refraction','Réfraction'],['shadows','Ombres de contact et cils'],['grain','Grain mobile']])
  fields('upperShadows',[['creaseOcclusion','Creux du pli','×'],['foldCast','Ombre sur la peau','×'],['lidCast','Ombre sur l’œil','×'],['penumbra','Pénombre','×']],'Ombres du haut',true)
  fields('lighting',[['windowPower','Source','×'],['windowW','Largeur fenêtre'],['windowH','Hauteur fenêtre'],['windowAngle','Rotation','°'],
    ['bounce','Retour froid'],['softness','Douceur'],['shadowGain','Ombre du bord']],'Fenêtre et ombres',true)
  fields('feedback',[['videoBlur','Flou'],['videoResolution','Définition'],['videoFps','Cadence','Hz'],
    ['videoMirror','Miroir horizontal'],['videoSmoothing','Lissage'],['videoSize','Cadrage','×'],['videoX','Décalage X'],
    ['videoY','Décalage Y'],['videoWarp','Déformation'],['videoStereo','Parallaxe'],['videoEv','Exposition','EV'],
    ['videoContrast','Contraste'],['videoColor','Saturation']],'Image et projection')
  fields('camera',[['focus','Centre'],['zoom','Zoom','×'],['panX','Décalage X'],['panY','Décalage Y']])
  fields('render',[['quality','Qualité'],['diagnostic','Inspection']])
  return ()=>{for(const update of updates)update()}
}
