import type { AudioPrefs, EventState } from '../types'

export type AudioStatus = 'Ready' | 'Muted' | 'Speaking' | 'Text only' | 'Playback blocked'

export function localVoices() {
  try {
    return (window.speechSynthesis?.getVoices() ?? [])
      .filter((v) => v.localService)
      .sort((a, b) => Number(b.lang.startsWith('en')) - Number(a.lang.startsWith('en')))
  } catch {
    return []
  }
}

type Cue = { message: string; priority: number; expires: number }

// The browser never receives a second utterance until the previous one ends or is cancelled.
export class SpeechCoach {
  private current?: Cue
  private utterance?: SpeechSynthesisUtterance
  private pending?: Cue
  private lastSpoken = -Infinity
  private lastPriority = 0
  private lastKey = ''
  private generation = 0
  private context = ''
  private seq = -1
  private timeout?: ReturnType<typeof setTimeout>
  private watchdog?: ReturnType<typeof setTimeout>
  private status?: AudioStatus
  private settings: AudioPrefs
  private failed = false
  constructor(
    prefs: AudioPrefs,
    private readonly notify: (s: AudioStatus) => void,
  ) {
    this.settings = prefs
  }
  private emit(s: AudioStatus) {
    if (this.status !== s) {
      this.status = s
      this.notify(s)
    }
  }
  private ready() {
    if (this.settings.muted || this.settings.volume === 0) return 'Muted'
    if (!localVoices().length || typeof SpeechSynthesisUtterance === 'undefined') return 'Text only'
    return this.failed ? 'Playback blocked' : 'Ready'
  }
  refresh(prefs: AudioPrefs) {
    if (this.settings.muted !== prefs.muted || this.settings.voice !== prefs.voice || !prefs.volume) {
      this.failed = false
      this.stop()
    }
    this.settings = prefs
    if (!this.current) this.emit(this.ready())
  }
  private clear() {
    ++this.generation
    clearTimeout(this.timeout)
    clearTimeout(this.watchdog)
    this.pending = undefined
    if (this.utterance) {
      this.utterance.onend = null
      this.utterance.onerror = null
      this.utterance.onstart = null
      try {
        window.speechSynthesis?.cancel()
      } catch {
        this.failed = true
      }
    }
    this.utterance = undefined
    this.current = undefined
  }
  stop() {
    this.clear()
    this.context = ''
    this.seq = -1
    this.lastKey = ''
    this.lastSpoken = -Infinity
    this.lastPriority = 0
    this.emit(this.ready())
  }
  test() {
    this.failed = false
    this.stop()
    this.play({
      message: 'Audio is ready. Follow the cues on screen.',
      priority: 2,
      expires: Date.now() + 2000,
    })
  }
  accept(event: EventState) {
    const context = event.session + '/' + event.exercise
    if (this.context !== context) {
      this.stop()
      this.context = context
    }
    if (event.seq <= this.seq) return
    this.seq = event.seq
    const correction = event.severity === 'alert' || event.severity === 'adjust'
    const lost = event.tracking !== 'tracking'
    const priority = lost ? 3 : correction ? 4 : event.completion?.correct ? 1 : 0
    // Stop a stale correction immediately. Never wait for a timer to expire after recovery.
    if (
      this.current &&
      (lost !== (this.current.priority === 3) ||
        (this.current.priority === 4 && (!correction || this.current.message !== event.message)) ||
        priority > this.current.priority)
    )
      this.clear()
    if (this.pending && this.pending.message !== event.message) {
      clearTimeout(this.timeout)
      this.pending = undefined
    }
    if (!priority || event.expires <= Date.now() || this.ready() !== 'Ready') {
      if (!this.current) this.emit(this.ready())
      if (!priority) this.lastKey = ''
      return
    }
    const key = priority + '|' + event.message
    if (this.current?.message === event.message || key === this.lastKey) return
    if (this.pending?.message === event.message) {
      this.pending.expires = event.expires
      return
    }
    const cue = { message: event.message, priority, expires: event.expires }
    const gap =
      priority === 1 ? Math.max(this.settings.cooldown * 1000, 12000) : this.settings.cooldown * 1000
    // A celebration or test tone must never suppress the next corrective cue.
    const supersedes = priority > this.lastPriority && priority >= 3
    const wait = Math.max(
      priority === 3 ? 450 : 0,
      supersedes ? 0 : gap - (Date.now() - this.lastSpoken),
    )
    if (priority === 1 && (wait > 0 || this.current)) return
    if (wait > 0 || this.current) {
      this.pending = cue
      clearTimeout(this.timeout)
      this.timeout = setTimeout(() => this.drain(), Math.max(10, wait))
    } else this.play(cue)
  }
  private drain() {
    if (this.current || !this.pending) return
    const cue = this.pending
    this.pending = undefined
    if (cue.expires > Date.now()) this.play(cue)
  }
  private play(cue: Cue) {
    if (this.ready() !== 'Ready') {
      this.emit(this.ready())
      return
    }
    const voices = localVoices()
    const voice = voices.find((v) => v.voiceURI === this.settings.voice) ?? voices[0]
    if (!voice) {
      this.emit('Text only')
      return
    }
    const token = ++this.generation
    const done = (blocked: boolean) => {
      if (token !== this.generation) return
      clearTimeout(this.watchdog)
      this.current = undefined
      this.utterance = undefined
      this.failed = blocked
      this.emit(this.ready())
      this.drain()
    }
    try {
      const u = new SpeechSynthesisUtterance(cue.message)
      u.voice = voice
      u.lang = voice.lang
      u.volume = this.settings.volume
      u.rate = this.settings.rate
      u.onstart = () => {
        if (token === this.generation) this.emit('Speaking')
      }
      u.onend = () => done(false)
      u.onerror = () => done(true)
      this.utterance = u
      this.current = cue
      this.lastSpoken = Date.now()
      this.lastPriority = cue.priority
      this.lastKey = cue.priority + '|' + cue.message
      this.watchdog = setTimeout(() => {
        if (token === this.generation) {
          this.failed = true
          this.clear()
          this.emit(this.ready())
        }
      }, 12000)
      window.speechSynthesis.speak(u)
    } catch {
      done(true)
    }
  }
}
