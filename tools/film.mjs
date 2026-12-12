// Renders the film: fixed 1/60 s simulation steps, 3840x2160 internal (2x supersample), 60 fps.
// Headless Chrome has no hardware H.264 and its software encoder is lossy (about 36 dB), so each 4K
// frame leaves the page as a q=0.98 JPEG (about 50 dB). ffmpeg then lanczos-downscales to 1920x1080
// and NVENC writes a CQ16 master plus a 45 Mbps copy for X. Engine audio comes from the same telemetry.
//   node tools/film.mjs                render + encode everything
//   node tools/film.mjs --test         2 s smoke test (no final files)
//   node tools/film.mjs --stills       low-res contact sheets per shot into .study/stills (--shots=0,3)
//   node tools/film.mjs --encode-only  re-run the final ffmpeg step on the last render
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'
import sharp from 'sharp'
import { browserPage } from './browser.mjs'
import { Motor } from '../src/audio.js'
import { cuts } from '../src/tour.js'

const fps = 60,
  sampleRate = 48000,
  SS = 2,
  W = 1920,
  H = 1080
const arg = (n) => process.argv.find((a) => a.startsWith('--' + n + '='))?.split('=')[1]
const flag = (n) => process.argv.includes('--' + n)
const demo = flag('test'),
  stills = flag('stills'),
  encodeOnly = flag('encode-only')
const only = arg('shots')?.split(',').map(Number)
const picks = (arg('picks') || '0,0.2,0.4,0.6,0.8,0.99').split(',').map(Number)
const seconds = demo ? 2 : cuts.reduce((sum, c) => sum + c.dur, 0)
const dir = '.study/encode',
  masterOut = 'media/Jeep-Pass-master.mp4',
  xOut = 'media/Jeep-Pass-x.mp4'
// The 2018 ffmpeg that ships with the installer has no modern NVENC presets: prefer the system build.
const tool = (name, fallback) => {
  try {
    execFileSync(name, ['-version'], { stdio: 'ignore' })
    return name
  } catch {
    return fallback
  }
}
const ffmpeg = tool('ffmpeg', ffmpegInstaller.path),
  ffprobe = tool('ffprobe', ffprobeInstaller.path)
fs.mkdirSync(dir, { recursive: true })
fs.mkdirSync('media', { recursive: true })
fs.mkdirSync('.study/stills', { recursive: true })

let browser
const bye = async (code, why) => {
  if (why) console.error('[teardown]', why)
  try {
    await browser?.close()
  } catch {}
  process.exit(code)
}
process.on('SIGINT', () => bye(130, 'interrupted'))
process.on('SIGTERM', () => bye(143, 'terminated'))
process.on('uncaughtException', (e) => bye(1, e))
process.on('unhandledRejection', (e) => bye(1, e))

const telemetryFile = dir + '/telemetry.json'
let telemetry = []
if (encodeOnly) telemetry = JSON.parse(fs.readFileSync(telemetryFile, 'utf8'))
else {
  const scale = stills ? 1 : SS
  const opened = await browserPage('cam=hero', stills ? 1280 : W, stills ? 720 : H, scale)
  browser = opened.browser
  const { page, errors } = opened
  await page.waitForFunction(() => !!window.drive)
  console.log('[canvas]', await page.evaluate(() => [drive.renderer.domElement.width, drive.renderer.domElement.height]))
  if (stills) await sheets(page, errors)
  else await render(page, errors)
  await browser.close()
  browser = null
}
if (stills) process.exit(0)

async function sheets(page, errors) {
  for (const [id, shot] of cuts.entries()) {
    if (only && !only.includes(id)) continue
    const frames = shot.dur * fps,
      at = new Map(picks.map((k) => [Math.round(k * (frames - 1)), k]))
    const tiles = []
    for (let i = 0; i < frames; i++) {
      const want = at.has(i)
      const out = await page.evaluate(
        ([id, i, want]) => {
          drive.take(id, i, want)
          return want
            ? { jpg: drive.renderer.domElement.toDataURL('image/jpeg', 0.9).split(',')[1], s: drive.rig.s }
            : null
        },
        [id, i, want],
      )
      if (out) {
        tiles.push(Buffer.from(out.jpg, 'base64'))
        console.log(`shot ${id} ${shot.name} k=${at.get(i)} frame ${i} station ${out.s.toFixed(0)}`)
      }
    }
    const tw = 640,
      th = 360,
      cols = 3,
      rows = Math.ceil(tiles.length / cols)
    const items = await Promise.all(
      tiles.map(async (b, n) => ({
        input: await sharp(b).resize(tw, th).toBuffer(),
        left: (n % cols) * tw,
        top: Math.floor(n / cols) * th,
      })),
    )
    await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: '#000' } })
      .composite(items)
      .jpeg({ quality: 88 })
      .toFile(`.study/stills/shot-${id}.jpg`)
    for (const [n, b] of tiles.entries()) fs.writeFileSync(`.study/stills/s${id}-${n}.jpg`, b)
  }
  if (errors.length) throw Error(errors.join('\n'))
}

async function render(page, errors) {
  const fd = fs.openSync(dir + '/tour4k.mjpeg', 'w')
  const batchSize = 10
  try {
    await page.evaluate(() => {
      drive.renderer.setAnimationLoop(null)
      const c = drive.renderer.domElement
      // Copy through a 2D canvas so the WebGL drawing buffer can be cleared without losing the frame.
      window.copy = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height })
      window.copyCtx = copy.getContext('2d')
    })
    let total = 0
    const started = Date.now()
    for (const [id, shot] of cuts.entries()) {
      const frames = (demo ? seconds : shot.dur) * fps
      for (let from = 0; from < frames; from += batchSize) {
        const batch = await page.evaluate(
          async ({ id, from, n }) => {
            const audio = [],
              blobs = []
            for (let i = from; i < from + n; i++) {
              audio.push(drive.take(id, i))
              copyCtx.drawImage(drive.renderer.domElement, 0, 0)
              blobs.push(await new Promise((r) => copy.toBlob(r, 'image/jpeg', 0.98)))
            }
            const base64 = await new Promise((resolve) => {
              const reader = new FileReader()
              reader.onloadend = () => resolve(reader.result.split(',')[1])
              reader.readAsDataURL(new Blob(blobs))
            })
            return { base64, audio, n: blobs.length }
          },
          { id, from, n: batchSize },
        )
        if (batch.n !== batchSize) throw Error('Frame count mismatch: ' + batch.n)
        fs.writeSync(fd, Buffer.from(batch.base64, 'base64'))
        telemetry.push(...batch.audio)
        total += batch.n
      }
      console.log(
        'Shot',
        id + 1 + '/' + cuts.length,
        shot.name,
        'rendered.',
        total,
        'frames,',
        ((Date.now() - started) / 1000).toFixed(0) + 's elapsed',
      )
      if (demo) break
    }
    if (errors.length) throw Error(errors.join('\n'))
  } finally {
    fs.closeSync(fd)
  }
  fs.writeFileSync(telemetryFile, JSON.stringify(telemetry))
}

// Engine audio, unchanged: the same procedural motor driven by the recorded speed and throttle.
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

// Lanczos downscale 3840x2160 -> 1920x1080, then two NVENC encodes from the same scaled frames.
// Chrome's JPEGs are full-range BT.601 YCbCr; the film is limited-range BT.709 like any HD video.
const scale =
  'scale=1920:1080:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv'
const tag = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
const nv = ['-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-profile:v', 'high', '-pix_fmt', 'yuv420p']
const aq = ['-spatial-aq', '1', '-temporal-aq', '1', '-rc-lookahead', '32', '-bf', '3', '-b_ref_mode', 'middle', '-g', '120']
const outs = demo ? [dir + '/test.mp4'] : [masterOut, xOut]
const graph = demo
  ? '[0:v]' + scale + ',format=yuv420p[a]'
  : '[0:v]' + scale + ',format=yuv420p,split[a][b]'
const audio = ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']
const maps = (label, rate) => [
  '-map',
  label,
  '-map',
  '1:a',
  ...nv,
  ...rate,
  ...aq,
  ...tag,
  '-r',
  '60',
  ...audio,
]
const masterRate = ['-rc', 'vbr', '-cq', '16', '-b:v', '0', '-maxrate', '250M', '-bufsize', '500M']
const xRate = ['-rc', 'vbr', '-b:v', '45M', '-maxrate', '50M', '-bufsize', '100M', '-multipass', 'fullres']
execFileSync(
  ffmpeg,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-stats',
    '-y',
    '-f',
    'mjpeg',
    '-framerate',
    '60',
    '-i',
    dir + '/tour4k.mjpeg',
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-i',
    dir + '/sound.f32',
    '-filter_complex',
    graph,
    ...maps('[a]', demo ? xRate : masterRate),
    outs[0],
    ...(demo ? [] : [...maps('[b]', xRate), outs[1]]),
  ],
  { stdio: 'inherit' },
)
const probe = {}
for (const output of outs) {
  const info = JSON.parse(
    execFileSync(ffprobe, [
      '-v',
      'error',
      '-show_entries',
      'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,nb_frames,duration,bit_rate,pix_fmt,color_space',
      '-of',
      'json',
      output,
    ]),
  )
  console.log(output, JSON.stringify(info))
  probe[output] = info
  const v = info.streams.find((s) => s.codec_name === 'h264')
  if (+v.nb_frames !== seconds * fps || v.r_frame_rate !== '60/1' || v.width !== W || v.height !== H || info.streams.length < 2)
    throw Error('Invalid MP4: ' + output)
}
if (!demo) fs.writeFileSync('media/probe.json', JSON.stringify(probe, null, 2) + '\n')
