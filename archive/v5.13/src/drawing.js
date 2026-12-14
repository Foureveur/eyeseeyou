// Pupil silhouettes. Only the binary mask crosses the import/export boundary.
// No DOM, external file or SVG is needed to validate a preset or generate its SDF.
const SIDE = 256, AREA = SIDE * SIDE, LIMIT = 24000
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const invalid = () => { throw Error('Forme invalide') }

// Alternating runs starting with transparent pixels. Five payload bits per
// character, plus a continuation bit. A three-pixel margin protects UV edges.
function pack(mask) {
  let out = 'D1.', start = 0
  for (let i = 1; i <= AREA; i++) {
    if (i < AREA && mask[i] === mask[i - 1]) continue
    let n = i - start
    while (n >= 32) {
      out += digits[(n & 31) | 32]
      n >>= 5
    }
    out += digits[n]
    start = i
    if (out.length > LIMIT) throw Error('Le contour est trop complexe.')
  }
  if (!validDrawing(out)) throw Error('Dessinez une forme plus grande.')
  return out
}

function unpack(text) {
  if (typeof text !== 'string' || text.length > LIMIT || !text.startsWith('D1.')) return null
  let at = 0, bit = 0, n = 0, shift = 0, area = 0
  const mask = new Uint8Array(AREA)
  for (let i = 3; i < text.length; i++) {
    const code = digits.indexOf(text[i])
    if (code < 0 || shift > 15) return null
    n |= (code & 31) << shift
    if (code & 32) { shift += 5; continue }
    if (!code || !n || at + n > AREA) return null
    if (bit) {
      const row = at >> 8
      if (row < 3 || row >= SIDE - 3 || (at & 255) < 3 || at + n > (row + 1) * SIDE - 3) return null
      mask.fill(1, at, at + n)
      area += n
    }
    at += n
    bit ^= 1
    n = shift = 0
  }
  return !shift && at === AREA && bit === 1 && area >= 12 ? mask : null
}

export function validDrawing(text) {
  return text === '' || !!unpack(text)
}

function initial() {
  const shape = new Uint8Array(AREA)
  for (let i = 0; i < AREA; i++) {
    const x = (i & 255) - 127.5, y = (i >> 8) - 127.5
    const a = Math.atan2(x, -y)
    const radius = 65 + 43 * Math.pow(0.5 + 0.5 * Math.cos(6 * a), 2)
    if (x * x + y * y <= radius * radius) shape[i] = 1
  }
  return shape
}
const fallback = initial()

// Lower envelope of parabolas for one-dimensional squared Euclidean distance.
// Two passes per sign. The nearest opposite pixel is half a pixel past the edge.
export function distanceMap(text = '') {
  const mask = unpack(text) ?? fallback
  const out = new Uint8Array(AREA)
  const tmp = new Int32Array(AREA)
  const points = new Uint16Array(SIDE), cuts = new Float64Array(SIDE + 1)
  const f = new Int32Array(SIDE)
  for (const target of [0, 1]) {
    for (const stride of [1, SIDE]) {
      for (let line = 0; line < SIDE; line++) {
        const base = stride === 1 ? line * SIDE : line
        let last = 0
        points[0] = 0
        cuts[0] = -Infinity
        cuts[1] = Infinity
        for (let q = 0; q < SIDE; q++) {
          const index = base + q * stride
          f[q] = stride === 1 ? (mask[index] === target ? 0 : 1e6) : tmp[index]
          if (!q) continue
          let split
          for (;;) {
            const p = points[last]
            split = (f[q] + q*q - f[p] - p*p) / (2 * (q - p))
            if (split > cuts[last]) break
            last--
          }
          points[++last] = q
          cuts[last] = split
          cuts[last + 1] = Infinity
        }
        let k = 0
        for (let q = 0; q < SIDE; q++) {
          while (cuts[k + 1] < q) k++
          const index = base + q * stride
          const d2 = (q - points[k]) ** 2 + f[points[k]]
          if (stride === 1) tmp[index] = d2
          else if (mask[index] !== target) {
            const signed = (target ? 1 : -1) * (Math.sqrt(d2) - 0.5)
            out[index] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + signed / SIDE)))
          }
        }
      }
    }
  }
  return out
}

// Read only geometric values. Never create an XML document, image, DOM element
// or network request from imported text. Unsupported syntax fails closed.
const NUMBER = /[-+]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?/iy
function numbers(value) {
  const result = []
  for (let i = 0; i < value.length;) {
    if (/[\s,]/.test(value[i])) { i++; continue }
    NUMBER.lastIndex = i
    const m = NUMBER.exec(value)
    if (!m || Math.abs(Number(m[0])) > 1e6 || result.length >= 10000) invalid()
    result.push(Number(m[0]))
    i = NUMBER.lastIndex
  }
  return result
}

function pathData(value) {
  if (!/^\s*[Mm]/.test(value)) invalid()
  const arity = {m:2, l:2, h:1, v:1, a:7, q:4, t:2, c:6, s:4, z:0}
  const commands = /([mlhvazqtcs])([^mlhvazqtcs]*)/ig
  let total = 0
  for (const [, cmd, args] of value.matchAll(commands)) {
    const n = arity[cmd.toLowerCase()]
    const values = numbers(args)
    if (n ? (!values.length || values.length % n) : values.length) invalid()
    total += 1 + values.length
    if (total > 12000) invalid()
  }
  return new Path2D(value)
}

function attributes(text) {
  const out = Object.create(null)
  const attr = /\s+([A-Za-z-]+)\s*=\s*(?:"([^"<>&]*)"|'([^'<>&]*)')/y
  for (let i = 0; i < text.length;) {
    attr.lastIndex = i
    const m = attr.exec(text)
    if (!m || Object.hasOwn(out, m[1])) invalid()
    const key = m[1], value = (m[2] ?? m[3]).trim()
    if (key === 'xmlns') {
      if (value !== 'http://www.w3.org/2000/svg') invalid()
    } else if (['id', 'version', 'fill', 'stroke', 'fill-rule'].includes(key)) {
      if (!/^[#.\w-]+$/.test(value)) invalid()
    } else if (!['viewBox', 'width', 'height', 'points', 'd'].includes(key) ||
               /[()/:]/.test(value)) invalid()
    out[key] = value
    i = attr.lastIndex
  }
  return out
}

function importShape(ctx, source) {
  const xml = source.trim().replace(/^<\?xml\s+[^?<>]*\?>/, '').trim()
  const stack = []
  let at = 0, seen = false, count = 0
  for (const token of xml.matchAll(/<([^<>]+)>/g)) {
    if (xml.slice(at, token.index).trim()) invalid()
    at = token.index + token[0].length
    const tag = token[1].trim()
    if (tag.startsWith('/')) {
      if (stack.pop()?.type !== tag.slice(1).trim()) invalid()
      continue
    }
    const match = /^(svg|g|path|polygon)\b([\s\S]*)$/.exec(tag)
    if (!match || stack.length > 12) invalid()
    const [, type, tail] = match
    const a = attributes(tail.replace(/\/$/, '').trimEnd())
    const parent = stack.at(-1)
    if (type === 'svg') {
      if (seen) invalid()
      seen = true
      const box = a.viewBox ? numbers(a.viewBox) :
        [0, 0, Number((a.width ?? '256').replace(/px$/, '')), Number((a.height ?? '256').replace(/px$/, ''))]
      const [x, y, w, h] = box
      if (box.length !== 4 || !(w >= 1e-5 && h >= 1e-5 && w <= 1e6 && h <= 1e6)) invalid()
      const scale = 224 / Math.max(w, h)
      ctx.setTransform(scale, 0, 0, scale, 128 - (x + w / 2) * scale, 128 - (y + h / 2) * scale)
    } else if (parent?.type !== 'svg' && parent?.type !== 'g') invalid()
    const rule = a['fill-rule'] ?? parent?.rule ?? 'nonzero'
    if (rule !== 'nonzero' && rule !== 'evenodd') invalid()
    if (type === 'polygon' || type === 'path') {
      if (++count > 64) invalid()
      let shape
      if (type === 'path' && a.d) shape = pathData(a.d)
      else if (type === 'polygon' && a.points) {
        const points = numbers(a.points)
        if (points.length < 6 || points.length % 2) invalid()
        shape = new Path2D()
        shape.moveTo(points[0], points[1])
        for (let i = 2; i < points.length; i += 2) shape.lineTo(points[i], points[i+1])
        shape.closePath()
      } else invalid()
      ctx.fill(shape, rule)
    }
    if (!tag.endsWith('/')) stack.push({type, rule})
  }
  if (stack.length || xml.slice(at).trim() || !seen || !count) invalid()
}

function rasterize(paint) {
  const layer = document.createElement('canvas')
  layer.width = layer.height = SIDE
  const ctx = layer.getContext('2d')
  ctx.beginPath()
  ctx.rect(3, 3, 250, 250)
  ctx.clip()
  paint(ctx)
  const rgba = ctx.getImageData(0, 0, SIDE, SIDE).data
  const mask = new Uint8Array(AREA)
  for (let i = 0; i < AREA; i++) mask[i] = Number(rgba[i * 4 + 3] >= 128)
  return pack(mask)
}

export function installDrawing(container, onCommit) {
  function element(tag, id, label) {
    const node = document.createElement(tag)
    node.id = node.className = 'drawing-' + id
    if (label) node.textContent = label
    return node
  }
  const canvas = element('canvas', 'canvas')
  canvas.width = canvas.height = SIDE
  canvas.setAttribute('aria-label', 'Tracer à main levée la forme de la pupille')
  canvas.style.cssText = 'position:static;display:block;touch-action:none;cursor:crosshair;width:min(100%,256px);height:auto;aspect-ratio:1;margin:10px auto;border-radius:4px'
  const ctx = canvas.getContext('2d', {alpha: false})
  const bar = element('div', 'actions')
  bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap'
  const clear = element('button', 'clear', 'Effacer')
  clear.title = 'Revenir à la forme initiale'
  const load = element('button', 'load', 'Charger SVG')
  clear.type = load.type = 'button'
  clear.style.flex = load.style.flex = '1 0 auto'
  const file = element('input', 'file')
  file.type = 'file'
  file.accept = '.svg,image/svg+xml'
  file.hidden = true
  const note = element('p', 'note')
  note.setAttribute('aria-live', 'polite')
  bar.append(clear, load)
  container.append(canvas, bar, file, note)
  let current, active, ticket = 0

  function syncDrawing(value = '') {
    if (current === value) return
    ticket++
    active = null
    current = value
    preview()
    note.textContent = value ? 'Un nouveau tracé remplace le contour.' : 'Tracez une forme. Elle se referme au relâchement.'
  }

  function preview() {
    ctx.fillStyle = '#09090b'
    ctx.fillRect(0, 0, SIDE, SIDE)
    ctx.fillStyle = '#f3f2ea'
    if (active) {
      ctx.fill(active.path)
      ctx.strokeStyle = '#d7d4c8'
      ctx.lineWidth = 1.5
      ctx.stroke(active.path)
      return
    }
    const mask = unpack(current) ?? fallback
    for (let i = 0; i < AREA;) {
      if (!mask[i]) { i++; continue }
      const start = i++
      while (mask[i]) i++
      ctx.fillRect(start & 255, start >> 8, i - start, 1)
    }
  }

  function commit(value) {
    active = null
    if (value === current) return preview()
    syncDrawing(value)
    onCommit(value)
  }

  function add(event) {
    const bounds = canvas.getBoundingClientRect()
    const clamp = n => Math.min(253, Math.max(3, n))
    const x = clamp((event.clientX - bounds.left) * SIDE / bounds.width)
    const y = clamp((event.clientY - bounds.top) * SIDE / bounds.height)
    if (!active.count) active.path.moveTo(x, y)
    else if (active.count >= 4096 || Math.hypot(active.x - x, active.y - y) < 0.7) return
    else active.path.lineTo(x, y)
    active.x = x
    active.y = y
    active.count++
  }

  canvas.onpointerdown = event => {
    if (active || event.button !== 0 || !event.isPrimary) return
    ticket++
    active = {id: event.pointerId, count: 0, path: new Path2D()}
    canvas.setPointerCapture(event.pointerId)
    add(event)
    preview()
  }
  canvas.onpointermove = event => {
    if (active?.id !== event.pointerId) return
    for (const p of event.getCoalescedEvents?.() ?? []) add(p)
    add(event)
    preview()
  }
  canvas.onpointercancel = canvas.onlostpointercapture = event => {
    if (active?.id === event.pointerId) { active = null; preview() }
  }
  canvas.onpointerup = event => {
    if (active?.id !== event.pointerId) return
    add(event)
    const path = active.path
    path.closePath()
    active = null
    let value
    try { value = rasterize(target => target.fill(path)) }
    catch { preview(); note.textContent = 'Tracez un contour plus grand.'; return }
    commit(value)
  }
  clear.onclick = () => { ticket++; commit('') }
  load.onclick = () => file.click()
  file.onchange = async () => {
    const source = file.files?.[0]
    file.value = ''
    if (!source) return
    const id = ++ticket
    let value
    try {
      if (source.size > 96000) invalid()
      const text = await source.text()
      if (id !== ticket) return
      value = rasterize(ctx => importShape(ctx, text))
    } catch {
      if (id === ticket) note.textContent = 'SVG refusé. Utilisez des chemins ou polygones seuls, sans styles, liens ni transformations (96 ko maximum).'
      return
    }
    commit(value)
    note.textContent = 'Contour SVG chargé.'
  }
  syncDrawing('')
  return syncDrawing
}
