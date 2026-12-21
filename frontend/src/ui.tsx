import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  FlaskConical,
  Heart,
  Play,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import type { Exercise, Mode, Run, Step } from './types'
import { useStudio } from './state'
import { Skeleton } from './vision/Skeleton'

export const fmt = (n: number) =>
  Math.floor(n / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  Math.floor(n % 60)
    .toString()
    .padStart(2, '0')
export const dateLabel = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export const kindLabel = {
  rep: 'Rep check',
  hold: 'Timed hold',
  motion: 'Motion count',
  guided: 'Guided time',
}
export const rate = (run: { reps: number; correct: number; unassessed: number }) => {
  const assessed = run.reps - run.unassessed
  return assessed > 0 ? Math.round((run.correct * 100) / assessed) : null
}
export const percent = (value: number | null) => (value === null ? '—' : value + '%')
export const source = (run: Run) =>
  run.mode === 'demo' ? 'Simulation' : run.mode === 'legacy' ? 'Legacy' : 'Camera'

export function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/mark.svg" width="38" height="38" alt="" />
      AI-Physio
    </Link>
  )
}
export function Banner({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <header className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="actions">{children}</div>
    </header>
  )
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="row between">
        <h2 id={id}>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close dialog">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Confirm({
  title,
  detail,
  confirm,
  accept,
  close,
}: {
  title: string
  detail: string
  confirm: string
  accept: () => void
  close: () => void
}) {
  return (
    <Dialog title={title} close={close}>
      <p>{detail}</p>
      <div className="actions end">
        <button className="secondary" onClick={close}>
          Cancel
        </button>
        <button className="destructive" onClick={accept}>
          {confirm}
        </button>
      </div>
    </Dialog>
  )
}
export function Loader({ error, retry }: { error?: string; retry?: () => void }) {
  return error ? (
    <section className="empty panel" role="alert">
      <AlertCircle />
      <h2>Couldn’t load this page</h2>
      <p>{error}</p>
      {retry && (
        <button className="secondary" onClick={retry}>
          <RefreshCw />
          Try again
        </button>
      )}
    </section>
  ) : (
    <div className="loading" role="status" aria-label="Loading">
      <div />
      <div />
      <div />
    </div>
  )
}
export function Empty({
  title,
  detail,
  children,
}: {
  title: string
  detail: string
  children?: ReactNode
}) {
  return (
    <section className="empty panel">
      <span className="symbol">
        <SlidersHorizontal />
      </span>
      <h2>{title}</h2>
      <p>{detail}</p>
      <div className="actions">{children}</div>
    </section>
  )
}
export function StartButton() {
  return (
    <Link className="primary" to="/library">
      Start assessment
      <ArrowRight />
    </Link>
  )
}
export function DemoButton({ small = false }: { small?: boolean }) {
  const { demo, busy } = useStudio()
  return (
    <button className={small ? 'text-btn' : 'secondary'} onClick={demo} disabled={busy}>
      <Play />
      Try demo
    </button>
  )
}
export function ModeTabs({ value, onChange }: { value: Mode; onChange: (v: Mode) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Session source">
      <button aria-pressed={value === 'camera'} onClick={() => onChange('camera')}>
        <Camera />
        My sessions
      </button>
      <button aria-pressed={value === 'demo'} onClick={() => onChange('demo')}>
        <FlaskConical />
        Demo
      </button>
    </div>
  )
}
export function Toggle({
  checked,
  onChange,
  label,
  detail,
}: {
  checked: boolean
  onChange: (b: boolean) => void
  label: string
  detail?: string
}) {
  return (
    <label className="toggle">
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true">
        <Check />
      </i>
    </label>
  )
}
export function Favorite({ id }: { id: string }) {
  const {
    profile: { preferences: p },
    save,
    exercises,
  } = useStudio()
  const active = p.favorites.includes(id)
  return (
    <button
      type="button"
      className={'icon favorite' + (active ? ' active' : '')}
      title={active ? 'Remove favorite' : 'Add favorite'}
      aria-label={'Favorite ' + exercises.find((e) => e.id === id)?.name}
      aria-pressed={active}
      onClick={() =>
        void save({
          ...p,
          favorites: active ? p.favorites.filter((x) => x !== id) : [...p.favorites, id],
        })
      }
    >
      <Heart fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Illustration({ ex, stage = 2 }: { ex: Exercise; stage?: number }) {
  return (
    <div
      className={'illustration ' + ex.category.split(' ')[0].toLowerCase()}
      role="img"
      aria-label={ex.name + ' illustrated position'}
    >
      <Skeleton points={ex.preview[stage]} figure compact required={ex.landmarks} />
    </div>
  )
}

export function Numbers({
  step,
  ex,
  onChange,
}: {
  step: Step
  ex: Exercise
  onChange: (v: Step) => void
}) {
  const field = (name: 'sets' | 'rest' | 'target', label: string, min: number, max: number) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        required
        min={min}
        max={max}
        value={Number.isNaN(step[name]) ? '' : step[name]}
        onChange={(e) => onChange({ ...step, [name]: e.target.valueAsNumber })}
      />
    </label>
  )
  return (
    <div className="inputs">
      {field('sets', 'Sets', 1, 8)}
      {field(
        'target',
        ex.timed ? 'Seconds' : ex.kind === 'motion' ? 'Cycles' : 'Reps',
        1,
        ex.timed ? 300 : 50,
      )}
      {field('rest', 'Rest (s)', 0, 300)}
      <label>
        {ex.rule.alternate ? 'First side' : 'Side'}
        <select
          value={step.side}
          onChange={(e) => onChange({ ...step, side: e.target.value as Step['side'] })}
        >
          <option value="left">Left</option>
          <option value="right">Right</option>
        </select>
      </label>
    </div>
  )
}
export function RunRow({ run }: { run: Run }) {
  return (
    <Link className="run-row" to={(run.ended ? '/session/' : '/live/') + run.id}>
      <span className="symbol">{run.mode === 'demo' ? <FlaskConical /> : <Camera />}</span>
      <div className="flex">
        <strong>{run.title}</strong>
        <small>
          {source(run)} · {dateLabel(run.ended ?? run.created)}
        </small>
      </div>
      <div className="row-stats">
        {run.reps > 0 && <span>{run.reps} reps</span>}
        {run.hold > 0 && <span>{fmt(run.hold)} held</span>}
        <span>{fmt(run.seconds)}</span>
      </div>
      <strong className="accent">{run.ended ? percent(rate(run)) : 'Resume'}</strong>
      <ChevronRight />
    </Link>
  )
}
