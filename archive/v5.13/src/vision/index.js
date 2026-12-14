import {WIDTH, HEIGHT, viewport} from './detector.js'
import {Selection} from './selection.js'
import {Cadence, rate, Reflection} from './reflection.js'
import {rgbaFrom} from './frame.js'

const emptyAnalysis = () => ({
  tracking: 'off', fps: 0, latencyMs: 0, count: 0, brightness: null, frames: 0, transfer: null
})
const empty = () => ({...emptyAnalysis(), videoFps: 0, videoFrames: 0})
const release = stream => stream?.getTracks().forEach(track => track.stop())
const cameraError = 'Caméra indisponible · pointeur actif'
const off = 'Caméra coupée'

function surface(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', {alpha: false, willReadFrequently: true})
}

export class VisitorCamera {
  status = {state: 'off', message: off}
  metrics = empty()
  #session = null
  #map = new Reflection()
  #reflect = false
  #tracking = true
  #onStatus
  #random
  #mind

  constructor({onStatus, random = Math.random, mind = () => ({})} = {}) {
    this.#random = random
    this.#mind = mind
    this.#onStatus = onStatus
  }

  get reflection() { return this.#map.canvas }
  get version() { return this.#map.version }

  // This method can be called with a saved configuration. It never grants access.
  configureReflection(c) { this.#map.configure(c) }

  setReflection(enabled) {
    this.#reflect = enabled === true && this.status.state === 'live'
    if (!this.#reflect) {
      this.#map.clear()
      this.metrics.videoFps = 0
      if (this.#session) this.#session.lastMap = undefined
    }
  }

  setTracking(enabled) {
    if (this.#tracking === enabled) return
    this.#tracking = enabled === true
    if (this.status.state !== 'live') return
    if (this.#tracking) this.#beginAnalysis(this.#session)
    else this.#endAnalysis(this.#session)
  }

  #set(state, message) {
    this.status = {state, message}
    this.#onStatus?.(this.status)
  }

  sample() {
    return this.#session?.analysis?.selection.sample(performance.now()) ?? null
  }

  // The host application calls start only from an explicit gesture.
  async start() {
    if (this.#session) return this.status.state === 'live'
    if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
      this.#set('error', 'Caméra indisponible · vérifier HTTPS ou localhost')
      return false
    }
    const session = this.#session = {abort: new AbortController()}
    const {signal} = session.abort
    const fail = () => { if (!signal.aborted) this.#close(cameraError) }
    const cancelled = new Promise(resolve => signal.addEventListener('abort', () => resolve(false)))
    window.addEventListener('pagehide', () => this.stop(), {signal})
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && session.stream) this.stop()
    }, {signal})
    this.#set('starting', 'Autorisation caméra…')
    if (signal.aborted) return false
    try {
      // A browser permission prompt may outlive this session. Drop any late tracks.
      const request = navigator.mediaDevices.getUserMedia({
        audio: false, video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 30}}
      }).then(stream => {
        if (signal.aborted || document.hidden) {
          release(stream)
          if (!signal.aborted) this.stop()
          return false
        }
        session.stream = stream
        return true
      })
      if (!await Promise.race([request, cancelled]) || signal.aborted) return false
      this.#set('starting', 'Initialisation locale…')
      if (signal.aborted) return false
      const video = session.video = document.createElement('video')
      video.playsInline = video.muted = true
      video.srcObject = session.stream
      for (const track of session.stream.getTracks()) track.addEventListener('ended', fail, {signal})
      session.timer = setTimeout(fail, 10000)
      if (!await Promise.race([video.play().then(() => true), cancelled]) || signal.aborted) return false
      clearTimeout(session.timer)
      session.lastInput = performance.now()
      this.#set('live', 'Caméra active · calcul local')
      if (signal.aborted) return false
      if (this.#tracking && !session.analysis) this.#beginAnalysis(session)
      if (signal.aborted) return false
      this.#listen(session, fail)
      return !signal.aborted
    } catch (error) {
      if (!signal.aborted) this.#close(error.name === 'NotAllowedError' ?
        'Accès refusé · pointeur actif' : cameraError)
      return false
    }
  }

  #listen(session, fail) {
    const {video, abort: {signal}} = session
    const useVideoClock = typeof video.requestVideoFrameCallback === 'function'
    const schedule = () => {
      session.callback = useVideoClock ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
    }
    const tick = (_, metadata) => {
      if (signal.aborted) return
      const time = (metadata?.mediaTime ?? video.currentTime) * 1000
      if (video.readyState >= 2 && video.videoWidth && video.videoHeight && time !== session.previous) {
        const now = performance.now()
        session.lastInput = now
        session.previous = time
        try {
          // The mirror follows presented frames even when inference is busy.
          if (this.#reflect && this.#map.update(video, time)) {
            this.metrics.videoFps = rate(this.metrics.videoFps, now - session.lastMap)
            this.metrics.videoFrames++
            session.lastMap = now
          }
          const a = session.analysis
          if (a?.ready && !a.busy && a.clock.take(time, 15)) this.#analyze(a, video, now)
        } catch { return fail() }
      }
      schedule()
    }
    schedule()
    session.timer = setInterval(() => {
      const now = performance.now()
      if (now - session.lastInput > 3500) fail()
      else if (session.analysis?.busy && now - session.analysis.sent > 3500) this.#analysisError(session)
    }, 500)
    signal.addEventListener('abort', () => {
      if (useVideoClock) video.cancelVideoFrameCallback(session.callback)
      else cancelAnimationFrame(session.callback)
    }, {once: true})
  }

  #beginAnalysis(session) {
    const a = session.analysis = {
      abort: new AbortController(), selection: new Selection(this.#random), clock: new Cadence()
    }
    const {signal} = a.abort
    const fail = () => { if (!signal.aborted) this.#analysisError(session) }
    this.metrics.tracking = 'starting'
    try {
      a.timer = setTimeout(fail, 10000)
      const worker = a.worker = new Worker(new URL('./worker.js', import.meta.url), {type: 'module'})
      worker.onerror = worker.onmessageerror = fail
      worker.onmessage = ({data}) => {
        if (signal.aborted) return
        if (!a.ready) {
          if (!data.ready) return fail()
          clearTimeout(a.timer)
          this.metrics.tracking = 'live'
          a.useFrame = data.videoFrame && typeof VideoFrame === 'function'
          a.ready = true
          return
        }
        const {time, visitors} = data
        a.busy = false
        if (data.fallback) {
          a.useFrame = false
          return
        }
        this.metrics.brightness = data.brightness
        a.selection.update(visitors, time, this.#mind())
        this.metrics.fps = rate(this.metrics.fps, time - a.last)
        a.last = time
        this.metrics.frames++
        this.metrics.latencyMs = performance.now() - time
        this.metrics.count = a.selection.count
      }
    } catch { fail() }
  }

  #analyze(a, video, time) {
    const frame = viewport(video.videoWidth, video.videoHeight)
    a.busy = true
    a.sent = time
    // Keep pixel readback off the main thread where WebCodecs and transfer work.
    if (a.useFrame) {
      let image
      try {
        image = new VideoFrame(video)
        a.worker.postMessage({image, frame, time}, [image])
        this.metrics.transfer = 'VideoFrame'
        return
      } catch {
        image?.close()
        a.useFrame = false
      }
    }
    a.ctx ??= surface(WIDTH, HEIGHT)
    const rgba = rgbaFrom(a.ctx, video, frame)
    this.metrics.transfer = 'RGBA'
    a.worker.postMessage({rgba, frame, time}, [rgba.buffer])
  }

  #endAnalysis(session) {
    const a = session.analysis
    session.analysis = null
    a?.abort.abort()
    clearTimeout(a?.timer)
    a?.worker?.terminate()
    a?.ctx?.clearRect(0, 0, WIDTH, HEIGHT)
    Object.assign(this.metrics, emptyAnalysis())
  }

  #analysisError(session) {
    this.#endAnalysis(session)
    if (!this.#reflect) return this.#close('Suivi indisponible · pointeur actif')
    this.metrics.tracking = 'error'
    this.#set('live', 'Caméra active · suivi indisponible')
  }

  stop() { this.#close() }

  #close(error) {
    const old = this.#session
    this.#session = null
    if (old) {
      old.abort.abort()
      clearTimeout(old.timer)
      this.#endAnalysis(old)
      release(old.stream)
      if (old.video) {
        old.video.pause()
        old.video.srcObject = null
      }
    }
    this.setReflection(false)
    this.metrics = empty()
    this.#set(error ? 'error' : 'off', error || off)
  }
}
