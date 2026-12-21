import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { controlledCamera } from '../media'

type Sample = {
  at: number
  inference: number
  rtt: number
  pipeline: number
  sent: number
  received: number
}
type Trace = {
  frames: Sample[]
  raf: number[]
  workerInit: number
  active: number
  detections: number
  maxPending: number
  maxDetecting: number
  exceeded: number
  workers: number
}
declare global {
  interface Window {
    studioTrace: Trace
  }
}
const stats = (values: number[]) => {
  const ordered = values.slice().sort((a, b) => a - b)
  const quantile = (q: number) => Number(ordered[Math.floor((ordered.length - 1) * q)]?.toFixed(2))
  return { n: values.length, median: quantile(0.5), p95: quantile(0.95) }
}
test('measure the local camera-to-assessment path without collecting frames or landmarks', async ({
  page,
  context,
  browser,
}) => {
  const duration = Number(process.env.PHYSIO_SECONDS ?? 30)
  const width = Number(process.env.PHYSIO_WIDTH ?? 960)
  if (!(duration >= 5 && duration <= 160 && width >= 320 && width <= 1920))
    throw Error('Invalid benchmark settings')
  const session = await context.newCDPSession(page)
  await session.send('Performance.enable')
  const metrics = async () =>
    Object.fromEntries(
      (await session.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]),
    )
  await controlledCamera(page, width)
  await page.addInitScript(() => {
    const trace: Trace = {
      frames: [],
      raf: [],
      workerInit: 0,
      active: 0,
      detections: 0,
      maxPending: 0,
      maxDetecting: 0,
      exceeded: 0,
      workers: 0,
    }
    window.studioTrace = trace
    let detectionStart = 0,
      inference = 0,
      sendAt = 0,
      request = 0,
      length = 0
    const encoder = new TextEncoder()
    let last = 0
    function animate(now: number) {
      if (last) trace.raf.push(now - last)
      last = now
      requestAnimationFrame(animate)
    }
    requestAnimationFrame(animate)
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        trace.workers++
        this.addEventListener('message', ({ data }) => {
          if (data.kind === 'ready') trace.workerInit = data.init
          if (data.kind === 'result') {
            inference = data.latency
            trace.detections--
          }
        })
      }
      postMessage(
        data: { kind: string; time?: number },
        options?: Transferable[] | StructuredSerializeOptions,
      ) {
        if (data.kind === 'detect') {
          detectionStart = data.time!
          trace.maxDetecting = Math.max(trace.maxDetecting, ++trace.detections)
        }
        if (Array.isArray(options)) super.postMessage(data, options)
        else super.postMessage(data, options)
      }
    }
    const NativeSocket = window.WebSocket
    window.WebSocket = class extends NativeSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols)
        this.addEventListener('message', ({ data }) => {
          const now = performance.now()
          const state = JSON.parse(data)
          if (!request || state.ack !== request || state.kind !== 'state') return
          trace.active--
          request = 0
          if (state.event.expires <= Date.now()) trace.exceeded++
          if (state.status === 'running')
            trace.frames.push({
              at: now,
              inference,
              rtt: now - sendAt,
              pipeline: now - detectionStart,
              sent: length,
              received: encoder.encode(data).length,
            })
        })
      }
      send(data: Parameters<WebSocket['send']>[0]) {
        if (typeof data === 'string') {
          const packet = JSON.parse(data)
          if (packet.kind === 'frame') {
            sendAt = performance.now()
            request = packet.seq
            length = encoder.encode(data).length
            trace.maxPending = Math.max(trace.maxPending, ++trace.active)
          }
        }
        super.send(data)
      }
    }
  })
  await page.goto('/exercise/squat')
  await page.getByRole('combobox', { name: /side/i }).selectOption('right')
  await page.getByRole('button', { name: 'Camera setup' }).click()
  await page.getByRole('button', { name: 'Start set' }).click({ timeout: 25000 })
  await page.waitForFunction(() => window.studioTrace.frames.length >= 20, null, { timeout: 25000 })
  await page.getByRole('button', { name: 'Inspect assessment' }).click()
  const capture = await page
    .locator('.data-grid div')
    .filter({ hasText: 'Camera startup' })
    .locator('strong')
    .innerText()
  await page.getByRole('button', { name: 'Hide assessment details' }).click()
  await page.evaluate(() => {
    window.studioTrace.frames = []
    window.studioTrace.raf = []
  })
  const before = await metrics()
  await page.waitForTimeout(duration * 1000)
  const after = await metrics()
  const { frames, raf, ...trace } = await page.evaluate(() => window.studioTrace)
  const fps = (list: Sample[]) =>
    Number(((1000 * (list.length - 1)) / (list.at(-1)!.at - list[0].at)).toFixed(2))
  expect(frames.length).toBeGreaterThan(10)
  const result = {
    renderer: await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      return info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'Unavailable'
    }),
    browser: browser.version(),
    duration,
    width,
    height: Math.round(width * 0.75),
    capture,
    ...trace,
    fps: fps(frames),
    firstQuarter: fps(frames.slice(0, Math.floor(frames.length / 4))),
    lastQuarter: fps(frames.slice(-Math.floor(frames.length / 4))),
    inferenceMs: stats(frames.map((f) => f.inference)),
    wsMs: stats(frames.map((f) => f.rtt)),
    workerToAckMs: stats(frames.map((f) => f.pipeline)),
    requestBytes: stats(frames.map((f) => f.sent)),
    responseBytes: stats(frames.map((f) => f.received)),
    displayFrameMs: stats(raf),
    mainThreadTaskSeconds: after.TaskDuration - before.TaskDuration,
    heapMiB: [before.JSHeapUsedSize / 1048576, after.JSHeapUsedSize / 1048576],
  }
  await mkdir(resolve('../tmp'), { recursive: true })
  const file = resolve('../tmp/browser-' + width + '-' + duration + '.json')
  await writeFile(file, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result))
  await expect(page.locator('.tracking')).toContainText('Tracking ·')
  await expect(page.getByTestId('count')).toHaveText('0')
  await page.getByText('Save & exit').click()
  await expect(page.locator('body')).toHaveAttribute('data-released', 'yes')
  expect(trace).toMatchObject({ workers: 1, maxPending: 1, maxDetecting: 1, exceeded: 0 })
})
