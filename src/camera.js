import * as T from 'three'
import { road } from './route.js'
import { lerp } from './core.js'
export const views = {
  hero: [1330, 6.95, 1.52, 4.27, -0.98, 1.51, 0, 34],
  wide: [720, -21, 9.6, 14, -2, 1.65, 0, 39],
  chase: [286, -12.55, 4.22, -1.71, 0.55, 0.97, 0, 49],
  hood: [505],
  front: [235, 6.95, 1.33, 4.17, -0.69, 1.21, 0, 35],
  trailer: [941, -10.58, 2.13, -4.35, -3.91, 1.11, 0, 39],
}
export function frame(camera, rig, view) {
  if (view.length === 1) {
    camera.position.copy(rig.body.localToWorld(new T.Vector3(0.454, 1.751, -0.249)))
    const target = rig.body.localToWorld(new T.Vector3(11, 1.872, -0.25))
    camera.lookAt(target)
    camera.rotateZ(rig.body.rotation.x * 0.46)
    camera.fov = 64
  } else {
    const [, u, h, v, tx, ty, tz, fov] = view
    const a = rig.a
    const local = (x, y, z) =>
      new T.Vector3(
        rig.x + x * Math.cos(a) - z * Math.sin(a),
        rig.body.position.y + y + x * 0.076,
        rig.z + x * Math.sin(a) + z * Math.cos(a),
      )
    camera.position.copy(local(u, h, v))
    camera.lookAt(local(tx, ty, tz))
    camera.fov = fov
  }
  camera.updateProjectionMatrix()
}
