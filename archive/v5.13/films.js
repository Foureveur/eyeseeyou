const film = document.querySelector('#film')
const choices = [...document.querySelectorAll('nav a')]
const notice = document.querySelector('#notice')
const start = document.querySelector('#start')
const mobile = matchMedia('(max-width: 800px), (pointer: coarse)').matches || navigator.connection?.saveData
let current, request = 0

function message(text) {
  notice.textContent = text
  notice.hidden = !text
}
function play() {
  const turn = ++request
  start.hidden = true
  film.controls = true
  film.muted = true
  message('Chargement du film…')
  film.play().then(() => {
    if (turn === request) message('')
  }).catch(error => {
    if (turn !== request || error.name === 'AbortError' || film.error) return
    start.hidden = false
    message(error.name === 'NotAllowedError' ? '' : 'Essaie le lien MP4 mobile sous la liste.')
  })
}
function show(item, tapped) {
  if (tapped && current === item && !film.paused && film.readyState >= 2) {
    film.currentTime = 0
    message('')
    return
  }
  if (current !== item) {
    current = item
    request++
    for (const a of choices) a.removeAttribute('aria-current')
    item.setAttribute('aria-current','true')
    document.title = 'EyeSeeYou · ' + item.textContent
    document.querySelector('#titre').textContent = item.textContent
    document.querySelector('#description').textContent = item.dataset.info
    document.querySelector('#open').href = item.href
    document.querySelector('#save').href = item.dataset.src
    if (mobile && !tapped) film.controls = false
    film.poster = '../../mobile/' + item.dataset.key + '.jpg'
    const src = mobile ? item.getAttribute('href') : item.dataset.src
    if (film.getAttribute('src') !== src) film.src = src
    message('')
    start.hidden = false
  }
  if (tapped || !mobile) play()
}
function fromHash() {
  show(choices.find(a => a.dataset.key === location.hash.slice(1)) || choices[0],false)
}
film.addEventListener('playing', () => {
  start.hidden = true
  message('')
})
film.addEventListener('error', () => {
  if (!film.error) return
  start.hidden = true
  message('Le lecteur ne peut pas lancer ce film. ')
  const link = document.createElement('a')
  link.href = current?.href || '../../mobile/glabelle.mp4'
  link.textContent = 'Ouvrir directement le MP4 ↗'
  notice.append(link)
})
start.addEventListener('click',play)
for (const item of choices) {
  item.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return
    event.preventDefault()
    // Start playback inside the tap, before any navigation or asynchronous work.
    show(item,true)
    const hash = '#' + item.dataset.key
    if (location.hash !== hash) history.pushState(null,'',hash)
  })
}
window.addEventListener('hashchange',fromHash)
fromHash()
