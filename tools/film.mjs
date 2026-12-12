import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import ffprobe from '@ffprobe-installer/ffprobe'
import { browserPage } from './browser.mjs'
import { Motor } from '../src/audio.js'
import { cuts } from '../src/tour.js'

const fps = 60,
  sampleRate = 48000
const demo = process.argv.includes('--test')
const seconds = demo ? 2 : cuts.reduce((sum, c) => sum + c[0], 0)
const dir = '.study/encode',
  output = demo ? dir + '/test.mp4' : 'media/Jeep-Pass.mp4'
fs.mkdirSync(dir, { recursive: true })
fs.mkdirSync('media', { recursive: true })
const { browser, page, errors } = await browserPage('cam=hero')
const telemetry = []
const fd = fs.openSync(dir + '/tour.h264', 'w')
try {
  await page.waitForFunction(() => !!window.drive)
  await page.evaluate(async (fps) => {
    drive.renderer.setAnimationLoop(null)
    const format = {
      codec: 'avc1.64002a',
      width: 1920,
      height: 1080,
      framerate: fps,
      bitrate: 10800000,
      bitrateMode: 'constant',
      latencyMode: 'realtime',
      avc: { format: 'annexb' },
    }
    const config = { ...format, hardwareAcceleration: 'prefer-hardware' }
    window.bytes = []
    window.encoder = new VideoEncoder({
      output: (chunk) => {
        const data = new Uint8Array(chunk.byteLength)
        chunk.copyTo(data)
        bytes.push(data)
      },
      error: (e) => {
        window.failure = e.message
        console.error(e.message)
      },
    })
    encoder.configure((await VideoEncoder.isConfigSupported(config)).supported ? config : format)
  }, fps)
  let total = 0
  for (const [id, shot] of cuts.entries()) {
    const frames = (demo ? seconds : shot[0]) * fps
    for (let from = 0; from < frames; from += 60) {
      const batch = await page.evaluate(
        async ({ id, from, fps, total }) => {
          const audio = []
          for (let i = from; i < from + 60; i++) {
            if (window.failure) throw Error(window.failure)
            audio.push(drive.take(id, i))
            const v = new VideoFrame(drive.renderer.domElement, {
              timestamp: Math.round(((total + i - from) * 1e6) / fps),
              duration: Math.round(1e6 / fps),
            })
            encoder.encode(v, { keyFrame: i % 60 === 0 })
            v.close()
            if (encoder.encodeQueueSize > 5)
              await new Promise((r) => encoder.addEventListener('dequeue', r, { once: true }))
          }
          await encoder.flush()
          const n = bytes.length
          const base64 = await new Promise((resolve) => {
            const reader = new FileReader()
            reader.onloadend = () => resolve(reader.result.split(',')[1])
            reader.readAsDataURL(new Blob(bytes))
          })
          bytes.length = 0
          return { base64, audio, n }
        },
        { id, from, fps, total },
      )
      if (batch.n !== 60) throw Error('Frame count mismatch: ' + batch.n)
      fs.writeSync(fd, Buffer.from(batch.base64, 'base64'))
      telemetry.push(...batch.audio)
      total += batch.n
    }
    console.log('Shot', id + 1, 'encoded.', total, 'frames at', new Date().toISOString())
    if (demo) break
  }
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  fs.closeSync(fd)
  await browser.close()
}
const motor = new Motor(),
  pcm = Buffer.alloc(4 * seconds * sampleRate)
let gain = 0.78
for (let i = 0; i < seconds * sampleRate; i++) {
  const [v, t, d] = telemetry[Math.floor(i / 800)]
  gain += (d - gain) / 8000
  const fade = Math.min(1, i / 360, (seconds * sampleRate - i) / 19200)
  pcm.writeFloatLE(motor.sample(sampleRate, v, t, gain) * fade, 4 * i)
}
fs.writeFileSync(dir + '/sound.f32', pcm)
execFileSync(
  ffmpeg.path,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-r',
    '60',
    '-i',
    dir + '/tour.h264',
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-i',
    dir + '/sound.f32',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    output,
  ],
  { stdio: 'inherit' },
)
const info = JSON.parse(
  execFileSync(ffprobe.path, [
    '-v',
    'error',
    '-show_entries',
    'format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,duration',
    '-of',
    'json',
    output,
  ]),
)
console.log(info)
if (
  +info.streams[0].nb_frames !== seconds * fps ||
  info.streams[0].r_frame_rate !== '60/1' ||
  !info.streams[1]
)
  throw Error('Invalid MP4')
if (!demo) fs.writeFileSync('media/probe.json', JSON.stringify(info, null, 2) + '\n')
