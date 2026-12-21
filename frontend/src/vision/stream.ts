import type { Command, Frame, State, Timing } from '../types'
import type { SpeechCoach } from '../feedback/speech'
import { Camera } from './camera'

interface Listeners {
  state: (s: State) => void
  finish: () => void
  fail: (message: string) => void
  note: (message: string) => void
  timing: (t: Timing) => void
  devices: () => void
}

export class LiveConnection {
  private ws?: WebSocket
  private camera?: Camera
  private id = 0
  private waiting = 0
  private control = 0
  private stamp = 0
  private last = 0
  private received = 0
  private count = 0
  private window = 0
  private raf = 0
  private closed = false
  private started = false
  private latest?: State
  private stats: Timing = { fps: 0, latency: null, roundtrip: 0, init: null, capture: null }
  private waitTimer?: ReturnType<typeof setTimeout>
  constructor(
    private readonly key: string,
    private readonly demo: boolean,
    private readonly speech: SpeechCoach,
    private readonly events: Listeners,
  ) {}
  open(video: HTMLVideoElement, device: string) {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(
      protocol + '//' + location.host + '/api/runs/' + encodeURIComponent(this.key) + '/stream',
    )
    this.ws = socket
    this.waitTimer = setTimeout(
      () => this.fail('Connection timed out. Check the local service and reconnect.'),
      10000,
    )
    socket.onmessage = ({ data }) => {
      if (this.closed) return
      const state = JSON.parse(data)
      if (state.kind === 'error') {
        this.fail(state.message)
        return
      }
      if (state.kind !== 'state') return
      if (!this.started) {
        clearTimeout(this.waitTimer)
        this.started = true
        this.window = performance.now()
        if (!this.demo && state.status !== 'finished') {
          this.camera = new Camera(video, {
            note: this.events.note,
            error: (m) => this.fail(m),
            capture: (ms) => {
              this.stats.capture = ms
              this.events.devices()
            },
            initialized: (ms) => {
              this.stats.init = ms
              this.received = performance.now()
            },
            result: (frame, ms) => {
              this.stats.latency = ms
              if (!this.control && this.latest?.status !== 'paused' && this.latest?.status !== 'rest')
                this.frame(frame)
            },
          })
          void this.camera.open(device)
        }
        this.raf = requestAnimationFrame(this.pump)
      }
      this.onState(state)
    }
    socket.onclose = ({ code }) => {
      if (this.closed) return
      this.fail(
        code === 4409
          ? 'This session is already open in another tab. Close it there to reconnect.'
          : code === 1011
            ? 'The local service interrupted the session. Reconnect to check your saved work.'
            : code === 4401
              ? 'Your profile changed. Reload this page.'
              : code === 4404
                ? 'This session is unavailable for the active profile.'
                : 'Connection lost. Reconnect to resume from the last saved set.',
      )
    }
    document.addEventListener('visibilitychange', this.visibility)
    window.addEventListener('pagehide', this.hide)
  }
  private hide = () => this.close()
  private visibility = () => {
    if (document.hidden) {
      this.speech.stop()
      if (['running', 'learning', 'countdown'].includes(this.latest?.status ?? ''))
        this.send({ kind: 'pause' })
    } else {
      // Background tabs do not run animation frames. Allow a fresh setup sample on return.
      this.received = performance.now()
    }
  }
  private onState(state: State) {
    const now = performance.now()
    if (state.ack === this.waiting && this.waiting) {
      this.stats.roundtrip = now - this.stamp
      this.waiting = 0
      this.count++
    }
    if (state.ack < this.control && state.status !== 'finished') return
    if (state.ack >= this.control) this.control = 0
    if (state.status === 'finished') {
      this.close()
      this.events.finish()
      return
    }
    if (state.status === 'running' && state.event.expires <= Date.now()) {
      this.speech.stop()
      return
    }
    if (state.status === 'running' && !document.hidden) this.speech.accept(state.event)
    else if (state.status !== this.latest?.status) this.speech.stop()
    if (now - this.window >= 1000) {
      this.stats.fps = Math.round((this.count * 1000) / (now - this.window))
      this.count = 0
      this.window = now
      this.events.timing({ ...this.stats })
    }
    this.latest = state
    this.received = now
    this.events.state(state)
    if (
      !this.demo &&
      !document.hidden &&
      !this.waiting &&
      !this.control &&
      state.status !== 'paused' &&
      state.status !== 'rest'
    ) {
      // Reuse the vacant inference slot immediately if the camera has a newer frame.
      void this.camera?.sample()
    }
  }
  private frame(frame: Frame) {
    if (
      this.closed ||
      this.control ||
      this.waiting ||
      this.ws?.readyState !== WebSocket.OPEN ||
      this.ws.bufferedAmount
    )
      return
    this.stamp = performance.now()
    this.waiting = ++this.id
    this.ws.send(JSON.stringify({ ...frame, seq: this.id }))
  }
  private pump = (time: number) => {
    if (this.closed) return
    this.raf = requestAnimationFrame(this.pump)
    if (document.hidden) return
    const status = this.latest?.status
    if (this.control && time - this.received > 7000) {
      this.fail('No response from the local service. Reconnect to continue.')
      return
    }
    if (!status || status === 'paused') return
    if ((this.demo || this.stats.init !== null || this.waiting) && time - this.received > 1400) {
      this.fail('Tracking stopped. Check your camera or connection and reconnect.')
      return
    }
    if (this.waiting || this.control) return
    if (this.demo || status === 'rest') {
      if (time - this.last < (status === 'rest' ? 180 : 31)) return
      this.last = time
      this.frame({ kind: 'frame' })
    } else void this.camera?.sample()
  }
  send = (cmd: Command) => {
    if (this.closed || this.ws?.readyState !== WebSocket.OPEN) return
    this.speech.stop()
    this.control = ++this.id
    this.received = performance.now()
    this.ws.send(JSON.stringify({ ...cmd, seq: this.id }))
  }
  private fail(message: string) {
    if (this.closed) return
    this.close()
    this.events.fail(message)
  }
  close() {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.waitTimer)
    cancelAnimationFrame(this.raf)
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('pagehide', this.hide)
    this.camera?.close()
    this.speech.stop()
    this.ws?.close()
  }
}
