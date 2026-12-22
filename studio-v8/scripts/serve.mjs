import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { videoRange } from './video-range.mjs'
import { fileURLToPath } from 'node:url'
import { resolve, extname, sep } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const types = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.glsl':'text/plain', '.json':'application/json', '.md':'text/plain', '.wasm':'application/wasm',
  '.mp4':'video/mp4', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2', '.svg':'image/svg+xml'
}
const port = Number(process.env.PORT ?? 5218)
const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if (path.endsWith('/')) path += 'index.html'
    const file = resolve(root, '.'+path)
    if (!['GET','HEAD'].includes(req.method) || !file.startsWith(root) ||
        file.slice(root.length).split(sep).some(x => x.startsWith('.') || x==='node_modules')) throw Error()
    const headers = {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Cache-Control':'no-cache',
      'Permissions-Policy':'camera=(self), microphone=()',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'"
    }
    const {size} = await stat(file)
    headers['Content-Length'] = size
    const video = extname(file) === '.mp4'
    if (video) headers['Accept-Ranges'] = 'bytes'
    if (req.method === 'HEAD') return res.writeHead(200,headers).end()
    if (video) {
      // WebKit probes bytes 0–1 before asking for the MP4 metadata and frames.
      const range = videoRange(req.headers.range,size)
      if (range === false) {
        return res.writeHead(416,{...headers,'Content-Range':'bytes */'+size,'Content-Length':0}).end()
      }
      if (range) {
        headers['Content-Range'] = 'bytes '+range.start+'-'+range.end+'/'+size
        headers['Content-Length'] = range.end-range.start+1
      }
      res.writeHead(range ? 206 : 200,headers)
      await pipeline(createReadStream(file,range || {}),res)
      return
    }
    const content = await readFile(file)
    res.writeHead(200,{...headers,'Content-Length':content.length})
    res.end(content)
  } catch {
    if (res.headersSent || res.destroyed) return res.destroy()
    res.writeHead(404).end('Introuvable')
  }
})
server.listen(port, '127.0.0.1', () => console.log('EyeSeeYou · V8  →  http://127.0.0.1:'+port+'/'))
