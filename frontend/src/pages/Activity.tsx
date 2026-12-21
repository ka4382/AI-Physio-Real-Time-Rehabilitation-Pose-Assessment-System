import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, ChevronRight, Play, Star, TrendingUp } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useRuns, useStudio } from '../state'
import { day, exerciseOnly, groupRuns, isoDay, offset, sum } from '../analytics'
import {
  Banner,
  dateLabel,
  DemoButton,
  Empty,
  fmt,
  Illustration,
  Loader,
  ModeTabs,
  percent,
  rate,
  RunRow,
  StartButton,
} from '../ui'
import { useMode } from './History'
import type { Run } from '../types'

function Stats({ runs }: { runs: Run[] }) {
  const totals = sum(runs)
  return (
    <div className="metric-grid">
      {[
        ['Sessions', runs.length],
        ['Repetitions', totals.reps],
        ['Active time', fmt(totals.seconds)],
        ['In range', percent(rate(totals))],
        ['Active days', new Set(runs.map(day)).size],
      ].map(([label, value]) => (
        <div className="panel metric" key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
const labels = {
  count: 'Sessions',
  form: 'Form (%)',
  reps: 'Reps',
  seconds: 'Seconds',
  hold: 'Timed work (s)',
}
function Trends({ runs }: { runs: Run[] }) {
  const [period, group] = useState<'day' | 'week' | 'month'>('day')
  const [metric, measure] = useState<keyof typeof labels>('reps')
  const data = groupRuns(runs, period)
  const values = data.map((d) => d[metric]).filter((v): v is number => v !== null)
  return (
    <section className="panel pad stack chart">
      <div className="row between wrap-row">
        <h2 className="row">
          <TrendingUp />
          Activity trends
        </h2>
        <div className="actions">
          <select
            aria-label="Metric"
            value={metric}
            onChange={(e) => measure(e.target.value as keyof typeof labels)}
          >
            {Object.entries(labels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Time interval"
            value={period}
            onChange={(e) => group(e.target.value as typeof period)}
          >
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>
        </div>
      </div>
      {values.length ? (
        <div className="plot">
          <ResponsiveContainer width="100%" height="100%" minWidth={1}>
            <AreaChart data={data} margin={{ left: -17, right: 18, top: 12, bottom: 4 }}>
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity=".34" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" />
              <XAxis
                dataKey="date"
                stroke="var(--muted)"
                axisLine={false}
                tickLine={false}
                dy={8}
                minTickGap={24}
                fontSize={12}
                padding={{ left: 25, right: 25 }}
              />
              <YAxis
                allowDecimals={false}
                stroke="var(--muted)"
                axisLine={false}
                tickLine={false}
                fontSize={12}
                domain={metric === 'form' ? [0, 100] : [0, 'auto']}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--panel)',
                  borderColor: 'var(--line)',
                  borderRadius: 12,
                }}
              />
              <Area
                type="linear"
                dataKey={metric}
                name={labels[metric]}
                isAnimationActive={false}
                stroke="var(--accent)"
                strokeWidth={3}
                fill="url(#fill)"
                dot={{ r: 4, fill: 'var(--accent)' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p>No assessed reps for this selection.</p>
      )}
      <small>
        Only periods with activity are plotted. In-range percentages exclude unassessed cycles and timed
        work.
      </small>
      <details>
        <summary>View data table</summary>
        <div className="scroll-table">
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th>Sessions</th>
                <th>Reps</th>
                <th>Active</th>
                <th>In range</th>
                <th>Timed</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  <td>{d.count}</td>
                  <td>{d.reps}</td>
                  <td>{fmt(d.seconds)}</td>
                  <td>{percent(d.form)}</td>
                  <td>{fmt(d.hold)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
function Calendar({
  runs,
  days = 7,
  end = isoDay(new Date()),
}: {
  runs: Run[]
  days?: number
  end?: string
}) {
  const last = new Date(end + 'T12:00:00')
  const active = Array.from({ length: days }, (_, i) => offset(i - days + 1, last))
  const counts = new Map(groupRuns(runs, 'day').map((entry) => [entry.date, entry.count]))
  return (
    <section className="panel pad stack calendar">
      <div className="row between">
        <h2 className="row">
          <CalendarDays />
          {days === 7 ? 'Last seven days' : 'Consistency'}
        </h2>
        <span className="tag">
          {active.filter((d) => counts.has(isoDay(d))).length} / {days} days
        </span>
      </div>
      <div className="week">
        {active.map((date) => {
          const id = isoDay(date),
            count = counts.get(id) ?? 0
          return (
            <div key={id} className={count ? 'trained' : ''} title={id + ' · ' + count + ' sessions'}>
              <small>{date.toLocaleDateString(undefined, { weekday: 'short' })}</small>
              <span>{date.getDate()}</span>
              <small>{count ? count + '×' : '–'}</small>
            </div>
          )
        })}
      </div>
      <small>
        {active[0].toLocaleDateString()} – {last.toLocaleDateString()} · Finished sessions per day
      </small>
    </section>
  )
}

export function Dashboard() {
  const { profile, exercises } = useStudio()
  const { data, error, retry } = useRuns('camera')
  const completed = exerciseOnly(data?.filter((r) => r.ended) ?? [], '')
  const open = data?.filter((r) => !r.ended)
  const last = exercises.find((ex) => ex.id === completed[0]?.parts.at(-1)?.exercise)
  const quick =
    last ?? exercises.find((ex) => profile.preferences.favorites.includes(ex.id)) ?? exercises[0]
  return (
    <div className="wrap">
      <Banner
        eyebrow="Dashboard"
        title={profile.name ? 'Welcome, ' + profile.name.split(' ')[0] : 'Your movement studio'}
        description="Your camera activity and imported sessions. Simulations have their own history."
      >
        <StartButton />
      </Banner>
      {!data ? (
        <Loader error={error} retry={retry} />
      ) : (
        <>
          {!!open?.length && (
            <div className="panel rows">
              <RunRow run={open[0]} />
            </div>
          )}
          <Stats runs={completed} />
          <div className="split dashboard">
            <Calendar runs={completed} />
            <Link className="panel quick" to={'/exercise/' + quick.id}>
              <Illustration ex={quick} />
              <div>
                <div className="eyebrow">{last ? 'Continue exercise' : 'Quick start'}</div>
                <h2>{quick.name}</h2>
                <small>{quick.focus}</small>
                <strong className="text-btn">
                  <Play />
                  Open exercise
                </strong>
              </div>
            </Link>
          </div>
          {completed.length ? (
            <>
              <Trends runs={completed} />
              <div className="row between section-line">
                <h2>Recent sessions</h2>
                <Link className="text-btn" to="/history">
                  All history
                  <ArrowRight />
                </Link>
              </div>
              <div className="panel rows">
                {completed.slice(0, 5).map((r) => (
                  <RunRow key={r.id} run={r} />
                ))}
              </div>
            </>
          ) : (
            <Empty
              title="Ready for your first session?"
              detail="Your activity chart and recent sets appear here after you finish a camera session."
            >
              <StartButton />
              <DemoButton />
            </Empty>
          )}
        </>
      )}
    </div>
  )
}

function Compare({ runs }: { runs: Run[] }) {
  const [a, setA] = useState(''),
    [b, setB] = useState('')
  const first = runs.find((w) => w.id === a) ?? runs[0]
  const second =
    runs.find((w) => w.id === b && w.id !== first.id) ?? runs.find((w) => w.id !== first.id)!
  return (
    <section className="panel pad stack">
      <h2>Compare sessions</h2>
      <div className="two">
        {[first, second].map((w, i) => (
          <div key={i} className="stack">
            <label>
              Session {i + 1}
              <select value={w.id} onChange={(e) => (i ? setB : setA)(e.target.value)}>
                {runs.map((item, n) => (
                  <option key={item.id} disabled={i === 1 && item.id === first.id} value={item.id}>
                    #{runs.length - n} · {item.title} · {dateLabel(item.ended!)}
                  </option>
                ))}
              </select>
            </label>
            <div className="row between wrap-row">
              <strong>{w.reps} reps</strong>
              <strong>{fmt(w.seconds)}</strong>
              <strong>{percent(rate(w))} in range</strong>
            </div>
            <Link className="text-btn" to={'/session/' + w.id}>
              Review
              <ChevronRight />
            </Link>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Analytics() {
  const [mode, change] = useMode(),
    { data, error, retry } = useRuns(mode)
  const [from, setFrom] = useState(''),
    [until, setUntil] = useState(''),
    [id, select] = useState('')
  const { exercises } = useStudio()
  const complete =
    data?.filter((w) => w.ended && (!from || day(w) >= from) && (!until || day(w) <= until)) ?? []
  const runs = exerciseOnly(complete, id)
  const ids = [...new Set(runs.flatMap((w) => w.parts.map((p) => p.exercise)))]
  return (
    <div className="wrap">
      <Banner
        eyebrow="Activity insights"
        title="Analytics"
        description={
          mode === 'demo'
            ? 'Simulated sessions only. These figures do not measure your movement.'
            : 'Explore your completed sessions.'
        }
      >
        <ModeTabs value={mode} onChange={change} />
      </Banner>
      <div className="filters">
        <label className="flex">
          Exercise
          <select value={id} onChange={(e) => select(e.target.value)}>
            <option value="">All exercises</option>
            {exercises.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" value={from} max={until} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={until} min={from} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <button
          className="secondary"
          onClick={() => {
            setFrom('')
            setUntil('')
            select('')
          }}
        >
          Clear filters
        </button>
      </div>
      {!data ? (
        <Loader error={error} retry={retry} />
      ) : !runs.length ? (
        <Empty
          title="No finished sessions here"
          detail="Change your filters or complete a session to see trends."
        >
          {mode === 'demo' ? <DemoButton /> : <StartButton />}
        </Empty>
      ) : (
        <>
          <Stats runs={runs} />
          <Trends runs={runs} />
          <div className="split">
            <Calendar days={28} runs={runs} end={until || isoDay(new Date())} />
            <section className="panel pad stack">
              <h2 className="row">
                <Star />
                Exercise bests
              </h2>
              <small>Most reps or longest timed interval in a single set, within your selection.</small>
              {ids.map((key) => {
                const parts = runs.flatMap((w) => w.parts).filter((p) => p.exercise === key)
                const inRange = rate(sum(parts))
                return (
                  <div key={key} className="row between">
                    <div>
                      <strong>{parts[0].name}</strong>
                      <small>
                        {parts.length} {parts.length === 1 ? 'set' : 'sets'} ·{' '}
                        {inRange === null ? 'Unscored' : percent(inRange) + ' in range'}
                      </small>
                    </div>
                    <span className="tag">
                      {parts[0].timed
                        ? fmt(Math.max(...parts.map((p) => p.hold)))
                        : Math.max(...parts.map((p) => p.reps)) + ' reps'}
                    </span>
                  </div>
                )
              })}
            </section>
          </div>
          {runs.length >= 2 ? (
            <Compare runs={runs} />
          ) : (
            <p>Complete another session for a side-by-side comparison.</p>
          )}
        </>
      )}
    </div>
  )
}
