// The generated graph stops before sigmoid and preserves four-wide channels.
export const WIDTH = 256
export const HEIGHT = 192
const probability = logit => 1 / (1 + Math.exp(-logit))
const clip = n => Math.max(-1, Math.min(1, n))
const midpoint = (a, b) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2})

export function viewport(width, height) {
  const scale = Math.min(WIDTH / width, HEIGHT / height)
  const w = Math.round(width * scale), h = Math.round(height * scale)
  return {x: (WIDTH - w) >> 1, y: (HEIGHT - h) >> 1, w, h}
}

function iou(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  if (w <= 0 || h <= 0) return 0
  return w * h / (a.w * a.h + b.w * b.h - w * h)
}

export function asVisitor({points, w, confidence}, frame) {
  const mirror = ([x, y]) => ({
    x: clip(1 - 2 * (x - frame.x) / frame.w),
    y: clip(1 - 2 * (y - frame.y) / frame.h)
  })
  const [a, b, , c, d] = points.map(mirror)
  const [eyeL, eyeR] = a.x <= b.x ? [a, b] : [b, a]
  return {
    ...midpoint(a, b), size: Math.min(1, w / frame.w), confidence,
    features: {eyeL, eyeR, mouth: midpoint(c, d)}
  }
}

export function createDetector(wasm) {
  const pixels = new Uint8Array(wasm.memory.buffer, wasm.input(), WIDTH * HEIGHT * 4)
  const heads = [8, 16, 32].map(stride => {
    const n = WIDTH * HEIGHT / (stride * stride)
    const view = (name, width = 4) =>
      new Float32Array(wasm.memory.buffer, wasm[name + '_' + stride](), n * width)
    return {stride, n, cls: view('cls'), obj: view('obj'), box: view('bbox'), kps: view('kps', 12)}
  })
  return function detect(rgba, frame = viewport(WIDTH, HEIGHT)) {
    if (rgba.length !== pixels.length) throw Error('Taille de la trame incorrecte')
    pixels.set(rgba)
    wasm.run()
    const boxes = []
    for (const {stride, n, cls, obj, box, kps} of heads) {
      const cols = WIDTH / stride
      for (let i = 0; i < n; i++) {
        const pos = 4 * i
        const score2 = probability(obj[pos]) * probability(cls[pos])
        if (score2 < 0.63 ** 2) continue
        const u = i % cols, v = Math.floor(i / cols)
        const cx = (u + box[pos]) * stride, cy = (v + box[pos + 1]) * stride
        if (cx < frame.x || cx > frame.x + frame.w || cy < frame.y || cy > frame.y + frame.h) continue
        const w = stride * Math.exp(box[pos + 2]), h = stride * Math.exp(box[pos + 3])
        const points = []
        for (let j = 12 * i; j < 12 * i + 10; j += 2)
          points.push([(u + kps[j]) * stride, (v + kps[j + 1]) * stride])
        boxes.push({x: cx - w / 2, y: cy - h / 2, w, h, points, confidence: Math.sqrt(score2)})
      }
    }
    const selected = []
    for (const box of boxes.sort((a, b) => b.confidence - a.confidence)) {
      if (!selected.some(previous => iou(box, previous) > 0.32)) selected.push(box)
      if (selected.length === 6) break
    }
    return selected.map(face => asVisitor(face, frame))
  }
}
