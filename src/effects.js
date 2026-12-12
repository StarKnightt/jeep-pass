import * as T from 'three'
import { Rng } from './core.js'
function stamp(cloud) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d'),
    rng = new Rng(101)
  for (let i = 0; i < (cloud ? 60 : 1); i++) {
    const x = 64 + (cloud ? rng.range(-26, 26) : 0),
      y = 64 + (cloud ? rng.range(-26, 26) : 0)
    const f = g.createRadialGradient(x, y, 1, x, y, cloud ? rng.range(8, 38) : 64)
    const col = cloud ? '255,255,255' : '17,25,42'
    f.addColorStop(0, 'rgba(' + col + ',' + (cloud ? 0.22 : 1) + ')')
    f.addColorStop(0.46, 'rgba(' + col + ',' + (cloud ? 0.08 : 0.65) + ')')
    f.addColorStop(1, 'rgba(' + col + ',0)')
    g.fillStyle = f
    g.fillRect(0, 0, 128, 128)
  }
  return new T.CanvasTexture(c)
}
export function effects(scene, rig) {
  const rng = new Rng(917)
  const N = 350,
    geo = new T.BufferGeometry(),
    arr = new Float32Array(N * 3),
    data = new Float32Array(N * 3)
  geo.setAttribute('position', new T.BufferAttribute(arr, 3))
  geo.setAttribute('sizeAlpha', new T.BufferAttribute(data, 3))
  const smoke = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { sprite: { value: stamp(true) }, scale: { value: innerHeight } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec3 sizeAlpha; uniform float scale; varying vec2 strength;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      strength=sizeAlpha.yz;
      gl_PointSize=max(1.,sizeAlpha.x*scale*projectionMatrix[1][1]/max(.1,-2.*p.z));
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `uniform sampler2D sprite;varying vec2 strength;
    void main(){
      vec4 t=texture2D(sprite,gl_PointCoord);
      gl_FragColor=vec4(mix(vec3(.73,.82,.96),vec3(1.,.88,.76),strength.y),t.a*strength.x);
    }`,
    }),
  )
  smoke.frustumCulled = false
  scene.add(smoke)
  const particles = Array.from({ length: N }, () => ({ age: 10, life: 1 }))
  let head = 0
  function spawn(x, y, z, vx, vy, vz, life, radius, opacity, exhaust = false) {
    Object.assign(particles[head], { age: 0, x, y, z, vx, vy, vz, life, radius, opacity, exhaust })
    head = (head + 1) % N
  }
  let carry = 0,
    gas = 0
  return function update(dt, reset = false) {
    if (reset) {
      particles.forEach((p) => (p.age = 10))
      data.fill(0)
      head = 0
      gas = carry = 0
    }
    const { contacts, body, van, speed, a } = rig,
      v = Math.abs(speed)
    carry += v * dt * 4.4
    while (carry >= 1) {
      carry--
      for (const [i, p] of contacts.entries()) {
        const k = rng.range(0.12, 0.48) * speed,
          j = rng.range(-0.55, 1.52) * (i % 2 ? 1 : -1)
        spawn(
          p.x,
          p.y + 0.08,
          p.z,
          -k * Math.cos(p.a) - j * Math.sin(p.a),
          rng.range(0.38, 1.73),
          -k * Math.sin(p.a) + j * Math.cos(p.a),
          rng.range(0.28, 0.71),
          rng.range(0.23, 0.98),
          rng.range(0.16, 0.56) * Math.min(1, v * 0.13),
        )
      }
    }
    gas += dt * 34
    while (gas >= 1) {
      gas--
      const tip = body.localToWorld(new T.Vector3(-2.15, 0.392, -0.52))
      spawn(
        tip.x,
        tip.y,
        tip.z,
        -1.56 * Math.cos(a),
        rng.range(0.15, 0.67),
        -1.56 * Math.sin(a) + rng.range(-0.45, 0.52),
        rng.range(0.64, 1.43),
        rng.range(0.51, 1.03),
        0.23,
        true,
      )
    }
    for (let i = 0; i < N; i++) {
      const p = particles[i],
        j = i * 3
      p.age += dt
      if (p.age >= p.life) {
        data[j + 1] = 0
        continue
      }
      const t = p.age / p.life
      arr[j] = p.x + p.vx * p.age
      arr[j + 1] = p.y + p.vy * p.age - (p.exhaust ? 0 : 0.85) * p.age * p.age
      arr[j + 2] = p.z + p.vz * p.age
      data[j] = p.radius * (0.24 + t * 1.75)
      data[j + 1] = p.opacity * (1 - t) ** 1.75
      data[j + 2] = p.exhaust ? 0.41 : 0.16
    }
    smoke.material.uniforms.scale.value = innerHeight * Math.min(devicePixelRatio, 2)
    geo.attributes.position.needsUpdate = geo.attributes.sizeAlpha.needsUpdate = true
  }
}
