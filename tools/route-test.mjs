import assert from 'node:assert/strict'
import * as T from 'three'
import { road, ground, length } from '../src/route.js'
import { Convoy } from '../src/motion.js'

const group = () => new T.Group()
const rig = new Convoy({ body: group(), van: group(), wheels: Array.from({ length: 6 }, group), red: {} })
let hitch = 0,
  swing = 0,
  pitch = 0
for (let s = 9; s < length - 5; s += 0.5) {
  for (const r of [-2.5, 0, 2.5]) {
    const p = road(s, r)
    assert(ground(p.x, p.z) < p.y, 'Terrain through road at ' + s + ' m, offset ' + r)
  }
}
rig.reset(10, 10)
for (let i = 0; i < 28000 && rig.s < length - 5; i++) {
  rig.step(1 / 120, 0.31, 0, true)
  const ball = rig.body.localToWorld(new T.Vector3(-2.252, 0.489, 0))
  const coupler = rig.van.localToWorld(new T.Vector3(2.77, 0.506, 0))
  hitch = Math.max(hitch, ball.distanceTo(coupler))
  swing = Math.max(swing, Math.abs(rig.a - rig.heading))
  pitch = Math.max(pitch, Math.abs(rig.body.rotation.z))
}
assert(hitch < 1e-6 && swing > 0.15 && pitch > 0.04 && rig.s >= length - 5)
console.log({ length, rise: road(length).y - road(0).y, hitch, swing, pitch })
