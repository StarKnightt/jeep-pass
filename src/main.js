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
const progress = (p, text) => window.__load?.(p, text)
T.DefaultLoadingManager.onProgress = (_url, done, total) => progress(0.1 + (done / total) * 0.55, 'loading textures')
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
})
progress(0.1, 'loading textures')
await loadMaps()
progress(0.66, 'shaping the pass')
land(scene)
await alps(scene)
progress(0.78, 'growing the forest')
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
progress(0.88, 'warming up the engine')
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
// Mouse look: click to lock the pointer, move to look around, Esc to release.
let lookYaw = 0,
  lookPitch = 0,
  lastLook = 0
const canvas = renderer.domElement
const fine = !matchMedia('(pointer:coarse)').matches
if (fine) {
  canvas.style.cursor = 'pointer'
  canvas.addEventListener('click', () => {
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {})
  })
  document.addEventListener('pointerlockchange', () => {
    canvas.style.cursor = document.pointerLockElement === canvas ? 'none' : 'pointer'
  })
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return
    lookYaw -= e.movementX * 0.0025
    lookPitch = Math.max(-0.35, Math.min(0.55, lookPitch - e.movementY * 0.002))
    lastLook = performance.now()
  })
}
const up = new T.Vector3(0, 1, 0),
  pivot = new T.Vector3(),
  arm = new T.Vector3(),
  side = new T.Vector3()
function look(view) {
  if (fixed || (Math.abs(lookYaw) < 1e-4 && Math.abs(lookPitch) < 1e-4)) return
  if (view === views.hood) {
    camera.rotateOnWorldAxis(up, lookYaw)
    camera.rotateX(lookPitch)
    return
  }
  pivot.copy(rig.body.position).y += 1.3
  arm.copy(camera.position).sub(pivot).applyAxisAngle(up, lookYaw)
  side.crossVectors(arm, up).normalize()
  arm.applyAxisAngle(side, lookPitch)
  if (arm.y < 0.4) arm.y = 0.4
  camera.position.copy(pivot).add(arm)
  camera.lookAt(pivot)
}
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
  look(view)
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
  if (performance.now() - lastLook > 2500) {
    const k = Math.exp(-dt * 2.5)
    lookYaw *= k
    lookPitch *= k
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
window.drive = { rig, renderer, scene, camera, snap, views, draw, cuts, take: director(rig, puffs, draw), look: (y = 0, p = 0) => ((lookYaw = y), (lookPitch = p), (lastLook = performance.now())) }
if (!fixed) draw(views.chase)
renderer.setAnimationLoop(animate)
progress(0.96, 'starting the engine')
requestAnimationFrame(() => requestAnimationFrame(() => window.__loaded?.()))
