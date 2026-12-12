import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Rng, TAU } from './core.js'
import { tex } from './land.js'
const { sin, cos, PI } = Math,
  V = (...p) => new T.Vector3(...p)
const rng = new Rng(774)
const steel = (color, metalness = 0.18, roughness = 0.48, extra = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, ...extra })
const metal = steel(0xb3b9be, 0.83, 0.24),
  trim = steel(0x393938, 0.66, 0.37),
  rim = steel(0xb9b4a7, 0.71, 0.29)
const black = steel(0x222528, 0.11, 0.68),
  rubber = steel(0x353739, 0.04, 0.78),
  seat = steel(0x493627, 0, 0.92)
const glass = steel(0x375164, 0.36, 0.046, { transparent: true, opacity: 0.49, envMapIntensity: 1.52 })
const paint = new T.MeshPhysicalMaterial({
    color: 0xc75014,
    metalness: 0.26,
    roughness: 0.19,
    clearcoat: 1,
    clearcoatRoughness: 0.105,
  }),
  roof = steel(0xe1d5b4, 0.27, 0.34)
const enamel = steel(0x285853, 0.39, 0.36),
  canvas = steel(0x75684b, 0, 0.93)
const lamp = steel(0xf6d591, 0.32, 0.22, { emissive: 0xffcc78, emissiveIntensity: 2.71 })
const amber = steel(0xdd490c, 0.34, 0.28, { emissive: 0xfa600a, emissiveIntensity: 0.47 })
const red = steel(0x920607, 0.28, 0.2, { emissive: 0xf00901, emissiveIntensity: 0.56 })
const lightSnow = steel(0xd3deeb, 0, 0.83)
function part(parent, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const a = new T.Mesh(g, m)
  parent.add(a)
  a.position.set(x, y, z)
  a.rotation.set(rx, ry, rz)
  return a
}
function box(p, m, x, y, z, w, h, d, b = 0, rz = 0) {
  const g = b ? new RoundedBoxGeometry(w, h, d, 2, b) : new T.BoxGeometry(w, h, d)
  return part(p, g, m, x, y, z, 0, 0, rz)
}
function disc(p, m, x, y, z, r, d, axis = 'z', n = 32) {
  return part(
    p,
    new T.CylinderGeometry(r, r, d, n),
    m,
    x,
    y,
    z,
    axis === 'z' ? PI / 2 : 0,
    0,
    axis === 'x' ? PI / 2 : 0,
  )
}
function ring(p, m, x, y, z, r, t, axis = 'z') {
  return part(p, new T.TorusGeometry(r, t, 10, 40), m, x, y, z, 0, axis === 'x' ? PI / 2 : 0)
}
function line(p, m, points, r = 0.012) {
  const curve = new T.CatmullRomCurve3(
    points.map((v) => V(...v)),
    false,
    'catmullrom',
    0.14,
  )
  return part(p, new T.TubeGeometry(curve, points.length * 3, r, 8), m)
}
function profile(p, m, shape, z, depth, b = 0.008) {
  const g = new T.ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 40,
  })
  return part(p, g, m, 0, 0, z - depth / 2)
}
function panel(p, m, x, y, z, w, h, d, r) {
  const s = new T.Shape(),
    a = x - w / 2,
    b = y - h / 2,
    c = x + w / 2,
    e = y + h / 2
  s.moveTo(a + r, b)
  s.lineTo(c - r, b)
  s.quadraticCurveTo(c, b, c, b + r)
  s.lineTo(c, e - r)
  s.quadraticCurveTo(c, e, c - r, e)
  s.lineTo(a + r, e)
  s.quadraticCurveTo(a, e, a, e - r)
  s.lineTo(a, b + r)
  s.quadraticCurveTo(a, b, a + r, b)
  profile(p, m, s, z, d, 0.003)
}
// Merge static components per finish. Wheel pivots and springs stay independent.
function bake(group) {
  const sets = new Map()
  for (const o of group.children) {
    o.updateMatrix()
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    g.applyMatrix4(o.matrix)
    if (!sets.has(o.material)) sets.set(o.material, [])
    sets.get(o.material).push(g)
  }
  group.clear()
  for (const [m, list] of sets) {
    const g = mergeGeometries(list)
    const mesh = part(group, g, m)
    mesh.castShadow = !m.transparent
    mesh.receiveShadow = true
  }
  return group
}
function numberPlate(p, x, y, z, text) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#191a19'
  g.fillRect(0, 0, 512, 128)
  g.strokeStyle = '#dcd7b7'
  g.lineWidth = 5
  g.strokeRect(7, 7, 498, 114)
  g.fillStyle = '#e6dfbd'
  g.font = 'bold 96px Arial'
  g.textAlign = 'center'
  g.fillText(text, 256, 98, 460)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  part(
    p,
    new T.PlaneGeometry(0.44, 0.11),
    steel(0xffffff, 0.14, 0.38, { map }),
    x,
    y,
    z,
    0,
    (Math.sign(x) * PI) / 2,
  )
}
function wheel() {
  const p = new T.Group()
  disc(p, rubber, 0, 0, 0, 0.392, 0.245)
  for (let j = 0; j < 44; j++) {
    const a = (j * TAU) / 44
    for (let row = -1; row <= 1; row++) {
      const t = a + row * 0.045
      const b = box(p, black, 0.391 * cos(t), 0.391 * sin(t), row * 0.098, 0.045, 0.048, 0.097, 0, t)
      b.rotateX((j % 2 ? 1 : -1) * 0.18)
    }
  }
  for (const sign of [-1, 1]) {
    const z = sign
    ring(p, rubber, 0, 0, z * 0.093, 0.313, 0.091)
    ring(p, black, 0, 0, z * 0.184, 0.321, 0.0038)
    ring(p, black, 0, 0, z * 0.171, 0.352, 0.005)
    disc(p, trim, 0, 0, z * 0.126, 0.229, 0.059)
    disc(p, rim, 0, 0, z * 0.141, 0.186, 0.041)
    disc(p, trim, 0, 0, z * 0.164, 0.112, 0.031)
    ring(p, rim, 0, 0, z * 0.173, 0.114, 0.009)
    ring(p, rim, 0, 0, z * 0.166, 0.197, 0.019)
    ring(p, metal, 0, 0, z * 0.173, 0.184, 0.007)
    ring(p, metal, 0, 0, z * 0.185, 0.076, 0.009)
    ring(p, metal, 0, 0, z * 0.163, 0.216, 0.014)
    ring(p, trim, 0, 0, z * 0.158, 0.188, 0.005)
    disc(p, trim, 0, 0, z * 0.17, 0.086, 0.06)
    disc(p, metal, 0, 0, z * 0.199, 0.055, 0.044)
    disc(p, trim, 0, 0, z * 0.225, 0.037, 0.01)
    ring(p, metal, 0, 0, z * 0.224, 0.04, 0.004)
    for (let k = 0; k < 10; k++) {
      const t = (TAU * k) / 10
      ring(p, metal, 0.149 * cos(t), 0.149 * sin(t), z * 0.164, 0.025, 0.004)
      disc(p, black, 0.149 * cos(t), 0.149 * sin(t), z * 0.164, 0.023, 0.006, 'z', 14)
      if (k % 2 === 0) disc(p, metal, 0.102 * cos(t), 0.102 * sin(t), z * 0.193, 0.014, 0.035, 'z', 6)
    }
  }
  return bake(p)
}
function jeep() {
  const p = new T.Group()
  box(p, black, 0, 0.502, 0, 3.65, 0.21, 1.21, 0.04)
  box(p, paint, -0.7, 0.937, 0, 2.28, 0.52, 1.57, 0.042)
  box(p, paint, -0.16, 0.703, 0, 1.36, 0.31, 1.54, 0.025)
  box(p, paint, 1.025, 1.101, 0, 1.62, 0.454, 1.16, 0.091)
  box(p, black, 1.107, 1.296, 0, 1.421, 0.058, 1.172, 0.018)
  box(p, paint, 1.105, 1.34, 0, 1.45, 0.112, 1.19, 0.053, -0.023)
  for (const z of [-0.456, 0.456]) {
    box(p, trim, 0.755, 1.415, z, 0.113, 0.017, 0.092, 0.004)
    line(
      p,
      metal,
      [
        [0.735, 1.419, z],
        [0.737, 1.448, z],
        [0.779, 1.448, z],
        [0.783, 1.419, z],
      ],
      0.007,
    )
    disc(p, trim, 1.631, 1.392, z, 0.022, 0.02, 'y')
  }
  box(p, paint, 0.359, 1.27, 0, 0.28, 0.25, 1.515, 0.048)
  box(p, paint, 1.797, 0.986, 0, 0.123, 0.706, 1.176, 0.056)
  // Stamped grille with recessed slats and fluted warm lamps.
  for (let i = -3; i <= 3; i++) {
    box(p, black, 1.861, 0.987, i * 0.087, 0.022, 0.459, 0.06, 0.01)
    for (let j = 0; j < 9; j++) box(p, trim, 1.874, 0.8 + j * 0.045, i * 0.087, 0.007, 0.006, 0.057)
  }
  for (const side of [-1, 1]) {
    const z = side
    line(
      p,
      trim,
      [
        [1.982, 0.67, z * 0.663],
        [1.966, 0.977, z * 0.661],
        [1.966, 1.311, z * 0.652],
        [1.944, 1.316, z * 0.363],
      ],
      0.017,
    )
    disc(p, trim, 1.868, 1.132, z * 0.463, 0.134, 0.068, 'x')
    ring(p, metal, 1.904, 1.132, z * 0.463, 0.112, 0.014, 'x')
    disc(p, lamp, 1.91, 1.132, z * 0.463, 0.101, 0.019, 'x')
    disc(p, trim, 1.872, 0.89, z * 0.467, 0.064, 0.041, 'x')
    ring(p, metal, 1.896, 0.89, z * 0.467, 0.052, 0.007, 'x')
    disc(p, amber, 1.901, 0.89, z * 0.467, 0.045, 0.021, 'x')
    for (let i = -2; i < 3; i++) box(p, metal, 1.913, 0.89 + i * 0.011, z * 0.467, 0.002, 0.002, 0.07)
    const optic = steel(0xffe0ae, 0.27, 0.12, { emissive: 0xffbe62, emissiveIntensity: 1.4 })
    ring(p, optic, 1.922, 1.132, z * 0.463, 0.092, 0.009, 'x')
    disc(p, lamp, 1.927, 1.132, z * 0.463, 0.06, 0.023, 'x')
    for (let j = -5; j <= 5; j++) {
      const d = 0.0155 * j
      box(p, optic, 1.924, 1.132 + d, z * 0.463, 0.004, 0.003, 2 * Math.sqrt(0.09 ** 2 - d * d))
    }
    box(p, paint, 1.14, 0.97, z * 0.695, 1.39, 0.105, 0.409, 0.039)
    box(p, paint, 0.516, 0.824, z * 0.7, 0.18, 0.332, 0.32, 0.03, 0.25)
    for (const ax of [-1.15, 1.15]) {
      const s = new T.Shape()
      s.moveTo(ax - 0.6, 0.566)
      s.lineTo(ax - 0.548, 0.82)
      s.lineTo(ax - 0.34, 1.004)
      s.lineTo(ax + 0.372, 1.004)
      s.lineTo(ax + 0.554, 0.823)
      s.lineTo(ax + 0.607, 0.566)
      s.lineTo(ax + 0.54, 0.566)
      s.lineTo(ax + 0.468, 0.794)
      s.lineTo(ax + 0.32, 0.929)
      s.lineTo(ax - 0.31, 0.929)
      s.lineTo(ax - 0.48, 0.78)
      s.lineTo(ax - 0.53, 0.566)
      s.closePath()
      profile(p, trim, s, z * 0.835, 0.258, 0.023)
      const arch = [
        [-0.582, 0.573],
        [-0.49, 0.819],
        [-0.326, 0.969],
        [0.341, 0.969],
        [0.512, 0.818],
        [0.577, 0.573],
      ]
      line(
        p,
        rubber,
        arch.map(([u, h]) => [ax + u, h, z * 0.984]),
        0.021,
      )
      for (const [u, h] of arch) disc(p, metal, ax + u, h, z * 1.004, 0.012, 0.007, 'z', 8)
      box(p, black, ax, 0.687, z * 0.701, 1.07, 0.41, 0.093, 0.04)
      box(p, black, ax - 0.57, 0.49, z * 0.838, 0.044, 0.305, 0.224, 0.01)
    }
    box(p, amber, 1.678, 0.976, z * 0.909, 0.138, 0.047, 0.016, 0.007)
    line(
      p,
      trim,
      [
        [-0.621, 0.516, z * 0.755],
        [-0.54, 0.516, z * 0.953],
        [0.438, 0.516, z * 0.952],
        [0.546, 0.516, z * 0.77],
      ],
      0.033,
    )
    panel(p, trim, -0.104, 0.91, z * 0.787, 1.057, 0.638, 0.012, 0.045)
    panel(p, paint, -0.1, 0.91, z * 0.799, 1.035, 0.611, 0.02, 0.039)
    box(p, paint, -0.111, 0.931, z * 0.808, 0.979, 0.508, 0.049, 0.024)
    box(p, paint, -0.11, 1.18, z * 0.812, 1.015, 0.049, 0.056, 0.022)
    box(p, trim, -0.1, 0.648, z * 0.807, 0.977, 0.028, 0.043, 0.009)
    line(
      p,
      trim,
      [
        [-0.62, 1.207, z * 0.825],
        [-0.62, 0.69, z * 0.825],
        [-0.58, 0.611, z * 0.825],
        [0.339, 0.611, z * 0.825],
        [0.418, 0.67, z * 0.825],
        [0.418, 1.204, z * 0.825],
      ],
      0.006,
    )
    disc(p, metal, -0.46, 1.038, z * 0.838, 0.018, 0.011)
    box(p, black, -0.457, 1.038, z * 0.845, 0.005, 0.019, 0.003)
    for (const h of [0.753, 1.122]) {
      box(p, metal, 0.42, h, z * 0.819, 0.109, 0.04, 0.027, 0.008)
      disc(p, metal, 0.421, h, z * 0.833, 0.015, 0.079, 'y')
    }
    box(p, trim, -0.466, 1.103, z * 0.829, 0.166, 0.057, 0.029, 0.012)
    box(p, metal, -0.466, 1.12, z * 0.854, 0.135, 0.017, 0.028, 0.006)
    for (let i = 0; i < 7; i++) box(p, trim, 0.69 + i * 0.05, 1.164, z * 0.582, 0.013, 0.125, 0.009)
    for (const x of [1.558, 0.491]) box(p, metal, x, 1.288, z * 0.603, 0.038, 0.132, 0.025, 0.009)
    // Hardtop, frames, glass, mirrors and reflectors.
    box(p, trim, -0.72, 1.24, z * 0.741, 2.233, 0.063, 0.106, 0.016)
    box(p, trim, -0.639, 1.53, z * 0.757, 0.104, 0.631, 0.067, 0.013)
    box(p, roof, -1.742, 1.544, z * 0.74, 0.18, 0.659, 0.13, 0.027)
    panel(p, black, -1.17, 1.538, z * 0.748, 0.986, 0.563, 0.039, 0.077)
    panel(p, glass, -1.17, 1.532, z * 0.781, 0.905, 0.473, 0.018, 0.062)
    box(p, glass, -0.141, 1.527, z * 0.752, 0.908, 0.564, 0.023, 0.011)
    box(p, trim, 0.317, 1.561, z * 0.746, 0.077, 0.638, 0.077, 0.015, 0.246)
    box(p, trim, 0.117, 1.543, z * 0.767, 0.022, 0.552, 0.027)
    line(
      p,
      trim,
      [
        [0.354, 1.3, z * 0.799],
        [0.377, 1.512, z * 1.012],
        [0.372, 1.57, z * 1.029],
      ],
      0.018,
    )
    box(p, black, 0.37, 1.601, z * 1.038, 0.079, 0.207, 0.147, 0.032)
    box(p, metal, 0.329, 1.604, z * 1.039, 0.016, 0.175, 0.127, 0.008)
    box(p, trim, -1.863, 0.895, z * 0.62, 0.066, 0.21, 0.155, 0.021)
    box(p, red, -1.902, 0.91, z * 0.62, 0.033, 0.137, 0.127, 0.012)
    for (let j = -3; j <= 3; j++) box(p, trim, -1.921, 0.911 + j * 0.016, z * 0.62, 0.005, 0.003, 0.117)
    for (const y of [0.858, 0.962]) disc(p, metal, -1.923, y, z * 0.62, 0.009, 0.009, 'x')
    box(p, amber, -1.903, 0.816, z * 0.62, 0.031, 0.031, 0.118)
    box(p, seat, -0.51, 1.16, z * 0.36, 0.202, 0.63, 0.557, 0.08, -0.142)
    box(p, black, -0.551, 1.536, z * 0.36, 0.143, 0.215, 0.352, 0.055)
    box(p, seat, -0.229, 0.895, z * 0.359, 0.554, 0.152, 0.551, 0.06)
    line(
      p,
      black,
      [
        [0.42, 1.338, z * 0.74],
        [0.36, 1.422, z * 0.338],
        [0.326, 1.51, z * 0.228],
      ],
      0.011,
    )
  }
  box(p, trim, 0.264, 1.241, 0, 0.206, 0.298, 1.47, 0.034)
  box(p, glass, 0.326, 1.572, 0, 0.024, 0.53, 1.434, 0.01, 0.246)
  box(p, glass, -1.784, 1.54, 0, 0.025, 0.54, 1.421, 0.009)
  box(p, trim, -0.817, 1.834, 0, 2.159, 0.093, 1.665, 0.033)
  box(p, roof, -0.803, 1.893, 0, 2.106, 0.12, 1.642, 0.058)
  // Roof gutter, rail basket and lashed expedition gear.
  for (const z of [-0.64, 0.64]) {
    for (const x of [-1.55, -0.875, -0.13]) box(p, trim, x, 1.966, z, 0.068, 0.178, 0.07, 0.018)
    line(
      p,
      trim,
      [
        [-1.69, 2.04, z],
        [-1.68, 2.134, z],
        [-0.024, 2.134, z],
        [0.044, 2.04, z],
      ],
      0.017,
    )
  }
  for (let i = 0; i < 7; i++) box(p, trim, -1.685 + i * 0.284, 2.04, 0, 0.04, 0.04, 1.401)
  box(p, canvas, -0.784, 2.158, -0.29, 1.197, 0.251, 0.586, 0.082)
  box(p, enamel, -1.149, 2.179, 0.33, 0.812, 0.275, 0.527, 0.025)
  box(p, trim, -1.149, 2.293, 0.33, 0.84, 0.041, 0.54, 0.015)
  for (const x of [-1.42, -0.91]) {
    box(p, black, x, 2.198, 0.33, 0.055, 0.272, 0.554, 0.014)
    box(p, metal, x, 2.21, 0.617, 0.067, 0.049, 0.015, 0.006)
    box(p, metal, x, 2.21, -0.596, 0.067, 0.049, 0.015, 0.006)
  }
  for (let i = 0; i < 3; i++) box(p, trim, -1.577, 2.179, 0.2 + i * 0.126, 0.012, 0.132, 0.014)
  for (const z of [-0.514, -0.137, 0.344]) box(p, trim, -1.677, 2.081, z, 0.035, 0.101, 0.025)
  for (const x of [-1.346, -0.868, -0.332]) box(p, black, x, 2.184, -0.287, 0.052, 0.271, 0.596, 0.02)
  for (const x of [-1.925, 1.975]) {
    box(p, trim, x, 0.593, 0, 0.177, 0.167, 1.897, 0.024)
    for (const z of [-0.543, 0.543]) ring(p, metal, x + Math.sign(x) * 0.108, 0.537, z, 0.059, 0.015)
  }
  numberPlate(p, 2.068, 0.606, 0, 'GR  4876')
  numberPlate(p, -2.016, 0.606, 0.494, 'GR  4876')
  disc(p, trim, -1.94, 0.392, -0.52, 0.041, 0.402, 'x')
  disc(p, black, -2.145, 0.392, -0.52, 0.033, 0.002, 'x')
  box(p, trim, -2.045, 0.421, 0, 0.468, 0.085, 0.085)
  disc(p, metal, -2.252, 0.458, 0, 0.047, 0.122, 'y')
  // Driver silhouette, behind tinted laminated glass.
  box(p, trim, 0.223, 1.737, 0, 0.042, 0.063, 0.217, 0.016)
  box(p, trim, 0.209, 1.783, 0, 0.013, 0.08, 0.014)
  ring(p, black, 0.081, 1.242, -0.36, 0.173, 0.018, 'x')
  box(p, black, -0.25, 1.264, -0.36, 0.357, 0.516, 0.455, 0.143)
  const skin = steel(0x955f41, 0.03, 0.81)
  part(p, new T.SphereGeometry(0.132, 24, 16), skin, -0.219, 1.619, -0.36).scale.set(0.91, 1.24, 0.86)
  part(p, new T.SphereGeometry(0.094, 20, 12), trim, -0.172, 1.536, -0.36).scale.set(0.83, 0.9, 1.06)
  part(p, new T.SphereGeometry(0.032, 12, 8), skin, -0.106, 1.599, -0.36).scale.set(1.05, 1.14, 0.69)
  for (const sign of [-1, 1]) {
    const z = -0.36 + sign * 0.054
    box(p, black, -0.109, 1.635, z, 0.036, 0.054, 0.085, 0.017)
    box(p, trim, -0.095, 1.636, z, 0.031, 0.047, 0.073, 0.015)
    line(
      p,
      trim,
      [
        [-0.102, 1.645, z],
        [-0.131, 1.659, z + sign * 0.049],
        [-0.245, 1.627, z + sign * 0.062],
      ],
      0.008,
    )
  }
  box(p, black, -0.091, 1.645, -0.36, 0.011, 0.009, 0.042)
  box(p, trim, -0.142, 1.701, -0.36, 0.19, 0.026, 0.244, 0.012, -0.06)
  part(p, new T.SphereGeometry(0.14, 24, 16), black, -0.244, 1.683, -0.36)
  for (const z of [-0.52, -0.2])
    line(
      p,
      black,
      [
        [-0.19, 1.374, z],
        [-0.08, 1.207, z],
        [0.075, 1.309, z],
      ],
      0.059,
    )
  return bake(p)
}
function camper() {
  const p = new T.Group()
  const s = new T.Shape()
  s.moveTo(-1.357, 0.609)
  s.lineTo(1.15, 0.609)
  s.bezierCurveTo(1.506, 0.895, 1.536, 1.857, 0.931, 2.064)
  s.bezierCurveTo(0.184, 2.333, -0.967, 1.78, -1.39, 1.112)
  s.quadraticCurveTo(-1.497, 0.924, -1.357, 0.609)
  profile(p, roof, s, 0, 1.57, 0.041)
  const hull = p.children.at(-1)
  hull.geometry.deleteAttribute('normal')
  hull.geometry = mergeVertices(hull.geometry, 0.0001)
  hull.geometry.computeVertexNormals()
  const contour = s.getPoints(34)
  for (const z of [-1, 1]) {
    line(
      p,
      metal,
      contour.map((v) => [v.x, v.y, 0.816 * z]),
      0.021,
    )
    line(
      p,
      trim,
      contour.map((v) => [v.x, v.y, 0.791 * z]),
      0.014,
    )
    panel(p, enamel, -0.055, 0.776, 0.832 * z, 2.62, 0.257, 0.012, 0.04)
    panel(p, trim, 0.698, 1.319, z * 0.841, 0.85, 1.208, 0.031, 0.204)
    panel(p, metal, 0.698, 1.319, z * 0.867, 0.807, 1.171, 0.027, 0.194)
    panel(p, roof, 0.698, 1.319, z * 0.887, 0.766, 1.127, 0.018, 0.176)
    panel(p, trim, 0.685, 1.581, z * 0.899, 0.599, 0.49, 0.023, 0.109)
    panel(p, glass, 0.685, 1.581, z * 0.916, 0.552, 0.443, 0.019, 0.093)
    box(p, trim, 0.519, 1.201, z * 0.919, 0.148, 0.059, 0.042, 0.01)
    for (const y of [1.052, 1.698]) box(p, metal, 1.1, y, z * 0.902, 0.105, 0.06, 0.064, 0.012)
    for (const [m, offset, radius] of [
      [metal, 0.843, 0.213],
      [trim, 0.857, 0.188],
      [glass, 0.87, 0.161],
    ])
      disc(p, m, -0.424, 1.451, z * offset, radius, 0.03)
    for (let i = 0; i < 10; i++)
      disc(
        p,
        trim,
        -0.424 + 0.201 * cos((TAU * i) / 10),
        1.451 + 0.201 * sin((TAU * i) / 10),
        z * 0.867,
        0.008,
        0.009,
      )
    for (let i = 0; i < 14; i++) disc(p, metal, 1.18 - i * 0.187, 0.658, z * 0.855, 0.012, 0.012)
    const fender = new T.Shape()
    fender.moveTo(-0.641, 0.483)
    fender.lineTo(-0.46, 0.965)
    fender.lineTo(0.256, 0.965)
    fender.lineTo(0.473, 0.48)
    fender.lineTo(0.414, 0.48)
    fender.lineTo(0.22, 0.898)
    fender.lineTo(-0.428, 0.898)
    fender.lineTo(-0.591, 0.483)
    fender.closePath()
    profile(p, trim, fender, z * 0.984, 0.307, 0.013)
    box(p, black, -0.61, 0.381, z * 0.989, 0.034, 0.33, 0.257)
    box(p, amber, 1.17, 0.757, z * 0.878, 0.082, 0.049, 0.033, 0.008)
    box(p, trim, -1.433, 0.822, z * 0.63, 0.132, 0.166, 0.264, 0.028)
    box(p, red, -1.511, 0.841, z * 0.63, 0.043, 0.081, 0.226, 0.014)
    for (let i = 0; i < 7; i++) box(p, trim, -1.535, 0.841, z * 0.63 + (i - 3) * 0.028, 0.003, 0.071, 0.004)
    for (let k = 0; k < 2; k++)
      disc(p, metal, -1.54, 0.84, z * 0.63 + (k - 0.5) * 0.196, 0.008, 0.005, 'x', 10)
    box(p, amber, -1.512, 0.77, z * 0.63, 0.034, 0.035, 0.194)
    box(p, trim, 1.82, 0.5, z * 0.329, 1.587, 0.105, 0.088).rotation.y = z * 0.469
    line(
      p,
      metal,
      [
        [2.473, 0.488, z * 0.09],
        [2.69, 0.309, z * 0.112],
        [2.926, 0.432, z * 0.064],
      ],
      0.009,
    )
    box(p, metal, -1.199, 1.398, z * 0.513, 0.055, 0.148, 0.072, 0.009, -0.63)
    box(p, trim, -1.43, 1.023, z * 0.518, 0.085, 0.142, 0.062, 0.008)
  }
  // Extruded aluminium hatch rails, winter vent, seal and locking catches.
  const curve = contour.filter((v) => v.y > 1.13 && v.x < 0.43).sort((a, b) => a.x - b.x)
  for (const z of [-0.756, 0.756]) {
    line(
      p,
      trim,
      curve.map((v) => [v.x - 0.028, v.y + 0.038, z]),
      0.012,
    )
    line(
      p,
      metal,
      curve.map((v) => [v.x - 0.033, v.y + 0.046, z]),
      0.009,
    )
    for (let j = 1; j < curve.length - 1; j += 4) {
      const v = curve[j]
      disc(p, metal, v.x - 0.041, v.y + 0.045, z, 0.014, 0.025, 'y', 8)
    }
  }
  box(p, trim, 0.343, 2.174, 0, 0.478, 0.069, 0.721, 0.022, -0.05)
  box(p, roof, 0.343, 2.223, 0, 0.51, 0.057, 0.758, 0.024, -0.05)
  for (const z of [-0.59, 0.59]) {
    box(p, trim, -1.205, 1.398, z, 0.095, 0.134, 0.113, 0.012, -0.735)
    box(p, metal, -1.244, 1.444, z, 0.073, 0.112, 0.091, 0.014, -0.736)
  }
  // Two coach lines follow the transverse curve of the rear hatch.
  for (const j of [8, 10]) {
    const q = curve[j],
      t = curve[j + 1]
    const a = Math.atan2(t.y - q.y, t.x - q.x)
    box(p, enamel, q.x - 0.042 * sin(a), q.y + 0.042 * cos(a), 0, j === 8 ? 0.076 : 0.019, 0.008, 1.482, 0, a)
  }
  // Rear hatch, waist trim and vent.
  line(
    p,
    metal,
    [
      [-1.424, 1.069, -0.812],
      [-1.424, 1.069, 0.812],
    ],
    0.016,
  )
  box(p, trim, -1.319, 1.255, 0, 0.036, 0.258, 0.871, 0.016, -0.562)
  for (let j = 0; j < 5; j++)
    box(p, metal, -1.39 + 0.026 * j, 1.169 + 0.04 * j, 0, 0.037, 0.016, 0.775, 0.006, -0.562)
  box(p, enamel, -1.442, 0.823, 0, 0.05, 0.278, 1.565, 0.022)
  box(p, trim, -1.472, 0.596, 0, 0.154, 0.122, 1.81, 0.018)
  numberPlate(p, -1.481, 0.821, 0, 'GR  4876')
  box(p, metal, -1.494, 0.911, 0, 0.059, 0.03, 0.261, 0.011)
  box(p, trim, 0, 0.529, 0, 2.74, 0.149, 1.524, 0.029)
  box(p, trim, 1.818, 0.757, 0, 0.545, 0.379, 1.039, 0.041)
  box(p, metal, 1.818, 0.958, 0, 0.558, 0.045, 1.048, 0.013)
  box(p, metal, 2.617, 0.506, 0, 0.411, 0.104, 0.139, 0.033)
  box(p, trim, 2.697, 0.584, 0, 0.201, 0.032, 0.047, 0.012, 0.184)
  return bake(p)
}
// Local paint variation, road salt and snow trapped on ledges. The material
// coordinates are baked with the assembly so dirt moves with the vehicle.
function patina(m, env, mirror) {
  m.envMap = env
  m.envMapIntensity = m === glass ? 2.95 : m === paint ? 1.68 : m === metal ? 1.53 : 0.86
  const tyre = m === rubber || m === black
  const isPaint = m === paint
  const polished = m === trim || m === metal || m === rim
  m.customProgramCacheKey = () => (tyre ? 'tyre' : isPaint ? 'lacquer' : polished ? 'iron' : 'patina')
  m.onBeforeCompile = (s) => {
    s.uniforms.dust = { value: tex.grit }
    s.uniforms.passProbe = { value: mirror }
    s.uniforms.salt = { value: tex.rut }
    const vary = 'varying vec3 localP; varying vec3 localN;\n'
    s.vertexShader =
      vary +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalP=position;localN=normal;',
      )
    s.fragmentShader =
      vary +
      'uniform samplerCube passProbe;uniform sampler2D dust,salt;\n' +
      s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec2 uv0=vec2(localP.x+localP.z*.618,localP.y+localP.z*.387);
      if(abs(localN.y)>.52)uv0=localP.xz;
      if(abs(localN.x)>.73)uv0=localP.zy;
      float grain=texture2D(dust,uv0*1.27).g;
      float mud=texture2D(salt,uv0*.47).g;
      float spatter=texture2D(dust,uv0*.24).r;
      float dirt=clamp((1.12-localP.y)*1.2,0.,1.);
      float fleck=smoothstep(.52,.73,grain*.8+spatter*.35+mud*.14);
      float dusting=clamp((localN.y-.72)*3.9,0.,1.)*smoothstep(.61,.89,spatter*.51+grain*.63+mud*.14);
      vec3 old=diffuseColor.rgb;
      old*=.69+grain*.25+spatter*.21+mud*.21;
      ${isPaint ? 'old*=.68+.35*smoothstep(.68,1.27,localP.y);' : ''}
      old=mix(old,vec3(.29,.254,.21),dirt*(fleck*.124+.012));
      float snowMask=clamp(dusting*.56+dirt*dirt*fleck*fleck*.34,0.,.88);
      ${tyre ? 'snowMask*=.081;old=mix(diffuseColor.rgb,old,.62);' : polished ? 'snowMask*=.06;old=mix(diffuseColor.rgb,old,.26);' : isPaint ? 'snowMask*=.32;' : ''}
      diffuseColor.rgb=mix(old,vec3(.76,.84,.92),snowMask);
      roughnessFactor=clamp(roughnessFactor+.2*(grain-.5)+.56*snowMask,.09,1.);
      normal=normalize(normal+vec3(.012*(grain-.5),.009*(mud-.5),.0));
    `,
      )
    if (isPaint || polished)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=-normalize(vViewPosition);
      float fres=pow(1.-abs(dot(normal,eye)),2.);
      vec3 reflected=transformDirectionByInverseViewMatrix(reflect(eye,normal),viewMatrix);
      vec3 skyReflection=textureCube(passProbe,reflected,${isPaint ? '1.1' : '3.0'}).rgb;
      outgoingLight+=min(skyReflection,vec3(2.))*(.023+.18*fres)*${isPaint ? '1.0' : m === rim || m === metal ? '.84' : '.28'};
      #include <opaque_fragment>`,
      )
  }
}
function glow(p, x, y, z, r, color) {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const g = c.getContext('2d'),
    f = g.createRadialGradient(48, 48, 0, 48, 48, 48)
  f.addColorStop(0, '#ffff')
  f.addColorStop(0.25, '#fffb')
  f.addColorStop(0.5, '#fff2')
  f.addColorStop(1, '#fff0')
  g.fillStyle = f
  g.fillRect(0, 0, 96, 96)
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(c),
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      opacity: 0.67,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  sprite.position.set(x, y, z)
  sprite.scale.setScalar(r)
  p.add(sprite)
}
export function vehicles(scene, env, mirror) {
  for (const m of [paint, roof, trim, metal, black, rubber, enamel, canvas, rim]) patina(m, env, mirror)
  glass.envMap = env
  glass.envMapIntensity = 2.14
  glass.onBeforeCompile = (s) => {
    s.uniforms.passProbe = { value: mirror }
    s.fragmentShader =
      'uniform samplerCube passProbe;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 I=-normalize(vViewPosition);
      vec3 refl=transformDirectionByInverseViewMatrix(reflect(I,normal),viewMatrix);
      float F=pow(1.-abs(dot(normal,I)),3.);
      vec3 view=textureCube(passProbe,refl,-.1).rgb;
      outgoingLight=vec3(.009,.017,.023)+view*vec3(.24,.27,.31)*(.92+F*2.2);
      diffuseColor.a=.595+.35*F;
      #include <opaque_fragment>`,
      )
  }
  for (const m of [red, amber, lamp]) m.envMap = env
  const body = jeep(),
    van = camper(),
    tyre = wheel()
  const wheels = Array.from({ length: 6 }, () => tyre.clone())
  const spare = tyre.clone()
  spare.rotation.y = PI / 2
  spare.position.set(-2.033, 1.24, 0)
  body.add(spare)
  for (const sign of [-1, 1]) {
    glow(body, 1.95, 1.132, 0.463 * sign, 0.635, 0xffb758)
    glow(van, -1.544, 0.84, 0.63 * sign, 0.385, 0xff340a)
  }
  scene.add(body, van, ...wheels)
  return { body, van, wheels, red }
}
