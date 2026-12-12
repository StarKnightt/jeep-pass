import * as T from 'three'
import { rigs, loadMaps, land, alps, atmosphere } from './land.js'
import { road, project } from './route.js'
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(46, innerWidth / innerHeight, 0.08, 16000)
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.75
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
document.body.appendChild(renderer.domElement)
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
})
await loadMaps()
land(scene)
await alps(scene)
const follow = atmosphere(scene, renderer)
import { forest, rockfall, rails } from './forest.js'
const drifts = forest(scene)
rockfall(scene)
rails(scene)
import { vehicles } from './models.js'
import { Convoy, controls } from './motion.js'
import { audio } from './audio.js'
import { effects } from './effects.js'
import { frame, views } from './camera.js'
import { installWorldTaste } from './world-taste-hook.js'
const probe = new T.PMREMGenerator(renderer)
const origin = road(182)
follow(new T.Vector3(origin.x, origin.y, origin.z))
const reflection = probe.fromScene(scene, 0, 0.16, 15000, {
  size: 256,
  position: new T.Vector3(origin.x, origin.y + 1.54, origin.z),
})
probe.dispose()
// Unblurred radiance for the high-gloss windows and vehicle clearcoat.
const mirror = new T.WebGLCubeRenderTarget(512, {
  type: T.HalfFloatType,
  generateMipmaps: true,
  minFilter: T.LinearMipmapLinearFilter,
})
const cube = new T.CubeCamera(0.16, 15000, mirror)
cube.position.set(origin.x, origin.y + 1.55, origin.z)
cube.update(renderer, scene)
const rig = new Convoy(vehicles(scene, reflection.texture, mirror.texture)),
  puffs = effects(scene, rig),
  sound = audio()
let fixed = null,
  hood = false,
  scale = 1,
  last = 0,
  accum = 0,
  slow = false
const input = controls(rig, sound, () => {
  fixed = null
  hood = !hood
})
function draw(view, dt = 0) {
  rigs[0].set(rig.x, rig.z, Math.cos(rig.a), Math.sin(rig.a))
  rigs[1].set(rig.van.position.x, rig.van.position.z, Math.cos(rig.heading), Math.sin(rig.heading))
  puffs(dt)
  frame(camera, rig, view)
  if (view === views.chase && !fixed) {
    // Keep the chase eye on the ploughed side of rails at the tight bends.
    const eye = camera.position
    const q = project(eye.x, eye.z, rig.s + view[1])
    const excess = Math.max(0, Math.abs(q.r) - 2.7)
    if (excess > 0) {
      const sign = Math.sign(q.r)
      const target = camera.getWorldDirection(new T.Vector3()).multiplyScalar(13.9).add(eye)
      eye.x += Math.sin(q.a) * sign * excess
      eye.z -= Math.cos(q.a) * sign * excess
      camera.lookAt(target)
    }
  }
  drifts(camera.position)
  follow(rig.body.position)
  renderer.render(scene, camera)
}
function snap(v) {
  fixed = v
  rig.reset(v[0])
  puffs(0, true)
  draw(v)
}
function animate(now) {
  const dt = Math.min(0.066, (now - last) * 0.001) * scale
  last = now
  const [pedal, steer] = input()
  if (pedal || steer) fixed = null
  if (fixed && !slow) return
  accum += dt
  while (accum >= 1 / 120) {
    rig.step(1 / 120, slow ? 0.62 : pedal, steer, slow)
    accum -= 1 / 120
  }
  sound.update(rig)
  draw(fixed || (hood ? views.hood : views.chase), dt)
}
installWorldTaste({
  cameras: views,
  setView: snap,
  setTimeScale(s) {
    scale = s
    slow = s < 1
    if (slow) {
      rig.reset(views.trailer[0], 8)
      fixed = views.trailer
    }
  },
})
import { director, cuts } from './tour.js'
window.drive = { rig, renderer, scene, camera, snap, views, draw, cuts, take: director(rig, puffs, draw) }
if (!fixed) draw(views.chase)
renderer.setAnimationLoop(animate)
