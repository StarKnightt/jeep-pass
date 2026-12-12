import * as T from 'three'
import { clamp, lerp, createNoise, smoothstep as smooth } from './core.js'
export const { fbm, noise2, noise1, ridged } = createNoise(218)
const { sin, cos, abs, hypot } = Math
// Horizontal survey. Station s is measured along the centre, lateral r to the right.
const survey = [
  [-215, 8],
  [-150, 12],
  [-94, -5],
  [-32, 2],
  [22, -5],
  [82, 5],
  [139, -8],
  [174, -6],
  [201, -25],
  [195, -54],
  [163, -70],
  [95, -66],
  [43, -81],
  [-26, -70],
  [-104, -84],
  [-144, -79],
  [-171, -96],
  [-165, -126],
  [-132, -143],
  [-49, -145],
  [5, -157],
  [62, -147],
  [115, -164],
  [171, -155],
  [211, -180],
  [204, -209],
  [162, -226],
  [100, -219],
  [40, -235],
  [-38, -224],
  [-77, -240],
  [-139, -232],
  [-190, -251],
  [-187, -285],
  [-151, -302],
  [-92, -298],
  [-22, -314],
  [48, -303],
  [128, -318],
  [170, -311],
  [194, -328],
  [186, -355],
  [152, -370],
  [89, -368],
  [20, -390],
  [-40, -382],
  [-100, -397],
  [-163, -390],
]
const path = new T.CatmullRomCurve3(survey.map(([x, z]) => new T.Vector3(x * 0.85, 0, z * 0.9)))
path.arcLengthDivisions = 5000
export const length = path.getLength()
const pts = path.getSpacedPoints(Math.ceil(length * 2)),
  ds = length / (pts.length - 1)
const index = new Map(),
  key = (i, j) => i * 10000 + j
for (let i = 0; i < pts.length; i++) {
  const p = pts[i],
    a = pts[Math.max(i - 1, 0)],
    b = pts[Math.min(pts.length - 1, i + 1)]
  p.a = Math.atan2(b.z - a.z, b.x - a.x)
  if (i % 4) continue
  const cx = Math.floor(p.x / 12),
    cz = Math.floor(p.z / 12)
  for (let u = cx - 2; u <= cx + 2; u++)
    for (let v = cz - 2; v <= cz + 2; v++) {
      const k = key(u, v)
      if (!index.has(k)) index.set(k, [])
      index.get(k).push(i)
    }
}
export const angle = (a) => Math.atan2(sin(a), cos(a))
export const grade = (s) => s * 0.081 + sin(s * 0.039) * 0.48 + sin(s * 0.012) * 1.25
export function snow(s, r) {
  const d = abs(r)
  const packed = 0.028 * noise2(s * 0.29, r * 0.67) + 0.012 * noise2(s * 1.24, r * 1.26)
  const berm =
    smooth(3.25, 4.65, d) *
    (0.38 + 0.21 * noise2(s * 0.09, r) + 0.16 * noise2(s * 0.42, r * 2) + 0.08 * noise2(s * 1.2, r * 3))
  return grade(s) - 0.008 * r * r + packed + 0.043 * noise1(0.11 * s) + berm
}
export function road(s, r = 0) {
  const t = clamp(s / ds, 0, pts.length - 1.00001),
    i = Math.floor(t),
    p = pts[i],
    q = pts[i + 1]
  const a = p.a + angle(q.a - p.a) * (t - i)
  return {
    x: lerp(p.x, q.x, t - i) - sin(a) * r,
    z: lerp(p.z, q.z, t - i) + cos(a) * r,
    y: snow(s, r),
    a,
    s,
    r,
  }
}
export function project(x, z, hint) {
  let best = 1e12,
    n = 0
  function test(i) {
    const p = pts[i],
      d = (x - p.x) ** 2 + (z - p.z) ** 2
    if (d < best) {
      best = d
      n = i
    }
  }
  if (hint !== undefined) {
    const h = Math.round(hint / ds)
    for (let i = Math.max(0, h - 24); i <= Math.min(pts.length - 1, h + 24); i += 2) test(i)
  } else {
    const list = index.get(key(Math.floor(x / 12), Math.floor(z / 12)))
    if (!list) return null
    for (let j = 0; j < list.length; j++) test(list[j])
  }
  const p = pts[n],
    dx = x - p.x,
    dz = z - p.z
  return {
    s: clamp(n * ds + dx * cos(p.a) + dz * sin(p.a), 0, length),
    r: dz * cos(p.a) - dx * sin(p.a),
    d: hypot(
      dz * cos(p.a) - dx * sin(p.a),
      Math.max(0, -(n * ds + dx * cos(p.a) + dz * sin(p.a)), n * ds + dx * cos(p.a) + dz * sin(p.a) - length),
    ),
    a: p.a,
  }
}
export function ground(x, z, q = project(x, z)) {
  const rough = fbm(x * 0.007, z * 0.008, 3)
  const near =
    clamp(-z * 0.498 + 10, -55, 250) +
    rough * 18 +
    fbm(x * 0.082, z * 0.082, 3) * 0.81 +
    1.1 * noise2(0.023 * x, 0.028 * z) +
    0.18 * noise2(0.14 * x, 0.15 * z)
  const dist = hypot(x, z + 180)
  const far = -z * 0.45 + 60 * rough + fbm(x * 0.003, z * 0.003, 5) * 170 - Math.max(0, dist - 390) * 0.43
  const h = lerp(near, far, smooth(280, 550, dist)) - smooth(790, 1270, dist) * 750
  if (!q || q.d >= 23) return h
  const d = q.d
  const bank = grade(q.s) + 0.23 + noise2(x * 0.39, z * 0.39) * 0.19
  const mix = smooth(5, 23, d)
  const cut = lerp(bank, h, mix)
  const gully = smooth(3, 11, h - bank) * smooth(5, 13, d) * smooth(-0.24, 0.64, noise2(x * 0.013, z * 0.012))
  const ledge = 1.6 * noise2(z * 0.08, x * 0.1) + 0.71 * noise2(x * 0.26, z * 0.17)
  const shelf = 1.4 * Math.tanh(1.65 * Math.sin(cut * 0.51 + x * 0.065 - z * 0.09 + ledge))
  const fault = noise2(x * 0.22 + z * 0.13, cut * 0.5) + 0.4 * noise2(z * 0.44, x * 0.53)
  const strata = Math.sin(cut * 1.57 + x * 0.32 - z * 0.26 + rough * 3)
  return cut - 0.64 * smooth(5.15, 3.9, d) + gully * (fault * 0.57 + strata * 0.21 + shelf)
}
