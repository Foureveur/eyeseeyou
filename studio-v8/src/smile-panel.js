import {muscleRows,muscleControls,muscleLooks,smileMuscles} from './smile-muscles.js'
import {sampleSmile,smileSpan} from './smile-cycle.js'

export const timingControls=[
  ['smileDelay','Départ · ms',-400,400,1],
  ['smileRelease','Maintien · ms',-250,250,1]
]
export const bilateralControls=[...muscleControls,...timingControls]
const ids=new Set(bilateralControls.map(([id])=>id))
export const isBilateral=id=>ids.has(id)

export function mountSmilePanel(c,slider,select,seek){
  const root=document.createElement('section')
  root.className='bilateral'
  root.setAttribute('aria-label','Muscles du sourire')
  root.innerHTML=`
    <div class="muscle-title"><h3>Muscles du sourire</h3>
      <button id="swapSmile" title="Échanger les deux côtés et inverser les délais">Inverser ⇄</button></div>
    <div class="master"></div>
    <div class="nuances">
      <button data-nuance="symmetric">Symétrique</button>
      <button data-nuance="subtle">Subtil</button>
      <button data-nuance="crooked">En coin</button>
    </div>
    <div class="pair-head"><span>Gauche</span><span>Vue de face</span><span>Droite</span></div>
    <div class="drives" aria-hidden="true"><i></i><i></i></div>
    <div class="strength"></div>
    <div class="timing"></div>
    <div class="offset"><span></span><button id="inspectOnset">Voir le départ</button></div>
    <details id="muscleDetails">
      <summary>Régler chaque muscle</summary>
      <div class="pair-head"><span>Gauche</span><span>Vue de face</span><span>Droite</span></div>
    </details>`
  const find=s=>root.querySelector(s)
  const buttons=[...root.querySelectorAll('[data-nuance]')]
  for(const button of buttons)button.onclick=()=>select(button.dataset.nuance)
  find('#swapSmile').onclick=()=>select('swap')
  find('#inspectOnset').onclick=()=>seek((365+Math.abs(c.smileDelay)*.5)/smileSpan(c))
  const details=find('details'),offset=find('.offset span')
  find('.master').append(slider(['smile','Sourire',0]))
  details.ontoggle=()=>{
    if(details.open)details.scrollIntoView({block:'nearest'})
  }
  const drives=root.querySelectorAll('.drives i')
  for(const line of timingControls)find('.timing').append(slider(line))
  for(const [k,title,,,,hint] of muscleRows){
    const row=document.createElement('div')
    row.className='muscle-pair'
    row.title=hint
    const caption=document.createElement('span')
    caption.textContent=title
    row.append(caption)
    for(const suffix of ['Left','Right']){
      const entry=muscleControls.find(([id])=>id===k+suffix)
      const label=slider(entry)
      label.className='half'
      label.querySelector('span').remove()
      row.append(label)
    }
    const target=k==='smile'?find('.strength'):details
    target.append(row)
  }
  function time(phase){
    const action=smileMuscles(phase===null?c:{...c,...sampleSmile(c,phase)})
    for(const [i,side] of [action.left,action.right].entries())
      drives[i].style.setProperty('--level',Math.min(1,side.pull/1.16))
  }
  function sync(){
    const d=c.smileDelay,h=c.smileRelease
    const start=d===0?'Départ simultané':(d>0?'Gauche':'Droite')+' en avance de '+Math.abs(d)+' ms'
    const hold=h===0?'':(h>0?'Droite':'Gauche')+' tenue '+Math.abs(h)+' ms de plus'
    offset.textContent=[start,hold].filter(Boolean).join(' · ')
    find('.master').classList.toggle('at-rest',!c.smile)
    for(const b of buttons){
      const look=muscleLooks[b.dataset.nuance]
      b.setAttribute('aria-pressed',String(!c.smileBias&&Object.keys(look).every(k=>look[k]===c[k])))
    }
  }
  return {root,sync,time}
}
