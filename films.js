const film = document.querySelector('#film')
const choices = [...document.querySelectorAll('nav a')]
const notice = document.querySelector('#notice')
function message(text) {
  notice.textContent = text
  notice.hidden = !text
}
function show() {
  const item = choices.find(a => a.hash === location.hash) || choices[0]
  for (const a of choices) a.removeAttribute('aria-current')
  item.setAttribute('aria-current','true')
  document.title = 'EyeSeeYou · ' + item.textContent
  document.querySelector('#titre').textContent = item.textContent
  document.querySelector('#description').textContent = item.dataset.info
  const path = item.dataset.src
  document.querySelector('#open').href = document.querySelector('#save').href = path
  message('Chargement du film…')
  film.muted = true
  film.src = path
  film.play().catch(error => {
    if (error.name === 'NotAllowedError') message('Appuie sur le bouton de lecture dans la vidéo.')
  })
}
film.addEventListener('playing', () => message(''))
film.addEventListener('error', () => message('Lecture indisponible ici. Télécharge le MP4 pour l’ouvrir dans QuickTime.'))
window.addEventListener('hashchange', show)
show()
