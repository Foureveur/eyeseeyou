'use strict'

const main = document.querySelector('main')
const stage = document.querySelector('#stage')
const falloff = document.querySelector('#falloff')
const live = document.querySelector('header a')
let withFade = new URLSearchParams(location.search).get('fondu') !== '0'
let currentPose = 'open'
const images = document.querySelector('#images')
const cut = document.querySelector('#cut')
const left = document.querySelector('#left')
const right = document.querySelector('#right')
const pixels = document.querySelector('#pixels')
const message = document.querySelector('#status')
const poses = document.querySelectorAll('[data-pose]')
const modes = document.querySelectorAll('[data-split]')
const nativeWidth = 1152, nativeHeight = 720
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
let split = .5, actual = false, offsetX = 0, offsetY = 0
let drag, request = 0

// Aligner la coupe sur un bord de pixel, même après déplacement du cadre.
function position(x = offsetX, y = offsetY) {
  const width = stage.clientWidth, height = stage.clientHeight
  const w = actual ? nativeWidth : width
  const h = actual ? nativeHeight : height
  offsetX = Math.round(clamp(x, 0, w - width))
  offsetY = Math.round(clamp(y, 0, h - height))
  images.style.left = -offsetX + 'px'
  images.style.top = -offsetY + 'px'
  const line = Math.round(width * split)
  stage.style.setProperty('--cut', line + 'px')
  stage.style.setProperty('--crop', (w - offsetX - line) + 'px')
  stage.classList.toggle('pan', w > width || h > height)
  // Garder les dimensions des légendes quand la coupe les masque.
  left.style.visibility = line < left.offsetLeft + left.offsetWidth + 4 ? 'hidden' : 'visible'
  right.style.visibility = line > right.offsetLeft - 4 ? 'hidden' : 'visible'
  cut.classList.toggle('edge', line === 0 || line === width)
}

function divide(value) {
  split = clamp(value, 0, 1)
  for (const point of [0, .5, 1]) {
    if (Math.abs(split - point) < .5 / stage.clientWidth) split = point
  }
  const percent = Math.round(1000 * split) / 10
  cut.setAttribute('aria-valuenow', String(percent))
  cut.setAttribute('aria-valuetext', percent.toLocaleString('fr') + ' % de la 5.15')
  for (const button of modes) button.setAttribute('aria-pressed', Number(button.dataset.split) === split)
  position()
}

function layout(reset = false) {
  const centerX = reset ? nativeWidth / 2 : offsetX + stage.clientWidth / 2
  const centerY = reset ? nativeHeight / 2 : offsetY + stage.clientHeight / 2
  const available = Math.max(100, main.clientHeight - main.firstElementChild.offsetHeight - main.lastElementChild.offsetHeight)
  const width = Math.min(main.clientWidth, nativeWidth)
  const height = Math.min(available, nativeHeight)
  // Conserver le rapport 8:5 sur des dimensions entières.
  const unit = Math.floor(Math.min(width / 8, height / 5))
  stage.style.width = (actual ? width : unit * 8) + 'px'
  stage.style.height = (actual ? height : unit * 5) + 'px'
  images.style.width = actual ? nativeWidth + 'px' : '100%'
  images.style.height = actual ? nativeHeight + 'px' : '100%'
  position(centerX - stage.clientWidth / 2, centerY - stage.clientHeight / 2)
}

// Le décodage par paire évite de comparer deux poses différentes.
async function showPose(name) {
  const id = ++request
  currentPose = name
  const files = withFade ? ['./fondu-', '../reference/naturel-515-'] : ['./continu-', './sans-fondu-']
  falloff.setAttribute('aria-pressed',String(withFade))
  for (const button of poses) button.setAttribute('aria-pressed', button.dataset.pose === name)
  stage.setAttribute('aria-busy', 'true')
  message.textContent = 'Chargement…'
  message.hidden = false
  try {
    const pair = await Promise.all(files.map(async prefix => {
      const image = new Image()
      image.alt = ''
      image.src = prefix + name + '.png'
      await image.decode()
      if (image.naturalWidth !== nativeWidth || image.naturalHeight !== nativeHeight) {
        throw Error('Dimensions inattendues')
      }
      return image
    }))
    if (id !== request) return
    const mode = withFade ? 'F' : 'E'
    left.textContent = withFade ? '5.15 · Fondu' : '5.15 · Sans fondu'
    right.textContent = withFade ? '3D F · Spot' : '3D E · Relief 5.15'
    stage.setAttribute('aria-label', withFade
      ? 'À gauche, fondu historique de la 5.15. À droite, un spot éclaire le regard en 3D dans la scène sombre.'
      : 'À gauche, 5.15 sans fondu. À droite, relief de la 5.15 sur la tête 3D.')
    live.href = '../?profile=Naturel&frame=eye&peau=' + mode
    live.setAttribute('aria-label', withFade ? 'Ouvrir en 3D avec le spot (F)' : 'Ouvrir en 3D avec le relief 5.15 (E)')
    images.replaceChildren(...pair)
    position()
    message.hidden = true
  } catch {
    if (id === request) message.textContent = 'Capture indisponible'
  } finally {
    if (id === request) stage.setAttribute('aria-busy', 'false')
  }
}

falloff.onclick = () => {
  withFade = !withFade
  const url = new URL(location.href)
  url.searchParams.set('fondu', withFade ? '1' : '0')
  history.replaceState(null,'',url)
  showPose(currentPose)
}
for (const button of poses) button.onclick = () => showPose(button.dataset.pose)
for (const button of modes) button.onclick = () => divide(Number(button.dataset.split))
pixels.onclick = () => {
  actual = !actual
  pixels.setAttribute('aria-pressed', actual)
  pixels.title = actual ? 'Adapter à la fenêtre' : 'Taille réelle'
  layout(true)
}

function move(event) {
  if (event.pointerId !== drag?.id) return
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y
  if (drag.pan) position(drag.left - dx, drag.top - dy)
  else divide(drag.start + dx / stage.clientWidth)
}

stage.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || drag) return
  const handle = cut.contains(event.target)
  const pan = !handle && stage.classList.contains('pan')
  stage.setPointerCapture(event.pointerId)
  cut.focus({preventScroll:true})
  if (!handle && !pan) divide((event.clientX - stage.getBoundingClientRect().left) / stage.clientWidth)
  drag = {id:event.pointerId, x:event.clientX, y:event.clientY, pan,
    left:offsetX, top:offsetY, start:split}
  stage.classList.toggle('dragging', pan)
}
stage.onpointermove = move
stage.onpointercancel = stage.onlostpointercapture = stage.onpointerup = event => {
  if (event.pointerId !== drag?.id) return
  drag = null
  stage.classList.remove('dragging')
}
stage.addEventListener('wheel', event => {
  if (!stage.classList.contains('pan') || event.ctrlKey) return
  event.preventDefault()
  position(offsetX + event.deltaX, offsetY + event.deltaY)
}, {passive:false})

document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const step = event.shiftKey ? .1 : 1 / stage.clientWidth
  const actions = {
    ArrowLeft: split - step, ArrowRight: split + step,
    ArrowDown: split - step, ArrowUp: split + step,
    Home: 0, End: 1, PageDown: split - .1, PageUp: split + .1
  }
  if (!Object.hasOwn(actions, event.key)) return
  event.preventDefault()
  cut.focus({preventScroll:true})
  divide(actions[event.key])
})

const observer = new ResizeObserver(() => layout())
for (const element of [main, main.firstElementChild, main.lastElementChild, left, right]) observer.observe(element)
layout(true)
divide(.5)
showPose('open')
