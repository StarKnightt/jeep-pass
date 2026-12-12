import { chromium } from 'playwright'
export async function browserPage(q = '', width = 1920, height = 1080, scale = 1) {
  const args = [
    '--use-angle=d3d11',
    '--use-gl=angle',
    '--enable-gpu',
    '--enable-gpu-rasterization',
    '--force_high_performance_gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
  ]
  const browser = await chromium.launch({ channel: 'chrome', args, headless: true })
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  const errors = []
  const error = (x) => {
    console.error(x)
    errors.push(x)
  }
  page.on('console', (msg) =>
    msg.type() === 'error' ? error(msg.text()) : console.log(msg.text().slice(0, 300)),
  )
  page.on('pageerror', (e) => error(e.stack || e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) error(r.url())
  })
  await page.goto('http://localhost:5173/?hud=0&' + q)
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log('[gpu]', renderer)
  // A silent CPU or iGPU fallback is the failure mode here, so insist on the RTX 4060.
  if (!/nvidia/i.test(renderer || '') && !process.env.ALLOW_SOFTWARE) {
    await browser.close()
    throw Error('Not on the NVIDIA GPU: ' + renderer)
  }
  return { browser, page, errors }
}
