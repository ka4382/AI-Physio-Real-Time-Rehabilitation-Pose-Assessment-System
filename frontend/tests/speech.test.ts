import { beforeEach, afterEach, vi, it, expect } from 'vitest'
import { SpeechCoach, localVoices } from '../src/feedback/speech'
import type { AudioPrefs, EventState } from '../src/types'

const prefs: AudioPrefs = { muted: false, volume: 0.5, rate: 1.1, cooldown: 3, voice: 'A' }
class Utterance {
  onstart?: () => void
  onend?: () => void
  onerror?: () => void
  constructor(public text: string) {}
}
let seq = 0
function event(patch: Partial<EventState> = {}): EventState {
  const timestamp = Date.now()
  return {
    id: String(++seq),
    seq,
    session: 'a',
    exercise: 'squat',
    timestamp,
    expires: timestamp + 800,
    severity: 'adjust',
    message: 'Keep your torso more upright.',
    affected: [23],
    phase: 'down',
    tracking: 'tracking',
    confidence: 0.89,
    posture: 'adjust',
    completion: null,
    progress: 0,
    held: 0,
    rule: '',
    ...patch,
  }
}
const neutral = () => event({ severity: 'guidance', message: 'Stand ready.', posture: 'unscored' })
const lost = () =>
  event({ tracking: 'missing', message: 'Step into view.', severity: 'neutral', posture: 'unavailable' })
const complete = () =>
  event({
    severity: 'success',
    message: 'Nice work.',
    posture: 'in_range',
    completion: { correct: true, issue: null, peak: 89, side: 'left', seconds: null },
  })
const calls = vi.fn((u: Utterance) => u.onstart?.())
const cancel = vi.fn()
const status = vi.fn()
const voices = [
  { voiceURI: 'remote', lang: 'en', localService: false },
  { voiceURI: 'B', lang: 'fr', localService: true },
  { voiceURI: 'A', lang: 'en-GB', localService: true },
]
let coach: SpeechCoach
beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', { speak: calls, cancel, getVoices: () => voices })
  coach = new SpeechCoach(prefs, status)
})
afterEach(() => {
  coach.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
it('only uses on-device voices and passes the chosen voice, language, speed and volume', () => {
  expect(localVoices().map((v) => v.voiceURI)).toEqual(['A', 'B'])
  coach.refresh({ ...prefs, voice: 'B' })
  coach.test()
  expect(calls.mock.calls[0][0]).toMatchObject({ voice: voices[1], lang: 'fr', volume: 0.5, rate: 1.1 })
  expect(status).toHaveBeenLastCalledWith('Speaking')
  calls.mock.calls[0][0].onend?.()
  expect(status).toHaveBeenLastCalledWith('Ready')
})
it('does not repeat a persistent correction after the utterance or cooldown ends', () => {
  coach.accept(event())
  calls.mock.calls[0][0].onend?.()
  for (let i = 0; i < 200; i++) {
    vi.advanceTimersByTime(40)
    coach.accept(event())
  }
  expect(calls).toHaveBeenCalledTimes(1)
  coach.accept(neutral())
  coach.accept(event())
  expect(calls).toHaveBeenCalledTimes(2)
})
it('prioritizes a correction even when a celebration has just started', () => {
  coach.accept(complete())
  const lateEnd = calls.mock.calls[0][0].onend
  coach.accept(event())
  expect(cancel).toHaveBeenCalledOnce()
  expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(calls.mock.invocationCallOrder[1])
  expect(calls.mock.calls[1][0].text).toBe(event().message)
  lateEnd?.()
  expect(status).toHaveBeenLastCalledWith('Speaking')
})
it('clears a stale correction on recovery and suppresses queued or expired cues', () => {
  coach.accept(event())
  coach.accept(neutral())
  expect(cancel).toHaveBeenCalledOnce()
  coach.accept(event({ message: 'Check depth.' }))
  vi.advanceTimersByTime(3100)
  expect(calls).toHaveBeenCalledOnce()
  coach.accept(event({ expires: Date.now() - 1 }))
  expect(calls).toHaveBeenCalledOnce()
})
it('keeps only the current correction and respects the configured cooldown', () => {
  coach.accept(event())
  coach.accept(event({ message: 'Slow down.' }))
  for (let i = 0; i < 5; i++) {
    vi.advanceTimersByTime(500)
    coach.accept(event({ message: 'Reset stance.' }))
  }
  expect(calls).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(500)
  expect(calls).toHaveBeenCalledTimes(2)
  expect(calls.mock.calls[1][0].text).toBe('Reset stance.')
})
it('ignores a brief loss, announces persistent loss once and immediately recovers', () => {
  coach.accept(lost())
  vi.advanceTimersByTime(180)
  coach.accept(neutral())
  vi.advanceTimersByTime(600)
  expect(calls).not.toHaveBeenCalled()
  coach.accept(lost())
  vi.advanceTimersByTime(450)
  expect(calls.mock.calls[0][0].text).toBe('Step into view.')
  coach.accept(neutral())
  expect(cancel).toHaveBeenCalledOnce()
  coach.accept(event())
  expect(calls).toHaveBeenCalledTimes(2)
})
it('does not allow an old frame or duplicated sequence to supersede a newer cue', () => {
  const older = lost()
  const correction = event()
  coach.accept(correction)
  coach.accept(older)
  coach.accept(correction)
  expect(cancel).not.toHaveBeenCalled()
  expect(calls).toHaveBeenCalledOnce()
})
it.each([{ muted: true }, { volume: 0 }])('immediately cancels on mute %j', (patch) => {
  coach.accept(event())
  coach.refresh({ ...prefs, ...patch })
  expect(cancel).toHaveBeenCalledOnce()
  coach.test()
  expect(calls).toHaveBeenCalledOnce()
  expect(status).toHaveBeenLastCalledWith('Muted')
  coach.refresh(prefs)
  coach.test()
  expect(calls).toHaveBeenCalledTimes(2)
})
it.each([{ session: 'b' }, { exercise: 'plank' }])(
  'drops the previous context and delayed loss on %j',
  (patch) => {
    coach.accept(lost())
    coach.accept(event({ ...patch, seq: 1 }))
    vi.advanceTimersByTime(4000)
    expect(calls).toHaveBeenCalledOnce()
    expect(calls.mock.calls[0][0].text).toBe(event().message)
  },
)
it('leaves no timer, active speech or queue after pause or exit', () => {
  coach.accept(event())
  coach.accept(lost())
  coach.stop()
  expect(vi.getTimerCount()).toBe(0)
  vi.advanceTimersByTime(20000)
  expect(calls).toHaveBeenCalledOnce()
  expect(status).toHaveBeenLastCalledWith('Ready')
})
it('suppresses repeated praise, even across a new movement', () => {
  coach.accept(complete())
  calls.mock.calls[0][0].onend?.()
  vi.advanceTimersByTime(3500)
  coach.accept(neutral())
  coach.accept(complete())
  expect(calls).toHaveBeenCalledOnce()
})
it.each([
  undefined,
  { getVoices: () => [voices[0]] },
  {
    getVoices: () => {
      throw Error()
    },
  },
])('falls back to text if no local voice is available', (mock) => {
  vi.stubGlobal('speechSynthesis', mock)
  coach.test()
  coach.accept(event())
  expect(calls).not.toHaveBeenCalled()
  expect(status).toHaveBeenLastCalledWith('Text only')
})
it('recovers from a blocked playback after a user-initiated test', () => {
  calls.mockImplementationOnce(() => {
    throw Error('blocked')
  })
  coach.accept(event())
  expect(status).toHaveBeenLastCalledWith('Playback blocked')
  coach.test()
  expect(status).toHaveBeenLastCalledWith('Speaking')
  calls.mock.calls[1][0].onerror?.()
  expect(status).toHaveBeenLastCalledWith('Playback blocked')
})
it('cancels an engine that never fires its completion event', () => {
  coach.accept(event())
  vi.advanceTimersByTime(12000)
  expect(cancel).toHaveBeenCalledOnce()
  expect(status).toHaveBeenLastCalledWith('Playback blocked')
})
