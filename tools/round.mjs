import fs from 'node:fs'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
const n = process.argv[2],
  folder = 'checks/round-' + n
if (!/^[1-6]$/.test(n) || fs.existsSync(folder)) throw Error('Provide a fresh round number 1–6')
const runs = () => (fs.existsSync('.world-check') ? fs.readdirSync('.world-check') : [])
const old = runs()
try {
  execFileSync(
    process.execPath,
    ['tools/world-check.mjs', '--url', 'http://localhost:5173', '--size', '1920x1080', '--wait', '30000'],
    { stdio: 'inherit' },
  )
} catch (e) {
  if (e.status !== 1) throw e
}
const src = '.world-check/' + runs().find((f) => !old.includes(f))
console.log(src)
const report = fs.readFileSync(src + '/report.md', 'utf8')
console.log(report.slice(0, 1300))
if (!fs.existsSync(src + '/shots/trailer.png')) throw Error('No trailer view')
fs.mkdirSync(folder, { recursive: true })
const views = ['hero', 'chase', 'hood', 'front', 'trailer', 'wide']
const jpg = (s, t) => sharp(s).jpeg({ quality: 94, chromaSubsampling: '4:4:4' }).toFile(t)
for (const v of views) await jpg(src + '/shots/' + v + '.png', folder + '/' + v + '.jpg')
async function sheet(paths, w, h, cols, name) {
  const base = sharp({
    create: {
      width: cols * w,
      height: Math.ceil(paths.length / cols) * h,
      channels: 3,
      background: '#13171b',
    },
  })
  const images = []
  for (const [i, p] of paths.entries()) {
    const input = await sharp(p).resize(w, h, { fit: 'contain', background: '#13171b' }).toBuffer()
    images.push({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h })
  }
  await base.composite(images).jpeg({ quality: 92 }).toFile(name)
}
const refs = fs
  .readdirSync('refs', { recursive: true })
  .filter((f) => f.endsWith('.jpg'))
  .sort()
  .map((f) => 'refs/' + f)
await sheet(refs, 432, 279, 4, 'checks/photos.jpg')
await sheet(
  views.map((v) => folder + '/' + v + '.jpg'),
  768,
  432,
  2,
  '.preview-round.jpg',
)
await sheet(
  Array.from({ length: 8 }, (_, i) => src + '/shots/motion-' + i + '.png'),
  480,
  270,
  4,
  folder + '/motion.jpg',
)
await sheet(
  [folder + '/hero.jpg', refs.find((f) => f.includes('alps-sunrise'))],
  800,
  480,
  2,
  folder + '/comparison.jpg',
)
fs.copyFileSync(src + '/report.md', folder + '/report.md')
await jpg(src + '/contact-sheet.png', folder + '/contact-sheet.jpg')
