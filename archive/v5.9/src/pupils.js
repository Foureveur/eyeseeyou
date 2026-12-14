// The order is the GPU dispatch table in pupil.glsl. The last column bounds
// each silhouette in nominal pupil radii. Keep enough iris at the limbus.
const shapes = [
  ['human', 'Humaine', 1],
  ['cat', 'Chat', 1.45],
  ['snake', 'Serpent', 1.52],
  ['goat', 'Chèvre', 1.55],
  ['frog', 'Grenouille', 1.3],
  ['cuttlefish', 'Seiche', 1.59],
  ['gecko', 'Gecko', 1.41],
  ['square', 'Carré arrondi', 1.21],
  ['diamond', 'Losange', 1.26],
  ['triangle', 'Triangle', 1.33],
  ['cross', 'Croix', 1.29],
  ['hexagon', 'Hexagone', 1.1],
  ['ring', 'Anneau', 1.1],
  ['heart', 'Cœur', 1.26],
  ['star', 'Étoile', 1.35],
  ['flower', 'Fleur', 1.2],
  ['spiral', 'Spirale', 1.57],
  ['infinity', 'Infini', 1.48],
  ['crescent', 'Croissant', 1.3],
  ['double', 'Double', 1.25],
  ['custom', 'Dessin', 1.5]
]

export const pupilChoices = Object.freeze(Object.fromEntries(shapes))
export const pupilReactions = Object.freeze({
  off: 'Fixe', contact: 'Attention soutenue', motion: 'Mouvement',
  curiosity: 'Curiosité', tension: 'Tension', approach: 'Proximité'
})

const ids = new Map(shapes.map(([name], id) => [name, id]))
const bound = (x, fallback = 0, lo = 0, hi = 1) =>
  Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback
const ramp = (a, b, x) => {
  const u = bound((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}

// All modulation is derived from a snapshot. Rendering a second viewport,
// pausing or exporting a still cannot accidentally advance the transition.
export function pupilAmount(c, frame = {}) {
  const ceiling = bound(c.morph, 1)
  if (frame.state === 'manuel' || c.mode === 'manual' || c.reduced) return ceiling
  const delay = bound(c.pupilDelay, 3, 0, 120)
  switch (c.pupilReact) {
    case 'contact':
      return ceiling * ramp(delay, delay + 1.15, frame.attentionTime) * bound(frame.engagement)
    case 'motion': return ceiling * ramp(.04, .6, frame.movement)
    case 'curiosity': return ceiling * ramp(.16, .82, frame.curiosity)
    case 'tension': return ceiling * ramp(.16, .78, frame.tension)
    case 'approach': return ceiling * ramp(.18, .83, frame.accommodation ?? frame.near)
    default: return ceiling
  }
}

export function pupilUniforms(c, frame = {}) {
  const left = ids.get(c.pupilShape) ?? 0
  const right = ids.get(c.pupilOther) ?? left
  const x = bound(c.pupilX, 1, .03, 8), y = bound(c.pupilY, 1, .03, 8)
  const dx = bound(c.pupilOffsetX, 0, -.5, .5), dy = bound(c.pupilOffsetY, 0, -.5, .5)
  const angle = bound(c.pupilAngle, 0, -1080, 1080) * Math.PI / 180
  const amount = pupilAmount(c, frame)
  const radius = bound(frame.pupil, .385, .01, .96)
  // Fit only the unscaled, centred preset in its physiological range.
  // An artist can intentionally extend it past the limbus with size or offset.
  const fit = id => 1 - (1 - ramp(.68, .90, radius)) *
    Math.max(0, 1 - .916 / (radius * shapes[id][2]))
  const noise = bound(c.pupilNoise), softness = bound(c.pupilSoft)
  const unchanged = !left && !right && x === 1 && y === 1 && !dx && !dy && !noise && !softness
  return {
    pupilMorph: [left, right, unchanged ? 0 : amount, bound(c.pupilRound)],
    pupilAxes: [x, y, Math.cos(angle), Math.sin(angle)],
    pupilEdge: [noise, softness, fit(left), fit(right)],
    pupilOffset: [dx, dy]
  }
}
