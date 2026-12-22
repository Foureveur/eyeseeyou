import {fatControls} from './adipose.js'
import {mechanicalControls} from './cheek.js'

export const foldControls=[
  ['cheekCompression','Compression des joues',0,1.8],
  ['smilePad','Plis des joues',0,1.8],
  ...mechanicalControls
]
export function mountMechanics(lab,slider,view,update,seek){
  const {c}=lab
  const root=document.createElement('details')
  root.id='mechanics'
  root.innerHTML=`
    <summary>Mécanique des plis <span></span></summary>
    <div class="fold-actions">
      <button id="simulateSkin">Simulation</button>
      <button id="strainMap">Carte de compression</button>
    </div>
    <div class="strain-scale" hidden>
      <div>Raccourcissement avant relaxation <strong id="strainReadout"></strong></div>
      <i></i><div><span>0 %</span><span>10 %</span><span>23 %</span><span>40 % +</span></div>
    </div>
    <div class="fold-actions">
      <button data-fold="folds">Face</button>
      <button data-fold="foldsAngle">Trois quarts</button>
    </div>`
  const fat=document.createElement('details')
  fat.id='fatLayer'
  fat.innerHTML=`
    <summary>Graisse mobile <span></span></summary>
    <div class="fold-actions">
      <button id="mobileFat">Couche mobile</button>
      <button id="slipMap">Carte de glissement</button>
    </div>
    <div class="slip-scale" hidden>
      <div>Écart tangentiel maximal <strong id="slipReadout"></strong></div>
      <i></i><div><span>0</span><span>0,25</span><span>0,58</span><span>1 mm +</span></div>
    </div>
    <div class="fold-actions">
      <button data-fat-view="folds">Face</button>
      <button data-fat-view="foldsAngle">Trois quarts</button>
    </div>
    <p>Compare la viscosité sur deux instants du sourire.</p>
    <div class="fold-actions">
      <button id="fatRise">Montée</button>
      <button id="fatRelease">Relâchement</button>
    </div>`
  for(const entry of fatControls)fat.append(slider(entry))
  const find=s=>root.querySelector(s)
  const F=s=>fat.querySelector(s)
  const buttons=[...root.querySelectorAll('[data-fold]'),...fat.querySelectorAll('[data-fat-view]')]
  function show(patch){
    if(c.mode!=='clay'&&c.mode!=='skin'&&(patch.slipMap||patch.strainMap))patch.mode='skin'
    lab.refresh(patch)
    update()
  }
  F('#fatRise').onclick=()=>seek(.23)
  F('#fatRelease').onclick=()=>seek(.77)
  find('#simulateSkin').onclick=()=>show({bypassTissue:!c.bypassTissue})
  find('#strainMap').onclick=()=>show({strainMap:!c.strainMap,slipMap:false})
  F('#mobileFat').onclick=()=>show(c.bypassFat||c.bypassTissue
    ?{bypassFat:false,bypassTissue:false}:{bypassFat:true})
  F('#slipMap').onclick=()=>show({slipMap:!c.slipMap,strainMap:false})
  for(const button of buttons)button.onclick=()=>{
    show({})
    view(button.dataset.fold??button.dataset.fatView)
  }
  for(const entry of foldControls)root.append(slider(entry))
  function sync(selected){
    const sliding=c.slipMap&&(c.mode==='skin'||c.mode==='clay')
    const on=!(c.bypassFat||c.bypassTissue)
    F('#mobileFat').setAttribute('aria-pressed',String(on))
    F('#slipMap').setAttribute('aria-pressed',String(sliding))
    F('.slip-scale').hidden=!sliding
    F('summary span').textContent=!on||!c.fatMobility||!c.cheekCompression?'Fixe':sliding?'Carte':'Active'
    F('#slipReadout').textContent=lab.rig.tissue.fat.stats.peak.toFixed(2).replace('.',',')+' mm'
    const showMap=c.strainMap&&(c.mode==='skin'||c.mode==='clay')
    find('#simulateSkin').setAttribute('aria-pressed',String(!c.bypassTissue))
    find('#strainMap').setAttribute('aria-pressed',String(showMap))
    find('.strain-scale').hidden=!showMap
    find('summary span').textContent=c.bypassTissue?'Sans simulation':showMap?'Carte':'Active'
    find('#strainReadout').textContent=Math.round(100*lab.rig.tissue.stats.peak)+' %'
    for(const button of buttons)button.setAttribute('aria-pressed',String((button.dataset.fold??button.dataset.fatView)===selected))
  }
  return {root,fat,sync}
}
