import { chromium } from 'playwright'
export async function browserPage(q = '', width = 1920, height = 1080) {
  const args = [
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
  ]
  const browser = await chromium.launch({ channel: 'chrome', args, headless: true })
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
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
  console.log(
    await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  return { browser, page, errors }
}
