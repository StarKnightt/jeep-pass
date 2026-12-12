import { browserPage } from './browser.mjs'
import assert from 'node:assert/strict'
import './route-test.mjs'
import fs from 'node:fs'
const { page, browser, errors } = await browserPage()
try {
  await page.waitForFunction(() => window.drive)
  await page.waitForTimeout(500)
  const state = () =>
    page.evaluate(() => {
      const { rig: r, camera: c, renderer } = window.drive
      return {
        s: r.s,
        r: r.r,
        v: r.speed,
        a: r.a,
        hitch: r.heading,
        steer: r.steer,
        spin: r.spin,
        fov: c.fov,
        render: renderer.info.render,
        casts: r.body.children.filter((o) => o.castShadow).length,
      }
    })
  const start = await state()
  console.log('spawn', start)
  await page.keyboard.down('w')
  await page.waitForTimeout(1050)
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(235)
  const moved = await state()
  console.log('drive', moved)
  assert(moved.s > start.s && moved.spin < 0 && moved.steer > 0 && Math.abs(moved.a - moved.hitch) > 0.001)
  await page.keyboard.up('ArrowRight')
  await page.keyboard.up('w')
  await page.keyboard.press('c')
  await page.waitForTimeout(100)
  assert.equal((await state()).fov, 64)
  await page.keyboard.press('c')
  await page.keyboard.down('s')
  await page.waitForTimeout(1100)
  assert((await state()).v < 0)
  await page.keyboard.up('s')
  await page.keyboard.press('r')
  await page.waitForTimeout(140)
  assert(Math.abs((await state()).s - start.s) < 0.001)
  assert.equal((await state()).fov, start.fov)
  const perf = await page.evaluate(async () => {
    const { rig, renderer } = window.drive
    const times = []
    for (const s of [80, 345, 690, 1000, 1310, 1820]) {
      rig.reset(s, 8)
      let last = 0,
        dt = []
      for (let k = 0; k < 211; k++) {
        const now = await new Promise(requestAnimationFrame)
        if (k > 10) dt.push(now - last)
        last = now
      }
      times.push({
        s,
        fps: Math.round((1000 * dt.length) / dt.reduce((a, b) => a + b)),
        p95: Math.round(dt.sort((a, b) => a - b)[Math.floor(dt.length * 0.95)]),
        ...renderer.info.render,
      })
    }
    return times
  })
  console.table(perf)
  const gpu = await page.evaluate(() => {
    const { renderer } = window.drive
    const gl = renderer.getContext()
    return {
      name: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
    }
  })
  assert.equal(errors.length, 0)
  assert.equal(gpu.width, 1920)
  assert.equal(gpu.height, 1080)
  if (process.argv.includes('--save')) {
    fs.writeFileSync('checks/driving.json', JSON.stringify({ gpu, errors, perf }, null, 2) + '\n')
  }
  if (gpu.name.includes('RTX 4060')) assert(perf.every((m) => m.fps >= 60))
} finally {
  await browser.close()
}
