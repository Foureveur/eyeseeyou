import {createDetector, WIDTH, HEIGHT} from './detector.js'
import {brightness, rgbaFrom} from './frame.js'

async function boot() {
  const url = new URL('../../assets/vision/yunet.wasm', import.meta.url)
  const response = await fetch(url, {mode: 'same-origin', credentials: 'omit'})
  if (!response.ok) throw Error()
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer())
  const detect = createDetector(instance.exports)
  let ctx
  self.onmessage = ({data: {image, rgba, frame, time}}) => {
    if (image) {
      try {
        ctx ??= new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', {alpha: false, willReadFrequently: true})
        rgba = rgbaFrom(ctx, image, frame)
      } catch {
        self.postMessage({fallback: true})
        return
      } finally {
        image.close()
      }
    }
    const visitors = detect(rgba, frame)
    self.postMessage({visitors, time, brightness: brightness(rgba, frame)})
  }
  const videoFrame = typeof VideoFrame === 'function' && typeof OffscreenCanvas === 'function'
  self.postMessage({ready: true, videoFrame})
}

boot().catch(() => self.postMessage({failed: true}))
