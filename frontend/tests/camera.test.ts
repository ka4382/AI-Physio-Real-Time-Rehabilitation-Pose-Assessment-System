import { vi, beforeEach, afterEach, expect, it } from 'vitest'
import { Camera, cameraError, listCameras } from '../src/vision/camera'

const track = { stop: vi.fn(), onended: null as null | (() => void) }
const media = { getTracks: () => [track], getVideoTracks: () => [track] }
const getUserMedia = vi.fn(async () => media)
const events = { note: vi.fn(), error: vi.fn(), initialized: vi.fn(), capture: vi.fn(), result: vi.fn() }
let video: HTMLVideoElement
let camera: Camera
let worker: FakeWorker
class FakeWorker {
  postMessage = vi.fn()
  terminate = vi.fn()
  onmessage?: (e: { data: unknown }) => void
  onerror?: () => void
}
const bitmap = { close: vi.fn() }
beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  worker = new FakeWorker()
  vi.stubGlobal('Worker', function () {
    return worker
  })
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => bitmap),
  )
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia,
      enumerateDevices: async () => [{ kind: 'audioinput' }, { kind: 'videoinput' }],
    },
  })
  video = document.createElement('video')
  Object.defineProperties(video, {
    readyState: { value: 4 },
    videoWidth: { value: 960 },
    play: { value: vi.fn(async () => {}) },
  })
  camera = new Camera(video, events)
})
afterEach(() => {
  camera.close()
  vi.runOnlyPendingTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})
it.each([
  ['NotAllowedError', 'permission denied'],
  ['SecurityError', 'permission denied'],
  ['NotFoundError', 'unavailable'],
  ['NotReadableError', 'busy'],
  ['OverconstrainedError', 'unavailable'],
  ['AbortError', 'interrupted'],
])('explains %s', (name, message) => {
  expect(cameraError(new DOMException('private device id', name))).toContain(message)
})
it('shows only cameras and never requests a microphone', async () => {
  expect(await listCameras()).toEqual([{ kind: 'videoinput' }])
  await camera.open('usb')
  expect(getUserMedia).toHaveBeenCalledWith(
    expect.objectContaining({
      audio: false,
      video: expect.objectContaining({ deviceId: { exact: 'usb' } }),
    }),
  )
  expect(video.srcObject).toBe(media)
  expect(events.capture).toHaveBeenCalledOnce()
})
it('stops a stream granted after the component has already left', async () => {
  const opening = camera.open('')
  camera.close()
  await opening
  expect(track.stop).toHaveBeenCalledOnce()
  expect(video.srcObject).toBeNull()
  expect(events.capture).not.toHaveBeenCalled()
})
it('releases the track and worker once on disconnect, even on repeated teardown', async () => {
  await camera.open('')
  track.onended?.()
  camera.close()
  vi.advanceTimersByTime(500)
  expect(events.error).toHaveBeenCalledWith(expect.stringContaining('disconnected'))
  expect(track.stop).toHaveBeenCalledOnce()
  expect(track.onended).toBeNull()
  expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'dispose' })
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})
it('allows one in-flight detection and skips the same video time', async () => {
  await camera.open('')
  await camera.sample()
  expect(createImageBitmap).not.toHaveBeenCalled()
  worker.onmessage?.({ data: { kind: 'ready', init: 37 } })
  await camera.sample()
  video.currentTime = 0.04
  await camera.sample()
  expect(createImageBitmap).toHaveBeenCalledOnce()
  const result = { kind: 'result', points: [], width: 960, height: 720, latency: 11 }
  worker.onmessage?.({ data: result })
  expect(events.result).toHaveBeenCalledWith({ kind: 'frame', points: [], width: 960, height: 720 }, 11)
  await camera.sample()
  worker.onmessage?.({ data: result })
  await camera.sample()
  expect(createImageBitmap).toHaveBeenCalledTimes(2)
})
it('skips duplicate displayed frames and cancels the video callback', async () => {
  const callbacks: VideoFrameRequestCallback[] = []
  video.requestVideoFrameCallback = vi.fn((fn) => callbacks.push(fn))
  video.cancelVideoFrameCallback = vi.fn()
  await camera.open('')
  worker.onmessage?.({ data: { kind: 'ready', init: 1 } })
  callbacks[0](0, { mediaTime: 0.5 } as VideoFrameCallbackMetadata)
  await camera.sample()
  worker.onmessage?.({ data: { kind: 'result', points: [], width: 960, height: 720, latency: 16 } })
  video.currentTime = 0.8
  await camera.sample()
  expect(createImageBitmap).toHaveBeenCalledOnce()
  callbacks[1](1, { mediaTime: 0.8 } as VideoFrameCallbackMetadata)
  await camera.sample()
  expect(createImageBitmap).toHaveBeenCalledTimes(2)
  camera.close()
  expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(3)
})
it('closes a late bitmap instead of sending it to a retired worker', async () => {
  await camera.open('')
  worker.onmessage?.({ data: { kind: 'ready', init: 11 } })
  const pending = camera.sample()
  camera.close()
  await pending
  expect(bitmap.close).toHaveBeenCalledOnce()
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
})
it('times out a stalled model and closes video access', async () => {
  await camera.open('')
  vi.advanceTimersByTime(21000)
  expect(events.error).toHaveBeenCalledWith(expect.stringContaining('too long'))
  expect(track.stop).toHaveBeenCalledOnce()
})
it('releases the camera if inference fails', async () => {
  await camera.open('')
  worker.onmessage?.({ data: { kind: 'error', message: 'model failed' } })
  expect(events.error).toHaveBeenCalledWith('model failed')
  expect(track.stop).toHaveBeenCalledOnce()
})
