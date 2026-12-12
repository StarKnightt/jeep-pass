// Offline relief bake. Mapzen Terrarium tiles, 12/2124..2128/1456..1460.
import fs from 'node:fs'
import sharp from 'sharp'
import { createNoise, clamp, smoothstep, lerp } from '../src/core.js'
const { fbm, ridged } = createNoise(990)
const raw = new Float32Array(1280 ** 2)
for (let y = 0; y < 5; y++)
  for (let x = 0; x < 5; x++) {
    const file = '.study/' + (x + 2124) + '-' + (y + 1456) + '.png'
    if (!fs.existsSync(file)) {
      fs.mkdirSync('.study', { recursive: true })
      const res = await fetch(
        'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/' +
          (x + 2124) +
          '/' +
          (y + 1456) +
          '.png',
      )
      if (!res.ok) throw Error(res.status)
      fs.writeFileSync(file, new Uint8Array(await res.arrayBuffer()))
    }
    const pixels = await sharp(file).removeAlpha().raw().toBuffer()
    for (let i = 0; i < 65536; i++)
      raw[(y * 256 + (i >> 8)) * 1280 + x * 256 + (i % 256)] =
        pixels[i * 3] * 256 + pixels[i * 3 + 1] + pixels[i * 3 + 2] / 256 - 32768
  }
const N = 2048,
  pitch = 7.2,
  H = new Float32Array(N * N)
function sample(u, v) {
  const base = Math.floor(u) + Math.floor(v) * 1280,
    f = u % 1
  return lerp(lerp(raw[base], raw[base + 1], f), lerp(raw[base + 1280], raw[base + 1281], f), v % 1)
}
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const x = (i - N / 2) * pitch,
      z = (j - N / 2) * pitch
    const u = 554 + x / 14.5,
      v = 600 + z / 14.5
    const m = sample(u, v)
    let detail = 0
    for (const radius of [5, 15, 34]) {
      const avg =
        (sample(u - radius, v) + sample(u + radius, v) + sample(u, v - radius) + sample(u, v + radius)) * 0.25
      detail += (m - avg) * 0.17
    }
    const amp = smoothstep(1480, 2540, m)
    const h =
      (m + detail - 1950) * 0.63 +
      amp * (fbm(x / 314, z / 434, 5) * 53 + fbm(x / 82, z / 99, 3) * 12 + fbm(x / 16, z / 19, 3) * 2.6)
    H[j * N + i] = lerp(-620, h, smoothstep(480, 1500, Math.hypot(x, z)))
  }
// Route meltwater from each high cell across its steepest neighbours.
// Sharpen the resulting drainage lines and let concave channels retain snow.
const flow = new Float32Array(N * N).fill(1)
const index = Uint32Array.from(H, (_, i) => i)
index.sort((a, b) => H[b] - H[a])
for (const k of index) {
  if (k < N || k >= H.length - N) continue
  let drop = 0,
    lowest = k
  for (const dir of [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1]) {
    const d = (H[k] - H[k + dir]) * (Math.abs(dir) === 1 || Math.abs(dir) === N ? 1 : 0.707)
    if (d > drop) {
      drop = d
      lowest = k + dir
    }
  }
  if (lowest !== k) flow[lowest] += flow[k] * 0.955
}
for (let k = N + 1; k < H.length - N - 1; k++) {
  const cut = Math.log(1 + flow[k] + (flow[k - 1] + flow[k + 1] + flow[k - N] + flow[k + N]) * 0.31)
  H[k] -= Math.min(cut, 6.2) * 2.35
}
const map = Buffer.alloc(N * N * 3),
  geom = Buffer.alloc(1025 ** 2 * 2)
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const k = j * N + i,
      h = H[k],
      dx = (H[k + 1] - H[k - 1]) / (2 * pitch),
      dz = (H[k + N] - H[k - N]) / (2 * pitch)
    const inv = 1 / Math.hypot(1, dx, dz)
    let occ = -80
    for (let t = 2; t < 690; t += Math.max(1, t * 0.062)) {
      const px = i + Math.round(t * 0.707),
        pz = j + Math.round(t * 0.707)
      if (px >= N || pz >= N) break
      occ = Math.max(occ, (H[px + pz * N] - h - 0.236 * t * pitch) / (1 + t * 0.035))
    }
    map[k * 3] = 128 - 127 * dx * inv
    map[k * 3 + 1] = 128 - 127 * dz * inv
    map[k * 3 + 2] = 255 * smoothstep(4, -3, occ)
  }
for (let y = 0; y <= 1024; y++)
  for (let x = 0; x <= 1024; x++) {
    const h = H[Math.min(2047, x * 2) + N * Math.min(2047, 2 * y)]
    geom.writeUInt16LE(clamp(Math.round(h * 16) + 32768, 0, 65535), 2 * (x + y * 1025))
  }
fs.writeFileSync('public/alps.bin', geom)
await sharp(map, { raw: { width: N, height: N, channels: 3 } })
  .png()
  .toFile('public/relief.png')
console.log('Baked mountain relief')
