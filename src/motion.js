import * as T from 'three'
import { angle, project, road, snow, length } from './route.js'
import { clamp, lerp, smoothstep } from './core.js'
const { sin, cos, abs, atan2, hypot } = Math
const point = (x, z, a, u, v = 0) => ({ x: x + u * cos(a) - v * sin(a), z: z + u * sin(a) + v * cos(a) })
const contact = (x, z, hint) => {
  const q = project(x, z, hint)
  return snow(q.s, q.r)
}
class Spring {
  constructor() {
    this.v = 0
    this.x = 0
  }
  update(target, dt, w, damp = 0.57) {
    if (!dt) {
      this.v = 0
      return (this.x = target)
    }
    this.v += ((target - this.x) * w * w - this.v * 2 * w * damp) * dt
    this.x += this.v * dt
    return this.x
  }
}
export class Convoy {
  constructor(meshes) {
    Object.assign(this, meshes)
    this.suspension = Array.from({ length: 6 }, () => new Spring())
    this.contacts = []
    this.reset()
  }
  reset(s = 70, speed = 0, r = 0) {
    const p = road(s, r),
      t = road(s - 5, r)
    Object.assign(this, {
      s,
      r,
      x: p.x,
      z: p.z,
      a: p.a,
      speed,
      steer: 0,
      spin: 0,
      acc: 0,
      turn: 0,
      throttle: 0,
    })
    this.axle = t
    this.pose(0)
  }
  // Bicycle model integrated in short, fixed steps. Trailer axle resists
  // lateral slip. Its rolling direction follows the hitch, even in reverse.
  step(dt, pedal, steer, auto = false) {
    const v = this.speed,
      braking = pedal * v < -0.05
    this.throttle = Math.max(0, Math.sign(v || 1) * pedal)
    const force = braking ? 10 : pedal > 0 ? 5.6 : 3.45
    const drag = 0.014 * v * abs(v) + 0.26 * Math.sign(v)
    this.speed = clamp(v + (force * pedal - drag) * dt, -5.6, 19)
    if (!pedal && abs(this.speed) < 0.035) this.speed = 0
    const oldA = this.a
    if (auto) {
      this.s = clamp(this.s + dt * this.speed, 9, length - 5)
      const p = road(this.s, 0.14 * sin(this.s * 0.076))
      this.x = p.x
      this.z = p.z
      this.a = p.a
      this.steer = Math.atan2(2.3 * angle(road(this.s + 2).a - road(this.s - 2).a), 4)
    } else {
      const lim = 0.57 / (1 + 0.009 * v * v)
      this.steer = lerp(this.steer, steer * lim, 1 - Math.exp(-dt * (steer ? 6.5 : 9)))
      const slip = Math.atan(0.5 * Math.tan(this.steer))
      this.a += (this.speed * cos(slip) * Math.tan(this.steer) * dt) / 2.3
      this.x += cos(this.a + slip) * this.speed * dt
      this.z += sin(this.a + slip) * this.speed * dt
      const q = project(this.x, this.z, this.s)
      this.s = clamp(q.s, 9, length - 5)
      this.r = clamp(q.r, -2.32, 2.32)
      if (this.r !== q.r || this.s !== q.s) {
        const p = road(this.s, this.r)
        this.x = p.x
        this.z = p.z
        this.a = p.a + angle(this.a - p.a) * Math.exp(-dt * 11)
        this.speed *= Math.exp(-dt * 3)
        if (this.s !== q.s) this.speed = 0
      }
    }
    this.acc = lerp(this.acc, clamp((this.speed - v) / dt, -11, 6), 0.08)
    this.turn = lerp(this.turn, (this.speed * angle(this.a - oldA)) / dt, 0.13)
    this.spin -= (dt * this.speed) / 0.409
    this.red.emissiveIntensity = braking ? 2.65 : 0.47
    this.pose(dt)
  }
  pose(dt) {
    const { x, z, a, body, van, axle, s, speed, wheels, contacts: c } = this
    const spring = (i, y, w) => this.suspension[i].update(y, dt, w)
    const wheel = (i, origin, heading, ax, side, hint) => {
      const w = wheels[i],
        v = i < 4 ? 0.837 : 0.993
      const at = point(origin.x, origin.z, heading, ax, side * v)
      const y = contact(at.x, at.z, hint)
      w.position.set(at.x, y + 0.369, at.z)
      w.rotation.set(0, -heading - (i < 2 ? this.steer : 0), this.spin, 'YXZ')
      c[i] = { ...at, y, a: heading }
      return y
    }
    const fl = wheel(0, this, a, 1.15, -1, s),
      fr = wheel(1, this, a, 1.15, 1, s)
    const bl = wheel(2, this, a, -1.15, -1, s),
      br = wheel(3, this, a, -1.15, 1, s)
    const pitch = spring(1, (fl + fr - bl - br) / 4.6 + this.acc * 0.003, 12)
    const roll = spring(2, (fl + bl - fr - br) / 3.35 - this.turn * 0.004, 14)
    body.position.set(x, spring(0, (fl + fr + bl + br) * 0.25 - 0.029, 16), z)
    body.rotation.set(roll, -a, pitch, 'YZX')
    const hitch = body.localToWorld(new T.Vector3(-2.252, 0.489, 0))
    let ha = atan2(hitch.z - axle.z, hitch.x - axle.x)
    ha = a + clamp(angle(ha - a), -0.93, 0.93)
    const p = point(hitch.x, hitch.z, ha, -2.87)
    Object.assign(axle, p, { a: ha })
    const l = wheel(4, p, ha, 0, -1, s - 5),
      r = wheel(5, p, ha, 0, 1, s - 5)
    const y = spring(3, (l + r) * 0.5 - 0.03, 14)
    const tilt = Math.asin(clamp((hitch.y - y - 0.506) / 2.87, -0.4, 0.4))
    van.rotation.set(spring(4, (l - r) / 1.986 - this.turn * 0.002, 11), -ha, tilt, 'YZX')
    van.position.copy(hitch).sub(new T.Vector3(2.77, 0.506, 0).applyQuaternion(van.quaternion))
    this.heading = ha
  }
}
export function controls(convoy, sound, cycle) {
  const down = new Set()
  const key = (code, pressed) => {
    if (pressed) down.add(code)
    else down.delete(code)
  }
  addEventListener('keydown', (e) => {
    if (e.repeat) return
    sound.start()
    key(e.code, true)
    if (e.code === 'KeyC') cycle()
    if (e.code === 'KeyR') convoy.reset()
    if (e.code === 'KeyM') sound.mute()
  })
  addEventListener('keyup', (e) => key(e.code, false))
  addEventListener('blur', () => down.clear())
  if (matchMedia('(pointer:coarse)').matches && new URLSearchParams(location.search).get('hud') !== '0') {
    for (const [label, code, x] of [
      ['◀', 'KeyA', 5],
      ['▶', 'KeyD', 22],
      ['C', 'KeyC', 47],
      ['▼', 'KeyS', 66],
      ['▲', 'KeyW', 83],
    ]) {
      const b = document.createElement('button')
      b.textContent = label
      b.style.cssText =
        'position:fixed;bottom:max(5vh,env(safe-area-inset-bottom));left:' +
        x +
        '%;width:13vw;height:60px;touch-action:none;border:1px solid #fff6;border-radius:14px;background:#14233888;color:white;font-size:22px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent'
      b.oncontextmenu = (e) => e.preventDefault()
      b.onpointerdown = (e) => {
        e.preventDefault()
        b.setPointerCapture(e.pointerId)
        sound.start()
        if (code === 'KeyC') cycle()
        else key(code, true)
      }
      b.onlostpointercapture = () => key(code, false)
      document.body.appendChild(b)
    }
    addEventListener('contextmenu', (e) => e.preventDefault())
    document.addEventListener('selectstart', (e) => e.preventDefault())
  }
  const held = (...keys) => Number(keys.some((k) => down.has(k)))
  return () => [
    held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
    held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
  ]
}
