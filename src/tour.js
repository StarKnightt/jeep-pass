import { views } from './camera.js'
import { road } from './route.js'
import { lerp, smoothstep } from './core.js'

// Film-only module: the shot list and the fixed-step director behind window.drive.take().
// The game itself never reads it. Stations climb with the film: the jeep never goes back down the pass.
const { sin, cos } = Math
const ease = (t) => smoothstep(0, 1, t)
// World point on the road at station s, lateral r (right positive), h above the snow.
const R = (s, r = 0, h = 0) => {
  const p = road(s, r)
  return [p.x, p.y + h, p.z]
}
// Point in the jeep's frame (forward u, up h, right v), same transform as camera.frame().
const J = (rig, u = 0, h = 0, v = 0) => [
  rig.x + u * cos(rig.a) - v * sin(rig.a),
  rig.body.position.y + h + u * 0.076,
  rig.z + u * sin(rig.a) + v * cos(rig.a),
]
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
// Glued rig-relative path through [k, u, h, v, tx, ty, tz, fov] keys: two keys ease, more keys
// follow a Catmull-Rom spline so the camera never stalls on a middle key.
function glued3(keys) {
  return (k) => {
    const n = keys.length
    let i = 0
    while (i < n - 2 && k > keys[i + 1][0]) i++
    const t = Math.min(1, Math.max(0, (k - keys[i][0]) / (keys[i + 1][0] - keys[i][0])))
    const p1 = keys[i].slice(1),
      p2 = keys[i + 1].slice(1)
    if (n === 2) return [0, ...p1.map((v, j) => lerp(v, p2[j], lerp(t, ease(t), 0.55)))]
    const p0 = keys[Math.max(i - 1, 0)].slice(1),
      p3 = keys[Math.min(i + 2, n - 1)].slice(1)
    return [
      0,
      ...p1.map((v, j) => {
        const t2 = t * t,
          t3 = t2 * t
        return 0.5 * (2 * v + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * v + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * v - 3 * p2[j] + p3[j]) * t3)
      }),
    ]
  }
}
// World-anchored camera: position and aim in world space, converted to the jeep's frame each step.
function toLocal(rig, { p, l, fov }) {
  const f = (w) => {
    const dx = w[0] - rig.x,
      dz = w[2] - rig.z,
      u = dx * cos(rig.a) + dz * sin(rig.a)
    return [u, w[1] - rig.body.position.y - u * 0.076, -dx * sin(rig.a) + dz * cos(rig.a)]
  }
  return [0, ...f(p), ...f(l), fov]
}

// Shots, in film order. dur seconds, s start station, v start speed m/s, load base pedal,
// cam(k, rig, t) returns a glued local view array or a world {p, l, fov}, mix = motor level.
// Every shot is a different camera idea at a different place, and the stations only climb.
export const cuts = [
  {
    // 0 hero: front three-quarter on the sunlit side, orbiting round to the rear as the pair climbs
    name: 'hero',
    dur: 6.5,
    s: 150,
    v: 9,
    mix: 0.79,
    cam: glued3([
      [0, 9, 2, 5.4, -1.4, 1.1, 0.2, 32],
      [0.5, 2.5, 2.1, 7.4, -2, 1.1, 0, 31],
      [1, -9.5, 2.5, 5.8, -1.5, 1, 0, 33],
    ]),
  },
  {
    // 1 chase: low behind the trailer, swinging up and across
    name: 'chase',
    dur: 6.5,
    s: 250,
    v: 10,
    mix: 0.72,
    cam: glued3([
      [0, -14.5, 1.1, -3.6, -1, 1.2, 0, 40],
      [1, -9.5, 3.6, 3.2, -2, 1.1, 0, 46],
    ]),
  },
  {
    // 2 hood: through the first hairpin
    name: 'hood',
    dur: 6,
    s: 340,
    v: 8.5,
    mix: 0.93,
    cam: () => views.hood,
  },
  {
    // 3 wide: a drone drops from high over the valley, switchbacks and peaks above, onto the jeep
    name: 'wide',
    dur: 8.5,
    s: 545,
    v: 9,
    mix: 0.47,
    cam: (k, rig) => ({
      p: mix3([-10, 150, 125], [-28, 62, -14], ease(k)),
      l: mix3([-40, 70, -230], J(rig, 0, 1, 0), ease(Math.min(1, k * 1.25))),
      fov: lerp(58, 34, ease(k)),
    }),
  },
  {
    // 4 trailer swing: high over the inside of the second hairpin, looking down on the camper's arc
    name: 'hairpin',
    dur: 7,
    s: 718,
    v: 8,
    mix: 0.87,
    cam: (k, rig) => ({
      p: R(742, 5 - 2 * k, 11 + 2 * k),
      l: J(rig, -2.5, 0.8, 0),
      fov: lerp(36, 42, k),
    }),
  },
  {
    // 5 snow kick: wheel level beside the front axle at speed, spray trailing back to the camper
    name: 'spray',
    dur: 6,
    s: 880,
    v: 16,
    load: 0.8,
    mix: 0.8,
    cam: glued3([
      [0, 3.2, 0.42, -2.7, -2.5, 0.6, 0, 52],
      [1, 2.4, 0.5, -3.1, -2.5, 0.6, 0, 52],
    ]),
  },
  {
    // 6 high front drone looking back down the pass
    name: 'drone',
    dur: 6,
    s: 1470,
    v: 8.5,
    mix: 0.55,
    cam: glued3([
      [0, 15, 8, 3.5, -2, 0.8, 0, 44],
      [1, 9, 4.2, -5.5, -2, 0.9, 0, 44],
    ]),
  },
  {
    // 7 telephoto from the road, the pair rolling toward the lens in a snow canyon
    name: 'approach',
    dur: 5.5,
    s: 1585,
    v: 9,
    mix: 0.64,
    cam: (k, rig) => ({ p: R(1647, -1.3, 0.9), l: J(rig, -1.2, 1.15, 0), fov: lerp(14, 22, ease(k)) }),
  },
  {
    // 8 bumper: ground-level grille, headlights and sky
    name: 'bumper',
    dur: 5.5,
    s: 1705,
    v: 9,
    mix: 0.8,
    cam: glued3([
      [0, 3.9, 0.55, -1.4, 0, 0.95, 0, 48],
      [1, 5, 0.9, -1.9, 0, 1, 0, 44],
    ]),
  },
  {
    // 9 finale: wide from the crest, the jeep tops the pass toward the lens
    name: 'summit',
    dur: 7,
    s: 2098,
    v: 7.5,
    mix: 0.55,
    cam: (k, rig) => ({
      p: R(2166, -7, 13 + 6 * k),
      l: mix3(J(rig, 0, 1.5, 0), R(2110, 0, 6), 0.2),
      fov: lerp(52, 44, ease(k)),
    }),
  },
]

export function director(rig, puffs, draw) {
  let cut = -1,
    frame = 0,
    shot
  return (id, localFrame, render = true) => {
    if (cut !== id || localFrame < frame) {
      cut = id
      shot = cuts[id]
      frame = 0
      rig.reset(shot.s, shot.v)
      puffs(0, true)
    }
    while (frame <= localFrame) {
      const t = frame / 60
      const load = (shot.load ?? 0.235) + 0.13 * Math.sin(t * 1.58 + 0.77 * id) + 0.06 * Math.cos(3 * t)
      for (let j = 0; j < 2; j++) rig.step(1 / 120, load, 0, true)
      frame++
      if (frame <= localFrame || !render) puffs(1 / 60)
    }
    if (render) {
      const view = shot.cam(localFrame / 60 / shot.dur, rig, localFrame / 60)
      draw(Array.isArray(view) ? view : toLocal(rig, view), 1 / 60)
    }
    return [rig.speed, rig.throttle, shot.mix]
  }
}
