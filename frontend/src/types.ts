export type Point = [number, number, number]
export type Pose = (Point | null)[]
export type Side = 'left' | 'right'
export type Mode = 'camera' | 'demo'
export type Exercise = {
  id: string
  name: string
  category: string
  difficulty: string
  region: string
  focus: string
  kind: 'rep' | 'hold' | 'motion' | 'guided'
  timed: boolean
  assessment: string
  limit: string
  tip: string
  camera: string
  steps: string[]
  landmarks: number[]
  preview: Pose[]
  rule: {
    metric: string
    start: number
    target: number
    band: [number, number] | null
    secondary: string | null
    alternate: boolean
  }
}
export type Step = { exercise: string; side: Side; target: number; sets: number; rest: number }
export type Plan = { title: string; steps: Step[] }
export type Preferences = { favorites: string[]; routines: Plan[] }
export type Profile = {
  id: string
  guest: boolean
  name: string | null
  email: string | null
  phone: string | null
  age: number | null
  dob: string | null
  height: number | null
  weight: number | null
  preferences: Preferences
}
export type Outcome = {
  correct: boolean | null
  peak: number | null
  seconds: number | null
  issue: string | null
  side: Side | null
}
export type Totals = { seconds: number; reps: number; correct: number; unassessed: number; hold: number }
export type Part = Totals & {
  exercise: string
  name: string
  step: number
  number: number
  target: number | null
  done: boolean
  timed: boolean
  issues: Record<string, number>
  events?: Outcome[]
}
export type Run = Plan &
  Totals & {
    id: string
    created: string
    started: string | null
    ended: string | null
    mode: Mode | 'legacy'
    parts: Part[]
  }
export type EventState = {
  id: string
  session: string
  exercise: string
  seq: number
  timestamp: number
  expires: number
  severity: 'guidance' | 'adjust' | 'alert' | 'neutral' | 'success'
  message: string
  affected: number[]
  phase: string
  tracking: string
  confidence: number
  posture: 'unavailable' | 'adjust' | 'in_range' | 'unscored'
  completion: Outcome | null
  progress: number
  held: number
  rule: string
}
export type Scenario = 'auto' | 'good' | 'fault' | 'partial' | 'lost'
export type State = {
  kind: 'state'
  ack: number
  status: 'setup' | 'countdown' | 'learning' | 'running' | 'rest' | 'paused' | 'finished'
  step: Step
  index: number
  stepCount: number
  set: number
  side: Side
  needed: number[]
  axes: [number, number, number][]
  count: number
  correct: number
  seconds: number
  remaining: number
  ready: boolean
  canChangeSide: boolean
  scenario: Scenario
  event: EventState
  angles: Record<string, number>
  points: Pose
  width: number
  height: number
}
export type Command =
  | { kind: 'start' | 'pause' | 'resume' | 'reset' | 'end' | 'skip' | 'retry' }
  | { kind: 'switch'; step: Step }
  | { kind: 'side'; side: Side }
  | { kind: 'scenario'; scenario: Scenario }
export type Frame = { kind: 'frame'; width?: number; height?: number; points?: Pose }
export type AudioPrefs = {
  muted: boolean
  volume: number
  rate: number
  voice: string
  cooldown: number
}
export type Options = AudioPrefs & {
  theme: 'light' | 'dark'
  reduced: boolean
  large: boolean
  mirror: boolean
  camera: string
  overlay: boolean
}
export type Timing = {
  fps: number
  latency: number | null
  roundtrip: number
  init: number | null
  capture: number | null
}
