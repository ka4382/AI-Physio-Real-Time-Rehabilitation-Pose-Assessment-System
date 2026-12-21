import type { Frame } from '../types'

export function cameraError(e: unknown) {
  const name = e && typeof e === 'object' && 'name' in e ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera permission denied. Allow access in the browser, then retry.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'Camera unavailable. Connect a camera or choose another device.'
  if (name === 'NotReadableError' || name === 'AbortError')
    return 'Camera busy or interrupted. Close other camera apps and retry.'
  return 'Camera unavailable. Use localhost and a browser with camera support.'
}

export async function listCameras() {
  return ((await navigator.mediaDevices?.enumerateDevices()) ?? []).filter(
    (d) => d.kind === 'videoinput',
  )
}
export function release(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => {
    t.onended = null
    t.stop()
  })
}

interface Events {
  note: (text: string) => void
  error: (reason: string) => void
  capture: (ms: number) => void
  initialized: (ms: number) => void
  result: (frame: Frame, latency: number) => void
}

export class Camera {
  private stream: MediaStream | null = null
  private worker?: Worker
  private disposed = false
  private ready = false
  private busy = false
  private previous = -1
  private frameCallback?: number
  private frameTime?: number
  private timeout?: ReturnType<typeof setTimeout>
  constructor(
    private readonly video: HTMLVideoElement,
    private readonly events: Events,
  ) {}
  async open(id: string) {
    const begin = performance.now()
    this.events.note('Allow camera access to begin.')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unavailable')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }),
          width: { ideal: 960 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
      })
      if (this.disposed) {
        release(stream)
        return
      }
      this.stream = stream
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => this.fail('Camera disconnected. Reconnect it and retry.')
      })
      this.video.srcObject = stream
      await this.video.play()
      if (this.disposed) return
      if (this.video.requestVideoFrameCallback) {
        const presented: VideoFrameRequestCallback = (_, meta) => {
          if (this.disposed) return
          this.frameTime = meta.mediaTime
          this.frameCallback = this.video.requestVideoFrameCallback(presented)
        }
        this.frameCallback = this.video.requestVideoFrameCallback(presented)
      }
      this.events.capture(performance.now() - begin)
      this.events.note('Loading the on-device pose model…')
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      this.timeout = setTimeout(
        () => this.fail('Pose model took too long to load. Check local assets and retry.'),
        20000,
      )
      this.worker.onmessage = ({ data }) => {
        if (this.disposed) return
        clearTimeout(this.timeout)
        if (data.kind === 'error') {
          this.fail(data.message)
          return
        }
        if (data.kind === 'ready') {
          this.ready = true
          this.events.note('')
          this.events.initialized(data.init)
          return
        }
        this.busy = false
        this.events.result(
          { kind: 'frame', points: data.points, width: data.width, height: data.height },
          data.latency,
        )
      }
      this.worker.onerror = () => this.fail('The tracking worker stopped. Check WebGL and local assets.')
      this.worker.postMessage({ kind: 'init' })
    } catch (e) {
      this.fail(cameraError(e))
    }
  }
  async sample() {
    const v = this.video
    const frameTime = this.frameTime ?? v.currentTime
    if (
      !this.ready ||
      this.busy ||
      this.disposed ||
      v.readyState < 2 ||
      frameTime === this.previous ||
      !v.videoWidth
    )
      return
    this.busy = true
    this.previous = frameTime
    try {
      const image = await createImageBitmap(v)
      if (this.disposed || !this.worker) {
        image.close()
        return
      }
      this.timeout = setTimeout(() => this.fail('Tracking stalled. Check the camera and retry.'), 6000)
      this.worker.postMessage({ kind: 'detect', image, time: performance.now() }, [image])
    } catch {
      this.fail('Unable to capture a frame. Retry the camera.')
    }
  }
  private fail(reason: string) {
    if (!this.disposed) {
      this.close()
      this.events.error(reason)
    }
  }
  close() {
    if (this.disposed) return
    this.disposed = true
    if (this.frameCallback !== undefined) this.video.cancelVideoFrameCallback(this.frameCallback)
    clearTimeout(this.timeout)
    release(this.stream)
    this.stream = null
    this.video.srcObject = null
    if (this.worker) {
      const w = this.worker
      w.onmessage = null
      w.onerror = null
      w.postMessage({ kind: 'dispose' })
      setTimeout(() => w.terminate(), 300)
      this.worker = undefined
    }
  }
}
