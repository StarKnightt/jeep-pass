import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { nearbySnow } from './boughs.js'
import { Rng, TAU, smoothstep } from './core.js'
import { ground, road, length, project, noise2, fbm } from './route.js'
import { surface, stoneCode, grid, tex } from './land.js'
const { sin, cos, abs, pow } = Math

// Branch sprigs are painted in layers on a transparent atlas. Each tree is
// assembled in 3D with helical whorls, gaps in the crown and drooping tips.
function needles(whole) {
  const canvas = document.createElement('canvas'),
    g = canvas.getContext('2d')
  canvas.width = whole ? 1024 : 1536
  canvas.height = 1024
  const rng = new Rng(whole ? 587 : 99),
    r = () => rng.next()
  function line(x, y, a, b, w, c) {
    g.strokeStyle = c
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(a, b)
    g.stroke()
  }
  function bough(x, y, dx, dy, scale, white) {
    line(x, y, x + dx, y + dy, scale * 3, '#3f3b31')
    const n = whole ? 23 : 56
    for (let i = 0; i < n; i++) {
      const t = i / n,
        px = x + t * dx,
        py = y + t * dy + sin(t * 3.4) * 8 * scale
      const size = (0.28 + 0.72 * (1 - t)) * (0.64 + r() * 0.7) * scale
      const tx = px + (r() - 0.27) * Math.sign(dx) * size * 56,
        ty = py + size * (25 + r() * 42)
      const shade = r() > 0.52 ? '#344540' : '#1c2a2a'
      line(px, py, tx, ty, 7 * size, shade)
      for (let j = 0; j < (whole ? 4 : 24); j++) {
        const k = r(),
          xx = px + (tx - px) * k,
          yy = py + (ty - py) * k
        line(
          xx,
          yy,
          xx + (r() - 0.5) * 36 * size,
          yy + (r() - 0.26) * 39 * size,
          (whole ? 5 : 1.8) * size,
          r() > 0.6 ? '#4e5b4c' : shade,
        )
      }
      if (r() > 0.91 * white) continue
      for (let j = 0; j < (whole ? 4 : 9); j++) {
        const xx = px + (r() - 0.46) * 25 * size,
          yy = py + (r() - 0.55) * 18 * size
        const col = j < 2 ? '#8a9aab' : j < 5 ? '#b2c2ce' : '#e7edf1'
        g.fillStyle = col
        g.beginPath()
        g.ellipse(xx, yy - j * 1.1 * size, (6 + r() * 13) * size, (4 + r() * 9) * size, r() - 0.5, 0, TAU)
        g.fill()
      }
    }
  }
  g.lineCap = 'round'
  if (whole) {
    for (let k = 0; k < 2; k++) {
      const x = k * 512 + 256
      line(x, 1018, x, 26, 13, '#453d36')
      for (let i = 0; i < 214; i++) {
        const y = 938 - i * 4.3 + r() * 24
        const len = pow(y / 980, 0.7) * rng.range(55, 230)
        bough(
          x,
          y,
          len * rng.sign(),
          len * rng.range(0.08, 0.59) - 15,
          rng.range(0.44, 1.17) * pow(y / 970, 0.37),
          k ? 0.87 : 0.44,
        )
      }
    }
  } else {
    for (let k = 0; k < 2; k++) {
      const twig = document.createElement('canvas')
      twig.width = 660
      twig.height = 814
      const ctx = twig.getContext('2d', { willReadFrequently: true })
      const crop = (m) => {
        ctx.drawImage(m.image, 645, 819, 660, 814, 0, 0, 660, 814)
        return ctx.getImageData(0, 0, 660, 814)
      }
      const rgb = crop(tex.twig),
        mask = crop(tex.alpha)
      for (let i = 0; i < rgb.data.length; i += 4) {
        rgb.data[i + 3] = mask.data[i]
        rgb.data[i] *= 0.71
        rgb.data[i + 1] *= 0.84
        rgb.data[i + 2] *= 1.15
      }
      ctx.putImageData(rgb, 0, 0)
      g.save()
      g.beginPath()
      g.rect(0, k * 512, 1536, 512)
      g.clip()
      g.translate(0, 256 + k * 512)
      line(0, 0, 1390, 7, 17, '#473c32')
      for (let j = 0; j < 66; j++) {
        const t = j / 66,
          x = t * 1290,
          y = sin(t * 7) * 19
        const l = rng.range(178, 354) * (1 - t * 0.12)
        const a = rng.range(-1.15, 1.15) * (1 - t * 0.41)
        g.save()
        g.translate(x, y)
        g.rotate(a + Math.PI * 0.5)
        g.drawImage(twig, -l * 0.43, -l, l * 0.86, l)
        g.restore()
      }
      for (let j = 0; j < 23; j++) {
        if (r() > (k ? 0.74 : 0.55)) continue
        const x = 163 + j * 53,
          y = rng.range(-105, 68)
        for (let n = 0; n < 49; n++) {
          const u = x + rng.range(-74, 87),
            v = y + sin(u * 0.028) * 14 - n * 0.58 + rng.range(-19, 23)
          g.beginPath()
          g.fillStyle = n < 12 ? '#6e8195' : n < 30 ? '#a6b8c6' : r() < 0.6 ? '#e0e7e9' : '#d5dfe5'
          g.ellipse(u, v, rng.range(9, 38), rng.range(6, 31), r() - 0.5, 0, TAU)
          g.fill()
        }
      }
      g.restore()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function firGeometry(variant, limbs) {
  const rng = new Rng(548 + variant)
  const v = [],
    uv = [],
    tri = [],
    col = [],
    normal = []
  const width = rng.range(0.166, 0.259)
  const count = variant === -1 ? 3 : 338
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + rng.range(-0.82, 0.82)
    const y = Math.min(0.997, (i / count) * 0.88 + rng.range(0.042, 0.136)),
      l = width * pow(1 - y, 0.74) * rng.range(0.37, 1.24)
    const end = y + l * (y * 0.51 - rng.range(0.19, 0.56))
    const half = rng.next() < (variant % 2 ? 0.36 : 0.77) ? 0 : 0.5
    const k = v.length / 3
    const roll = rng.range(-0.98, 0.98)
    const start = 0
    const total = width * pow(1 - y, 0.77) * rng.range(0.43, 1.25)
    const yaw = rng.range(-0.12, 0.12)
    limbs?.push({ length: total, a: a + yaw, y, drop: y - end })
    for (let j = 0; j < 4; j++) {
      const out = j % 2,
        up = j >> 1
      if (variant === -1) {
        const w = (out - 0.5) * 0.48
        v.push(w * cos(a), up, w * sin(a))
        uv.push(half + 0.004 + 0.492 * out, 0.002 + up * 0.996)
        normal.push(0.21 * cos(a) * Math.sign(w), 0.9, 0.21 * sin(a) * Math.sign(w))
        col.push(0.58 + 0.3 * up, 0.6 + 0.3 * up, 0.63 + 0.3 * up)
      } else {
        const t = out ? total : start * total
        const s = (up - 0.505) * (0.03 + total * 0.71)
        const phi = a + (out ? yaw : 0)
        v.push(
          cos(phi) * t - s * sin(phi) * sin(roll),
          (out ? end : y) + s * cos(roll),
          sin(phi) * t + s * cos(phi) * sin(roll),
        )
        normal.push(0.65 * cos(a), 0.65 + 0.1 * up, 0.65 * sin(a))
        const c = (0.7 + 0.31 * y + 0.19 * out) * (0.6 + 0.55 * up)
        col.push(c, c, c)
        uv.push(0.002 + out * 0.996, half + 0.002 + up * 0.496)
      }
    }
    tri.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  const g = new T.BufferGeometry()
  for (const [name, data, n] of [
    ['position', v, 3],
    ['uv', uv, 2],
    ['color', col, 3],
    ['normal', normal, 3],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, n))
  g.setIndex(tri)
  return g
}
function batch(scene, geo, mat, items, shadow = true) {
  if (!items.length) return
  const mesh = new T.InstancedMesh(geo, mat, items.length),
    dummy = new T.Object3D()
  items.forEach(([x, y, z, w, h, d, a, lean = 0, tint = 1], i) => {
    dummy.position.set(x, y, z)
    dummy.rotation.set(lean, a, lean * 0.5, 'YXZ')
    dummy.scale.set(w, h, d)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    if (tint !== 1) mesh.setColorAt(i, new T.Color().setScalar(tint))
  })
  mesh.receiveShadow = true
  mesh.castShadow = shadow
  scene.add(mesh)
  return mesh
}
export function forest(scene) {
  const rng = new Rng(777),
    r = (a, b) => rng.range(a, b)
  const foliage = (whole) => {
    const m = new T.MeshLambertMaterial({
      map: needles(whole),
      vertexColors: true,
      alphaTest: whole ? 0.32 : 0.38,
      side: T.DoubleSide,
      shadowSide: T.DoubleSide,
    })
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        'vec3 normal=normalize(vNormal);',
      )
      if (!whole)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <alphatest_fragment>',
          `
        vec3 face=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        float facing=abs(dot(face,normalize(vViewPosition)));
        diffuseColor.a*=smoothstep(.16,.67,facing);
        #include <alphatest_fragment>`,
        )
    }
    m.customProgramCacheKey = () => (whole ? 'crown' : 'twig')
    return m
  }
  const boughs = foliage(false),
    crowns = foliage(true)
  const limbs = [[], [], [], []]
  const near = Array.from({ length: 4 }, (_, i) => firGeometry(i, limbs[i]))
  const drifts = nearbySnow(scene, limbs)
  const far = firGeometry(-1),
    trunk = new T.CylinderGeometry(0.028, 0.16, 1, 7)
  const bark = new T.MeshStandardMaterial({ color: 0x59483b })
  const tiles = new Map()
  for (let i = 0; i < 49500; i++) {
    const x = r(-860, 860),
      z = r(-915, 450)
    const q = project(x, z)
    if (q && q.d < 6.8) continue
    const h = ground(x, z)
    const density = fbm(x * 0.016, z * 0.016, 3) + noise2(x * 0.003, z * 0.003) * 0.21
    if (h > 245 || density < -0.03 + smoothstep(130, 250, h) * 0.45 || h < -470) continue
    const size = r(4.2, 15) * (0.72 + density * 0.55),
      a = r(0, TAU)
    if (q && q.d < 22 && (q.d < 7.2 + size * 0.1 || abs(ground(x + 1, z) - h) > 1.1)) continue
    const key = Math.floor(x / 100) * 1000 + Math.floor(z / 100)
    if (!tiles.has(key)) tiles.set(key, { items: [], fine: [[], [], [], []], wood: [] })
    const tile = tiles.get(key)
    const w = size * r(0.84, 1.38),
      tree = [x, h - 1.04, z, w, size, w, a, r(-0.094, 0.094), r(0.58, 1.15)]
    if (q && q.d < 22) {
      tile.fine[rng.int(0, 3)].push(tree)
      const axis = new T.Vector3(0, size * 0.43, 0).applyEuler(new T.Euler(tree[7], a, tree[7] * 0.5, 'YXZ'))
      tile.wood.push([
        x + axis.x,
        h + axis.y - 1.04,
        z + axis.z,
        size * 0.074,
        size * 0.89,
        size * 0.074,
        a,
        tree[7],
      ])
    } else tile.items.push(tree)
  }
  for (const { items, fine, wood } of tiles.values()) {
    const m = batch(scene, far, crowns, items, false)
    if (m) m.castShadow = Math.abs(items[0][0]) < 340 && Math.abs(items[0][2] + 180) < 305
    fine.forEach((ar, i) => {
      batch(scene, near[i], boughs, ar)
      ar.forEach((row) => drifts.add(row, i))
    })
    batch(scene, trunk, bark, wood)
  }
  return drifts.update
}
export function rockfall(scene) {
  const rng = new Rng(9713),
    r = (a, b) => rng.range(a, b)
  const mat = surface(stoneCode)
  const rocks = []
  for (let i = 0; i < 6; i++) {
    const g = new T.DodecahedronGeometry(1, 3)
    const p = g.attributes.position
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j),
        y = p.getY(j),
        z = p.getZ(j)
      const s = 0.94 + fbm(x * 1.2 + i + z, y * 1.7, 4) * 0.39 + noise2(x * 6 + i + z, y * 6) * 0.05
      p.setXYZ(j, x * s + y * 0.19, Math.min(y * s, 0.6 + x * 0.16 + noise2(x * 3, z * 4) * 0.088), z * s)
    }
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    const rounded = mergeVertices(g, 0.002)
    rounded.computeVertexNormals()
    rocks.push(rounded)
  }
  for (let j = 0; j < 20; j++) {
    const groups = rocks.map(() => [])
    for (let i = 0; i < 198; i++) {
      const s = ((j + rng.next()) / 20) * length,
        side = rng.sign()
      const cliff = noise2(s * 0.027, side * 4.41) > -0.1 && -side * cos(road(s).a) > 0.5
      const radius = cliff ? r(0.6, 4.3) : r(0.11, 1.25)
      const p = road(s, side * (5.15 + radius * 1.35 + r(0, cliff ? 4 : 9)))
      const y = ground(p.x, p.z)
      if (!cliff && rng.chance(0.68)) continue
      rng
        .pick(groups)
        .push([
          p.x,
          y - 0.31 * radius,
          p.z,
          radius * r(0.8, 1.45),
          radius * r(0.62, cliff ? 2.25 : 1.15),
          radius * 0.88,
          r(-0.43, 0.43) - p.a,
          r(-0.45, 0.45),
          r(0.66, 1.08),
        ])
    }
    groups.forEach((items, i) => batch(scene, rocks[i], mat, items))
  }
}
export function rails(scene) {
  const metal = new T.MeshStandardMaterial({
    color: 0x9ba0a3,
    metalness: 0.56,
    roughness: 0.44,
    side: T.DoubleSide,
  })
  const cap = new T.MeshStandardMaterial({ color: 0xdde4ef, side: T.DoubleSide })
  const pole = new T.MeshStandardMaterial({ color: 0xcc4820 })
  const dark = new T.MeshStandardMaterial({ color: 0x25252a })
  const amber = new T.MeshStandardMaterial({ color: 0xff8221, emissive: 0x813900 })
  const box = new T.BoxGeometry(),
    cyl = new T.CylinderGeometry(0.5, 0.5, 1, 10)
  const posts = [],
    markers = [],
    tops = [],
    bands = [],
    reflectors = [],
    screws = []
  for (let s = 4; s < length; s += 12) {
    for (const side of [-1, 1]) {
      const p = road(s, side * 4.35),
        y = road(s).y
      markers.push([p.x, y + 0.81, p.z, 0.05, 2.15, 0.05, 0])
      tops.push([p.x, y + 1.82, p.z, 0.055, 0.13, 0.055, 0])
      bands.push([p.x, y + 1.56, p.z, 0.054, 0.19, 0.054, 0])
    }
  }
  const profile = [
    [0.08, 0.58],
    [0.02, 0.635],
    [0, 0.682],
    [0.05, 0.733],
    [0.04, 0.789],
    [0, 0.844],
    [0.02, 0.894],
    [0.115, 0.914],
  ]
  for (let s = 9; s < length - 35; s += 48) {
    const a = road(s + 20).a,
      side = cos(a) < 0 ? -1 : 1
    if (noise2(s * 0.006, 32) < -0.36 && abs(cos(a)) > 0.86) continue
    const n = Math.min(16, Math.floor((length - s) / 3))
    function rail(i, offset, h) {
      const t = s + i * 0.75,
        p = road(t, side * (3.76 + offset))
      return { ...p, y: road(t).y + h - 0.19 * Math.max(0, 1 - Math.min(i, n * 4 - i) / 4) ** 2 }
    }
    grid(scene, metal, n * 4, profile.length - 1, (i, j) => rail(i, ...profile[j])).castShadow = true
    grid(scene, cap, n * 4, 2, (i, j) =>
      rail(i, 0.012 + j * 0.057, 0.917 + (j === 1 ? 0.042 : 0.01) + 0.017 * noise2(i * 0.3, s)),
    )
    for (let i = 0; i < n * 4; i += 4) {
      const p = rail(i, 0.158, 0.368)
      posts.push([p.x, p.y, p.z, 0.16, 1.08, 0.115, -p.a])
      const b = rail(i, 0.024, 0.755)
      screws.push([b.x, b.y, b.z, 0.044, 0.046, 0.035, -b.a])
      if (i % 12 === 4) {
        const q = rail(i, -0.015, 0.812)
        reflectors.push([q.x, q.y, q.z, 0.058, 0.097, 0.055, -q.a])
      }
    }
  }
  batch(scene, box, metal, posts)
  batch(scene, box, dark, screws, false)
  batch(scene, cyl, pole, markers)
  batch(scene, cyl, cap, tops, false)
  batch(scene, cyl, dark, bands, false)
  batch(scene, box, amber, reflectors, false)
}
