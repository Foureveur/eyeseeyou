import {pupilChoices} from './pupils.js'

// Tiny silhouettes keep every form within reach, even on a narrow panel.
const paths={
  human:'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18',
  cat:'M12 1Q3 12 12 23Q21 12 12 1',
  snake:'M12 1Q8 10 12 23Q16 10 12 1',
  goat:'M2 8Q12 11 22 8V16Q12 13 2 16Z',
  frog:'M1 12Q12 1 23 12Q12 23 1 12',
  cuttlefish:'M1 8H5L8 13L12 8L16 13L19 8H23L17 18H15L12 14L9 18H7Z',
  gecko:'M12 1Q17 5 14 7Q17 9 14 12Q17 15 14 17Q17 19 12 23Q7 19 10 17Q7 15 10 12Q7 9 10 7Q7 5 12 1',
  square:'M6 4H18Q20 4 20 6V18Q20 20 18 20H6Q4 20 4 18V6Q4 4 6 4',
  diamond:'M12 2L22 12L12 22L2 12Z', triangle:'M12 2L22 20H2Z',
  cross:'M9 2H15V9H22V15H15V22H9V15H2V9H9Z',hexagon:'M2 12L7 3H17L22 12L17 21H7Z',
  ring:'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0-10',
  heart:'M12 21C10 18 2 13 2 8A5.4 5.4 0 0 1 12 6A5.4 5.4 0 0 1 22 8C22 13 14 18 12 21',
  star:'M12 1L15 8L23 9L17 14L19 22L12 18L5 22L7 14L1 9L9 8Z',
  flower:'M9 7C7 0 17 0 15 7C20 1 25 10 18 12C25 14 20 23 15 17C17 24 7 24 9 17C4 23 -1 14 6 12C-1 10 4 1 9 7',
  spiral:'M12 12c-1 -3 4 -3 4 0c0 6 -9 6 -9 0c0 -10 14 -10 14 0C21 25 2 25 2 12Q2 4 10 2',
  infinity:'M12 12C-1 -7 -1 31 12 12C25 -7 25 31 12 12',
  crescent:'M17 3A10 10 0 1 0 17 21Q4 12 17 3',
  double:'M7 4a3.5 8 0 1 1 0 16a3.5 8 0 1 1 0-16M17 4a3.5 8 0 1 1 0 16a3.5 8 0 1 1 0-16',
  custom:'M4 20L5 15L17 3L21 7L9 19ZM14 6L18 10'
}
export function gallery(root,change){
  for(const [id,title] of Object.entries(pupilChoices)){
    const b=document.createElement('button')
    b.setAttribute('aria-label',title)
    b.dataset.shape=id
    b.title=title
    const line=['infinity','spiral','custom'].includes(id)
    b.innerHTML='<svg viewBox="0 0 24 24"><path fill-rule="evenodd" '+(line?'fill="none" stroke="currentColor" stroke-width="2.4"':'fill="currentColor"')+' d="'+paths[id]+'"/></svg>'
    b.onclick=()=>change({pupilShape:id})
    root.append(b)
  }
  return value=>{
    for(const node of root.children)node.setAttribute('aria-pressed',String(node.dataset.shape===value))
  }
}
