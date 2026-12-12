// Same procedural motor for the AudioWorklet and the fixed-step film mix.
export class Motor {
  phase = 0
  hz = 14
  low = 0
  wind = 0
  seed = 8214
  last = 0
  sample(rate, speed, load, distance = 1) {
    const v = Math.abs(speed)
    const hz = 14 + load * 8 + v * (v < 6 ? 5.1 : v < 12 ? 3.25 : 2.35)
    this.hz += ((hz - this.hz) * 9) / rate
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) | 0
    const n = this.seed / 2147483648
    this.low += 0.036 * (n - this.low)
    this.wind += 0.009 * (n - this.wind)
    this.phase += (this.hz / rate) * 6.283185
    const a = this.phase + 0.027 * this.low
    const voice =
      Math.sin(a * 3) +
      0.44 * Math.sin(a * 6) +
      0.27 * Math.sin(a * 9) +
      0.18 * Math.sin(a * 1.5) +
      0.2 * Math.sin(a * 4.5)
    const motor = Math.tanh((0.65 + load * 0.36) * voice + this.low) * (0.115 + 0.091 * load)
    const road = (this.low * 0.28 + n * 0.021) * Math.min(1, v / 10)
    this.last += (motor * distance + road + 0.25 * this.wind - this.last) * 0.52
    return this.last
  }
}
export function audio() {
  let node,
    ctx,
    muted = false
  return {
    async start() {
      if (ctx) return ctx.resume()
      ctx = new AudioContext()
      await ctx.audioWorklet.addModule((await import('./engine-worklet.js?worker&url')).default)
      node = new AudioWorkletNode(ctx, 'motor')
      node.connect(ctx.destination)
    },
    mute() {
      muted = !muted
    },
    update(rig) {
      node?.port.postMessage([rig.speed, rig.throttle, muted])
    },
  }
}
