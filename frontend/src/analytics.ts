import type { Part, Run, Totals } from './types'
import { rate } from './ui'
export function sum(items: Totals[]): Totals {
  const out = { reps: 0, correct: 0, unassessed: 0, seconds: 0, hold: 0 }
  for (const item of items) for (const k of Object.keys(out) as (keyof Totals)[]) out[k] += item[k]
  return out
}
export const isoDay = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
export const offset = (days: number, from = new Date()) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
export const day = (w: Run) => isoDay(new Date(w.ended || w.created))
export function groupRuns(runs: Run[], period: 'day' | 'week' | 'month') {
  const map = new Map<string, Run[]>()
  for (const w of runs) {
    const when = new Date(w.ended || w.created)
    const id =
      period === 'day'
        ? day(w)
        : period === 'week'
          ? isoDay(offset(-((when.getDay() + 6) % 7), when))
          : day(w).slice(0, 7)
    map.set(id, [...(map.get(id) ?? []), w])
  }
  return [...map]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, sessions]) => {
      const totals = sum(sessions)
      return {
        date,
        count: sessions.length,
        ...totals,
        seconds: Math.round(totals.seconds),
        form: rate(totals),
      }
    })
}
// Closing setup or switching before a set starts creates a history record only.
export const hasActivity = (item: Totals) => item.seconds > 0 || item.reps > 0 || item.hold > 0

export function exerciseOnly(runs: Run[], id: string) {
  return runs.flatMap((w) => {
    const parts = w.parts.filter((p) => (!id || p.exercise === id) && hasActivity(p))
    if (!parts.length) return []
    return [id ? { ...w, parts, ...sum(parts) } : { ...w, parts }]
  })
}
export function comparable(a: Run, b: Run) {
  if (
    a.mode !== b.mode ||
    !hasActivity(a) ||
    !hasActivity(b) ||
    a.id === b.id ||
    !a.ended ||
    !b.ended ||
    new Date(b.ended) >= new Date(a.ended)
  )
    return false
  if (a.mode === 'legacy') return a.parts[0]?.exercise === b.parts[0]?.exercise
  return (
    a.steps.length === b.steps.length &&
    a.steps.every(
      (s, i) =>
        s.exercise === b.steps[i].exercise &&
        s.side === b.steps[i].side &&
        s.sets === b.steps[i].sets &&
        s.target === b.steps[i].target,
    )
  )
}
export function frequencies(parts: Part[]) {
  const map = new Map<string, number>()
  for (const p of parts) for (const [k, n] of Object.entries(p.issues)) map.set(k, (map.get(k) ?? 0) + n)
  return [...map].sort((a, b) => b[1] - a[1])
}
