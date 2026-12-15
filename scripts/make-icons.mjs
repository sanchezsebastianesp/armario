// Genera los iconos PNG de la PWA sin dependencias: supersampling + zlib.
// Uso: npm run icons  ->  public/icon-192.png, public/icon-512.png, public/maskable-512.png
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const BG = [181, 72, 91] // --primary
const FG = [251, 248, 246] // --bg
const SS = 4 // submuestras por eje y píxel
const STROKE = 0.046

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // profundidad
  ihdr[9] = 6 // RGBA
  const stride = w * 4
  const raw = Buffer.alloc((stride + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// Percha en coordenadas 0..1: gancho (arco de 270°), cuello, dos diagonales y barra inferior.
function hangerSegments() {
  const cx = 0.5
  const cy = 0.285
  const r = 0.062
  const n = 40
  const segs = []
  for (let i = 0; i < n; i++) {
    const a0 = ((180 + (270 * i) / n) * Math.PI) / 180
    const a1 = ((180 + (270 * (i + 1)) / n) * Math.PI) / 180
    segs.push([cx + r * Math.cos(a0), cy + r * Math.sin(a0), cx + r * Math.cos(a1), cy + r * Math.sin(a1)])
  }
  segs.push([0.5, cy + r, 0.5, 0.46])
  segs.push([0.5, 0.46, 0.17, 0.68])
  segs.push([0.5, 0.46, 0.83, 0.68])
  segs.push([0.17, 0.68, 0.83, 0.68])
  return segs
}

function distToSegment(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1
  const dy = y2 - y1
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x1 + t * dx - px, y1 + t * dy - py)
}

function insideRoundedSquare(u, v, radius) {
  const qx = Math.abs(u - 0.5) - (0.5 - radius)
  const qy = Math.abs(v - 0.5) - (0.5 - radius)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= radius
}

function render(size, { rounded, glyphScale }) {
  const shiftY = 0.02
  const segs = hangerSegments().map(([x1, y1, x2, y2]) => [
    0.5 + (x1 - 0.5) * glyphScale,
    0.5 + (y1 - 0.5) * glyphScale + shiftY,
    0.5 + (x2 - 0.5) * glyphScale,
    0.5 + (y2 - 0.5) * glyphScale + shiftY,
  ])
  const half = (STROKE * glyphScale) / 2
  const out = Buffer.alloc(size * size * 4)
  const total = SS * SS
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bg = 0
      let fg = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size
          const v = (y + (sy + 0.5) / SS) / size
          if (rounded && !insideRoundedSquare(u, v, 0.22)) continue
          bg++
          if (v < 0.15 || v > 0.85 || u < 0.1 || u > 0.9) continue
          for (const s of segs) {
            if (distToSegment(u, v, s) <= half) {
              fg++
              break
            }
          }
        }
      }
      const i = (y * size + x) * 4
      if (bg === 0) continue
      const f = fg / bg
      out[i] = Math.round(BG[0] * (1 - f) + FG[0] * f)
      out[i + 1] = Math.round(BG[1] * (1 - f) + FG[1] * f)
      out[i + 2] = Math.round(BG[2] * (1 - f) + FG[2] * f)
      out[i + 3] = Math.round((bg / total) * 255)
    }
  }
  return encodePng(size, size, out)
}

mkdirSync('public', { recursive: true })
writeFileSync('public/icon-192.png', render(192, { rounded: true, glyphScale: 1 }))
writeFileSync('public/icon-512.png', render(512, { rounded: true, glyphScale: 1 }))
// Maskable: fondo a sangre y glifo dentro de la zona segura (círculo del 80 %).
writeFileSync('public/maskable-512.png', render(512, { rounded: false, glyphScale: 0.88 }))
console.log('Iconos generados en public/')
