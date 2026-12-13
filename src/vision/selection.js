// Short-lived image-plane tracks, no identities. Times are in milliseconds.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.size - b.size)
const mix = (a, b, t) => a + (b - a) * t
const score = face => face.size * face.confidence / (1 + 0.4 * Math.hypot(face.x, face.y))

function smooth(a, b, dt) {
  // Dampen detector noise during fixation. Follow sudden moves promptly.
  const tau = 18 + 80 * Math.exp(-distance(a, b) * 18)
  const alpha = 1 - Math.exp(-dt / tau)
  const point = (p, q) => ({x: mix(p.x, q.x, alpha), y: mix(p.y, q.y, alpha)})
  const features = {}
  for (const key of ['eyeL', 'eyeR', 'mouth']) features[key] = point(a.features[key], b.features[key])
  return {...point(a, b), size: mix(a.size, b.size, alpha), confidence: b.confidence, features}
}

export class Selection {
  tracks = []
  active = null
  count = 0
  since = 0
  revision = 0
  exposure = 0

  constructor(random = Math.random) {
    this.random = random
  }

  update(faces, time, mind = {}) {
    const dt = Math.min(320, Math.max(0, time - (this.previous ?? time)))
    this.previous = time
    this.tracks = this.tracks.filter(t => time - t.time < 320)
    const pairs = []
    for (const face of faces) for (const t of this.tracks) {
      const d = distance(t.face, face)
      if (d < Math.min(0.65, 0.16 + 1.15 * t.face.size)) pairs.push({d, t, face})
    }
    const unmatched = new Set(faces)
    for (const {t, face} of pairs.sort((a, b) => a.d - b.d)) {
      if (t.time === time || !unmatched.delete(face)) continue
      const elapsed = Math.max(1, time - t.time)
      const point = smooth(t.face, face, elapsed)
      // Disregard small detector jitter. A burst of movement fades over 450 ms.
      const speed = 1000 * Math.max(0, distance(t.face, point) - .014) / elapsed
      t.motion = Math.max(t.motion * Math.exp(-elapsed / 450), Math.min(1, speed / .68))
      t.face = point
      t.time = time
      t.hits++
    }
    for (const face of unmatched) this.tracks.push({face, time, hits: 1, last: null, born: time, motion: 0})
    const visible = this.tracks.filter(t => t.time === time && (t.hits >= 2 || t.face.confidence > 0.86))
    this.count = visible.length
    // Waiting eventually outweighs size and activity. A late arrival can take
    // priority over someone we have just left without starving a quiet person.
    const rank = t => time - (t.last ?? t.born) + (t.last == null ? 1450 : 0)
      + 1900 * t.motion + 850 * score(t.face)
    const next = visible.filter(t => t !== this.active).sort((a, b) => rank(b) - rank(a))[0]
    if (this.active && time - this.active.time < 240) {
      const elapsed = time - this.since
      const factor = 1 + .26 * (mind.habituation ?? 0) + .42 * ((mind.curiosity ?? .5) - .5)
        + 1.45 * (next?.motion ?? 0) - .64 * this.active.motion
      this.exposure += dt * Math.max(.35, factor)
      if (!next || visible.length < 2 || elapsed < 1450 ||
          (this.exposure < this.threshold && elapsed < 9000)) return
    }
    if (next) {
      this.revision++
      this.exposure = 0
      this.threshold = 3200 + 4600 * this.random()
      this.active = next
      this.since = next.last = time
    } else if (this.active && time - this.active.time >= 240) this.active = null
  }

  sample(time) {
    if (!this.active) return null
    const ageMs = Math.max(0, time - this.active.time)
    return ageMs < 160 ? {...this.active.face, count: this.count, revision: this.revision, ageMs} : null
  }
}
