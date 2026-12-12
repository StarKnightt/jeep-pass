import * as T from 'three'
import { Rng, TAU } from './core.js'
const { sin, cos } = Math

// Continuous ridges of settled snow follow branch centre lines. Radial rings
// vary in width and bend independently around lumps underneath the snowpack.
function buildCrown(variant, branches) {
  const rng = new Rng(3397 + variant),
    r = (a, b) => rng.range(a, b)
  const xyz = [],
    rgb = [],
    tri = []
  function drift(branch, t0, t1, span, lift, split) {
    const u = 9,
      v = 7,
      base = xyz.length / 3
    const { length, a, y, drop, w } = branch,
      phase = r(0, TAU)
    const shade = r(0.48, 0.96)
    for (let i = 0; i <= u; i++) {
      const f = i / u,
        t = t0 + (t1 - t0) * f,
        theta = a + split * f
      const down = drop * t ** 1.45 + sin(t * 4.15) * 0.005
      const width = 0.001 + span * sin(Math.PI * f) ** 0.44 * (0.84 + 0.16 * sin(phase + f * 16))
      const bend = lift + 0.0038 * sin(f * 13 + phase)
      const shadeY = shade * (0.48 + t * 0.58) * (0.8 + 0.2 * y)
      for (let j = 0; j < v; j++) {
        const angle = (j * TAU) / v
        const s = cos(angle) * width * r(0.85, 1.08)
        const height = width * sin(angle) * r(0.43, 0.74)
        const d = t * length
        xyz.push(d * cos(theta) - s * sin(theta), y + height - down + bend, d * sin(theta) + s * cos(theta))
        const c = shadeY * (0.72 + 0.27 * sin(angle))
        rgb.push(c * 0.83, c * 0.91, c)
        if (i === u) continue
        const k = base + i * v + j,
          b = base + i * v + ((j + 1) % v)
        tri.push(k, k + v, b, b, k + v, b + v)
      }
    }
  }
  for (let i = 0; i < branches.length; i++) {
    if (i % 3 === 0) continue
    const branch = branches[i],
      { y, length } = branch
    const thick = Math.min(0.029, 0.006 + length * r(0.112, 0.193))
    drift(branch, 0.05, r(0.86, 1), thick, 0.009, 0)
    if (i % 5 === 1 && y < 0.9)
      drift(branch, 0.44, r(0.71, 0.93), thick * 0.71, r(0.006, 0.016), r(-0.32, 0.32))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(tri)
  g.computeVertexNormals()
  // Round the silhouettes where snow curls over the edge of each limb.
  const normal = g.attributes.normal
  for (let i = 0; i < normal.count; i++) {
    const n = new T.Vector3().fromBufferAttribute(normal, i)
    n.y += 0.31
    n.normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  return g
}
export function nearbySnow(scene, limbs) {
  const groups = Array.from({ length: 4 }, (_, i) => {
    const mesh = new T.InstancedMesh(
      buildCrown(i, limbs[i]),
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
      96,
    )
    mesh.material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <project_vertex>',
        `
        float d=distance(cameraPosition,instanceMatrix[3].xyz);
        transformed.xz*=1.-smoothstep(31.,56.,d);
        #include <project_vertex>`,
      )
    }
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.count = 0
    scene.add(mesh)
    return mesh
  })
  const trees = [],
    dummy = new T.Object3D()
  return {
    add(row, k) {
      const [x, y, z, w, h, d, a, lean] = row
      dummy.position.set(x, y, z)
      dummy.scale.set(w, h, d)
      dummy.rotation.set(lean, a, lean * 0.5, 'YXZ')
      dummy.updateMatrix()
      trees.push({ x, z, k, mat: dummy.matrix.clone() })
    },
    update(pos) {
      for (const b of groups) b.count = 0
      for (const t of trees) {
        const dist2 = (t.x - pos.x) ** 2 + (t.z - pos.z) ** 2
        if (dist2 > 57 ** 2) continue
        const mesh = groups[t.k]
        if (mesh.count >= 96) continue
        mesh.setMatrixAt(mesh.count++, t.mat)
      }
      for (const b of groups) b.instanceMatrix.needsUpdate = true
    },
  }
}
