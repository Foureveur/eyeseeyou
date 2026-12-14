// The map is sampled directly from the video. No worker round trip or pixel readback.
const limit = (v, min, max, fallback) => Number.isFinite(v) ? Math.max(min, Math.min(v, max)) : fallback
const defaults = {width: 320, fps: 24, mirror: true, smoothing: 0.22}

export function videoOptions(c, previous = defaults) {
  return {
    width: ['160', '320', '640'].includes(c.videoResolution) ? Number(c.videoResolution) : previous.width,
    fps: limit(c.videoFps, 15, 30, previous.fps),
    smoothing: limit(c.videoSmoothing, 0, 1, previous.smoothing),
    mirror: typeof c.videoMirror === 'boolean' ? c.videoMirror : previous.mirror
  }
}

// Center crop preserves circles and avoids black bars on portrait and 16:9 sources.
export function crop(width, height) {
  const w = Math.min(width, height * 4 / 3), h = w * 3 / 4
  return [(width - w) / 2, (height - h) / 2, w, h]
}

// A continuous time constant gives the same decay after 1/5 s at 15 or 30 Hz.
export function blend(dt, smoothing) {
  return smoothing > 0 && dt > 0 && dt < 400 ? -Math.expm1(-dt / (200 * smoothing)) : 1
}

export class Cadence {
  // A fixed phase avoids the 15 Hz lock that a simple "dt >= 1/24"
  // threshold would cause for a 30 Hz source. Never replay a missed frame.
  take(time, fps) {
    const interval = 1000 / fps
    if (this.fps !== fps || time < this.last || time > this.next + interval) this.next = time
    this.fps = fps
    this.last = time
    if (time + 1 < this.next) return false
    this.next += interval
    return true
  }
}

export function rate(hz, dt) {
  if (!(dt > 0)) return 0
  // Smooth periods rather than their reciprocals when input intervals alternate.
  return hz ? 1000 / (0.9 * 1000 / hz + 0.1 * dt) : 1000 / dt
}

export class Reflection {
  options = defaults
  version = 0
  #ctx = null
  #clock = new Cadence()
  #last = null
  #size = ''

  get canvas() { return this.#ctx?.canvas ?? null }

  configure(params) {
    const next = videoOptions(params, this.options)
    if (next.width !== this.options.width || next.mirror !== this.options.mirror) this.clear()
    this.options = next
  }

  update(video, time) {
    const {width: w, mirror, fps, smoothing} = this.options
    if (!this.#clock.take(time, fps)) return false
    const h = w * 3 / 4
    if (!this.#ctx) {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      this.#ctx = canvas.getContext('2d', {alpha: false})
      this.#ctx.imageSmoothingQuality = 'high'
      if (mirror) this.#ctx.setTransform(-1, 0, 0, 1, w, 0)
    }
    const size = video.videoWidth + '×' + video.videoHeight
    const dt = this.#last === null || this.#size !== size ? 0 : time - this.#last
    this.#ctx.globalAlpha = blend(dt, smoothing)
    this.#ctx.drawImage(video, ...crop(video.videoWidth, video.videoHeight), 0, 0, w, h)
    this.#last = time
    this.#size = size
    this.version++
    return true
  }

  clear() {
    if (!this.#ctx) return
    this.#ctx.resetTransform()
    this.#ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.#ctx = null
    this.#last = null
    this.#clock = new Cadence()
    this.version++
  }
}
