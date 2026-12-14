import {WIDTH, HEIGHT} from './detector.js'

export function rgbaFrom(ctx, source, {x, y, w, h}) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  ctx.drawImage(source, x, y, w, h)
  return ctx.getImageData(0, 0, WIDTH, HEIGHT).data
}

// A local exposure cue, in video code values. This is not a lux measurement.
export function brightness(pixels, {x, y, w, h}) {
  let total = 0, count = 0
  for (let j = y + 3; j < y + h; j += 7) for (let i = x + 3; i < x + w; i += 7) {
    const k = (j * WIDTH + i) * 4
    total += pixels[k] * 0.21 + pixels[k + 1] * 0.72 + pixels[k + 2] * 0.07
    count++
  }
  return total / (255 * Math.max(1, count))
}
