import { Motor } from './audio.js'
class Engine extends AudioWorkletProcessor {
  constructor() {
    super()
    this.motor = new Motor()
    this.state = [0, 0, false]
    this.port.onmessage = (e) => (this.state = e.data)
  }
  process(_, out) {
    const [v, t, mute] = this.state
    const buffer = out[0][0]
    for (let i = 0; i < buffer.length; i++) buffer[i] = mute ? 0 : this.motor.sample(sampleRate, v, t)
    return true
  }
}
registerProcessor('motor', Engine)
