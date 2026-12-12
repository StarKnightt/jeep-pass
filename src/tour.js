import { views } from './camera.js'
import { lerp, smoothstep } from './core.js'

// Time, station on the road, initial speed, camera dolly endpoints and motor mix.
export const cuts = [
  [8, 1330, 6.1, views.hero, [0, 8.4, 1.96, 3.38, -1, 1.98, 0, 36], 0.79],
  [8, 251, 10.8, views.chase, [0, -12.28, 3.04, -2.34, -1, 1.33, 0, 45], 0.72],
  [6, 458, 9.8, [0], [0], 0.93],
  [8, 690, 7.4, [0, -15, 6.1, 6, -2, 1.42, 0, 42], [0, -20, 10, 9, -2, 1.83, 0, 44], 0.47],
  [7, 196, 8.2, [0, 5.9, 1.19, 2.78, -0.3, 1.08, 0, 37], [0, 7.48, 1.68, 4.15, -1.3, 1.32, 0, 34], 0.87],
  [7, 925, 8.6, views.trailer, [0, -11.75, 2.93, -2.41, -2.88, 1.24, 0, 41], 0.64],
  [6, 1064, 7.3, [0], [0], 0.93],
  [7, 1208, 8.3, [0, 8.9, 2.32, 3.13, -1.5, 1.54, 0, 35], [0, 6.7, 1.03, 3.06, -0.4, 1.07, 0, 35], 0.8],
  [
    8,
    1622,
    8.6,
    [0, -10.74, 2.64, -2.9, -2, 0.89, 0, 44],
    [0, -28.54, 11.29, -4.41, 1.06, 2.21, 0, 45],
    0.55,
  ],
]
export function director(rig, puffs, draw) {
  let cut = -1,
    frame = 0,
    params
  return (id, localFrame, render = true) => {
    if (cut !== id || localFrame < frame) {
      cut = id
      params = cuts[id]
      frame = 0
      rig.reset(params[1], params[2])
      puffs(0, true)
    }
    const [duration, , speed, a, b, distance] = params
    while (frame <= localFrame) {
      const t = frame / 60
      const load = 0.235 + 0.13 * Math.sin(t * 1.58 + 0.77 * id) + 0.06 * Math.cos(3 * t)
      for (let j = 0; j < 2; j++) rig.step(1 / 120, load, 0, true)
      frame++
      if (frame <= localFrame || !render) puffs(1 / 60)
    }
    const t = localFrame / 60 / duration,
      k = lerp(t, smoothstep(0, 1, t), 0.55)
    const view = a.map((v, i) => lerp(v, b[i], k))
    if (render) draw(view, 1 / 60)
    return [rig.speed, rig.throttle, distance]
  }
}
