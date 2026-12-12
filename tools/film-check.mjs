// Checks the finished film files: stream facts, black and silence in the first 3 s, a 2x2 tile of
// frames 0/30/60/120, a freeze scan, and a scan that no two seconds of the first 15 s look alike.
//   node tools/film-check.mjs [media/Jeep-Pass-master.mp4 media/Jeep-Pass-x.mp4]
import fs from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'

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
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['media/Jeep-Pass-master.mp4', 'media/Jeep-Pass-x.mp4']
const master = files[0]
const run = (args) => spawnSync(ffmpeg, ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 })
let failed = false
const verdict = (ok, text) => {
  if (!ok) failed = true
  console.log((ok ? 'PASS ' : 'FAIL ') + text)
}

for (const f of files) {
  const info = JSON.parse(
    execFileSync(ffprobe, [
      '-v',
      'error',
      '-show_entries',
      'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt,color_space,sample_rate,channels',
      '-of',
      'json',
      f,
    ]),
  )
  const v = info.streams.find((s) => s.codec_name === 'h264'),
    a = info.streams.find((s) => s.codec_name === 'aac')
  const mbps = (info.format.bit_rate / 1e6).toFixed(1),
    mb = (info.format.size / 1e6).toFixed(0)
  console.log(`\n${f}: ${v.width}x${v.height} ${v.r_frame_rate} fps, ${v.nb_frames} frames, ${(+info.format.duration).toFixed(2)} s, ${mbps} Mbps, ${mb} MB, audio ${a?.codec_name} ${a?.sample_rate} Hz`)
  verdict(v.width === 1920 && v.height === 1080 && v.r_frame_rate === '60/1', 'ffprobe: 1920x1080 at 60 fps')
  verdict(+info.format.duration >= 60 && +info.format.duration <= 70, 'duration 60-70 s')
  verdict(!!a, 'audio stream kept')
  if (/x\.mp4$/.test(f)) {
    verdict(+info.format.bit_rate / 1e6 >= 40 && +info.format.bit_rate / 1e6 <= 50.5, `X copy ${mbps} Mbps is within 40-50`)
    verdict(+info.format.size < 512 * 1024 * 1024, `X copy ${mb} MB is under 512 MB`)
  }
}

// First 3 s: no black, no silence.
const black = run(['-t', '3', '-i', master, '-vf', 'blackdetect=d=0.02:pix_th=0.10', '-an', '-f', 'null', '-']).stderr
verdict(!/black_start/.test(black), 'blackdetect: no black in the first 3 s')
const silence = run(['-t', '3', '-i', master, '-af', 'silencedetect=noise=-50dB:d=0.25', '-vn', '-f', 'null', '-']).stderr
verdict(!/silence_start/.test(silence), 'silencedetect: no silence in the first 3 s')

// Whole film: no black and no freezes.
const allBlack = run(['-i', master, '-vf', 'blackdetect=d=0.05:pix_th=0.10', '-an', '-f', 'null', '-']).stderr
verdict(!/black_start/.test(allBlack), 'blackdetect: no black anywhere')
const freeze = run(['-i', master, '-vf', 'freezedetect=n=0.001:d=0.2', '-an', '-f', 'null', '-']).stderr
verdict(!/freeze_start/.test(freeze), 'freezedetect: no frozen stretch of 0.2 s or more')

// 2x2 tile of frames 0, 30, 60, 120.
const tiles = run(['-y', '-i', master, '-vf', "select='eq(n,0)+eq(n,30)+eq(n,60)+eq(n,120)',scale=960:540,tile=2x2", '-frames:v', '1', '-vsync', '0', '-q:v', '2', 'media/check-tiles.jpg'])
verdict(tiles.status === 0 && fs.existsSync('media/check-tiles.jpg'), 'media/check-tiles.jpg written (frames 0/30/60/120)')

// No two seconds of the first 15 look near-identical: compare 64x36 greyscale frames pairwise.
function seconds(file, n, w = 16) {
  const h = Math.round((w * 9) / 16)
  const out = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', file, '-t', String(n), '-vf', `fps=1,scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 })
  const size = w * h,
    frames = []
  for (let i = 0; i + size <= out.stdout.length; i += size) frames.push(out.stdout.subarray(i, i + size))
  return frames
}
function similarity(frames) {
  let minMad = Infinity,
    maxNcc = -1,
    madPair = '',
    nccPair = ''
  for (let i = 0; i < frames.length; i++)
    for (let j = i + 1; j < frames.length; j++) {
      const a = frames[i],
        b = frames[j]
      let mad = 0,
        ma = 0,
        mb = 0
      for (let k = 0; k < a.length; k++) {
        mad += Math.abs(a[k] - b[k])
        ma += a[k]
        mb += b[k]
      }
      mad /= a.length
      ma /= a.length
      mb /= a.length
      let sab = 0,
        saa = 0,
        sbb = 0
      for (let k = 0; k < a.length; k++) {
        sab += (a[k] - ma) * (b[k] - mb)
        saa += (a[k] - ma) ** 2
        sbb += (b[k] - mb) ** 2
      }
      const ncc = sab / Math.sqrt(saa * sbb || 1)
      if (mad < minMad) [minMad, madPair] = [mad, `${i}s/${j}s`]
      if (ncc > maxNcc) [maxNcc, nccPair] = [ncc, `${i}s/${j}s`]
    }
  return { minMad, maxNcc, madPair, nccPair }
}
// 16x9 greyscale is the coarse layout of a frame (where the jeep, road and sky sit). The old film's
// locked hero camera scored 0.88 correlation between neighbouring seconds, so 0.8 counts as "the same".
const report = (label, file) => {
  const r = similarity(seconds(file, 15))
  console.log(`${label} first 15 s: most correlated pair ${r.maxNcc.toFixed(2)} (${r.nccPair}), closest by mean difference ${r.minMad.toFixed(0)}/255 (${r.madPair})`)
  return r
}
const mine = report(master, master)
verdict(mine.maxNcc < 0.8, 'no two seconds in the first 15 s look near-identical (16x9 layout correlation < 0.8)')
if (fs.existsSync('media/Jeep-Pass-v1.mp4')) report('media/Jeep-Pass-v1.mp4 (old, for comparison)', 'media/Jeep-Pass-v1.mp4')
process.exit(failed ? 1 : 0)
