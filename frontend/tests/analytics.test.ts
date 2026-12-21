import { describe, it, expect } from 'vitest'
import { sum, groupRuns, exerciseOnly, comparable, frequencies, offset, isoDay } from '../src/analytics'
import { rate, percent, fmt } from '../src/ui'
import type { Part, Run } from '../src/types'

const squat: Part = {
  exercise: 'squat',
  name: 'Squat',
  step: 0,
  number: 1,
  target: 2,
  done: true,
  timed: false,
  issues: { 'Check depth': 1 },
  reps: 2,
  correct: 1,
  unassessed: 0,
  seconds: 6,
  hold: 0,
}
const plank: Part = {
  ...squat,
  exercise: 'plank',
  name: 'Plank',
  step: 1,
  timed: true,
  issues: {},
  reps: 0,
  correct: 0,
  hold: 2,
  seconds: 2,
}
const mobility: Part = {
  ...squat,
  exercise: 'calf_raise',
  name: 'Calf raise',
  step: 2,
  correct: 0,
  unassessed: 2,
  issues: {},
}
function session(id: string, date: string, parts: Part[] = [squat, plank, mobility]): Run {
  const ended = new Date(date + 'T12:00:00').toISOString()
  return {
    id,
    mode: 'camera',
    created: ended,
    ended,
    started: ended,
    title: 'Test',
    steps: parts.map((p) => ({ exercise: p.exercise, side: 'left', target: 2, sets: 1, rest: 0 })),
    parts,
    ...sum(parts),
  }
}
describe('analytics', () => {
  const runs = [
    session('new', '2026-01-05'),
    session('old', '2025-12-31'),
    session('prior', '2026-01-01'),
  ]
  it('groups local calendar days and Monday weeks across year boundaries', () => {
    expect(groupRuns(runs, 'day').map((p) => p.date)).toEqual(['2025-12-31', '2026-01-01', '2026-01-05'])
    expect(groupRuns(runs, 'week').map((p) => [p.date, p.count])).toEqual([
      ['2025-12-29', 2],
      ['2026-01-05', 1],
    ])
    expect(groupRuns(runs, 'month').map((p) => [p.date, p.reps])).toEqual([
      ['2025-12', 4],
      ['2026-01', 8],
    ])
    expect(isoDay(offset(-1, new Date(2024, 2, 1)))).toBe('2024-02-29')
  })
  it('excludes unscored cycles and holds from form while retaining their time', () => {
    expect(groupRuns(runs, 'week')[0]).toMatchObject({
      reps: 8,
      correct: 2,
      unassessed: 4,
      hold: 4,
      seconds: 28,
      form: 50,
    })
    expect(rate(mobility)).toBeNull()
    expect(percent(rate(plank))).toBe('—')
    expect(fmt(61.9)).toBe('01:01')
    expect(rate({ ...squat, correct: 0 })).toBe(0)
  })
  it('computes a weighted proportion instead of averaging percentages', () => {
    expect(rate(sum([squat, { ...squat, reps: 8, correct: 8 }]))).toBe(90)
  })
  it('filters by individual set without changing the saved plan', () => {
    expect(exerciseOnly(runs, 'plank')[0]).toMatchObject({ reps: 0, correct: 0, seconds: 2, hold: 2 })
    expect(exerciseOnly(runs, 'unknown')).toEqual([])
    expect(exerciseOnly(runs, '')).toEqual(runs)
    expect(runs[0].parts).toHaveLength(3)
  })
  it('excludes a setup-only session or unused step without dropping real work', () => {
    const setup = { ...squat, reps: 0, correct: 0, seconds: 0, done: false, issues: {} }
    const empty = session('setup', '2026-01-01', [setup])
    const mixed = session('mixed', '2026-01-02', [setup, plank])
    expect(exerciseOnly([empty, mixed], '')).toHaveLength(1)
    expect(exerciseOnly([mixed], 'squat')).toEqual([])
    expect(exerciseOnly([mixed], 'plank')[0].hold).toBe(2)
    expect(mixed.parts).toHaveLength(2)
    expect(comparable(session('active', '2026-01-03', [squat]), empty)).toBe(false)
  })
  it('compares only earlier finished sessions with matching source, side and targets', () => {
    const [newer, older] = runs
    expect(comparable(newer, older)).toBe(true)
    expect(comparable(older, newer)).toBe(false)
    expect(comparable(newer, { ...older, ended: null })).toBe(false)
    expect(comparable(newer, { ...older, mode: 'demo' })).toBe(false)
    expect(
      comparable(newer, { ...older, steps: older.steps.map((x) => ({ ...x, side: 'right' })) }),
    ).toBe(false)
    expect(comparable(newer, { ...older, steps: older.steps.map((x) => ({ ...x, target: 7 })) })).toBe(
      false,
    )
  })
  it('aggregates identical corrections, sorted by frequency', () => {
    expect(frequencies([squat, { ...squat, issues: { 'Slow down': 3 } }, squat])).toEqual([
      ['Slow down', 3],
      ['Check depth', 2],
    ])
  })
})
