// Generates the PWA / iOS PNG icons without extra dependencies.
// Run: node scripts/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

// Shapes in a 64x64 design space (matches public/favicon.svg, full-bleed for iOS masking).
const bars = [
  [10, 22, 6, 20], [48, 22, 6, 20], [17, 18, 6, 28], [41, 18, 6, 28],
]
const handle = [23, 29, 18, 6]
const inRect = (x, y, [rx, ry, w, h]) => x >= rx && x < rx + w && y >= ry && y < ry + h

function render(size) {
  const ss = 4
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const x = ((px + (sx + 0.5) / ss) / size) * 64
        const y = ((py + (sy + 0.5) / ss) / size) * 64
        const t = (x + y) / 128
        let c = [27 + (5 - 27) * t, 49 + (11 - 49) * t, 99 + (26 - 99) * t]
        if (bars.some((rc) => inRect(x, y, rc))) c = [245, 248, 255]
        else if (inRect(x, y, handle)) c = [76, 141, 255]
        r += c[0]; g += c[1]; b += c[2]
      }
      const n = ss * ss, o = py * (size * 3 + 1) + 1 + px * 3
      raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/apple-touch-icon.png', render(180))
writeFileSync('public/icons/icon-192.png', render(192))
writeFileSync('public/icons/icon-512.png', render(512))
console.log('icons written')
