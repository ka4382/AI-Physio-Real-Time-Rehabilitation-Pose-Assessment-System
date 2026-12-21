import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  Play,
  Search,
  Trash2,
} from 'lucide-react'
import { useLoad, useRuns, useStudio } from '../state'
import { api, info, runPath } from '../api'
import { comparable, day, frequencies, hasActivity } from '../analytics'
import {
  Banner,
  Confirm,
  dateLabel,
  DemoButton,
  Empty,
  fmt,
  Loader,
  ModeTabs,
  percent,
  rate,
  RunRow,
  source,
  StartButton,
} from '../ui'
import type { Mode, Run } from '../types'

export function useMode() {
  const [p, set] = useSearchParams()
  const mode: Mode = p.get('mode') === 'demo' ? 'demo' : 'camera'
  return [mode, (v: Mode) => set({ mode: v }, { replace: true })] as const
}

export function History() {
  const [mode, change] = useMode()
  const { data, error, retry } = useRuns(mode)
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState('all'),
    [from, setFrom] = useState(''),
    [until, setUntil] = useState('')
  const items = data?.filter(
    (run) =>
      (!from || day(run) >= from) &&
      (!until || day(run) <= until) &&
      (filter === 'all' || (filter === 'finished') === !!run.ended) &&
      [run.title, ...run.parts.map((p) => p.name)]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  return (
    <div className="wrap">
      <Banner
        title="Session history"
        eyebrow="Your activity"
        description="Open a session to review its sets or download a report."
      >
        <ModeTabs value={mode} onChange={change} />
      </Banner>
      <div className="filters history-filters">
        <label className="search">
          <Search />
          <input
            type="search"
            value={search}
            aria-label="Search sessions"
            placeholder="Search sessions"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select aria-label="Session status" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="finished">Finished</option>
          <option value="open">In progress</option>
        </select>
        <label>
          From
          <input type="date" value={from} max={until} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={until} min={from} onChange={(e) => setUntil(e.target.value)} />
        </label>
      </div>
      {!items ? (
        <Loader error={error} retry={retry} />
      ) : (
        <>
          <div className="row between section-line">
            <h2>
              {items.length} {items.length === 1 ? 'session' : 'sessions'}
            </h2>
            {data?.some((r) => r.ended) && (
              <a className="text-btn" download href={'/api/export/csv?mode=' + mode}>
                <Download />
                Export all finished CSV
              </a>
            )}
          </div>
          {items.length ? (
            <div className="panel rows">
              {items.map((r) => (
                <div key={r.id} className="history-line">
                  <RunRow run={r} />
                  {!r.ended && (
                    <Link className="text-btn" to={'/session/' + r.id}>
                      Details
                    </Link>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title={data?.length ? 'No sessions match' : 'No sessions yet'}
              detail={
                data?.length
                  ? 'Change the filters to see more sessions.'
                  : 'Your saved sessions will appear here.'
              }
            >
              {data?.length ? (
                <button
                  className="secondary"
                  onClick={() => {
                    setFilter('all')
                    setSearch('')
                    setFrom('')
                    setUntil('')
                  }}
                >
                  Clear filters
                </button>
              ) : mode === 'demo' ? (
                <DemoButton />
              ) : (
                <StartButton />
              )}
            </Empty>
          )}
        </>
      )}
    </div>
  )
}

export function Summary() {
  const { id = '' } = useParams()
  const { data, error, retry } = useLoad<Run>(runPath(id))
  return data ? (
    <Report run={data} />
  ) : (
    <div className="wrap">
      <Link to="/history" className="text-btn">
        <ArrowLeft />
        History
      </Link>
      <Loader error={error} retry={retry} />
    </div>
  )
}

function Report({ run: r }: { run: Run }) {
  const mode = r.mode === 'demo' ? 'demo' : 'camera'
  const { data } = useRuns(mode)
  const { begin, busy, notify } = useStudio()
  const [confirm, ask] = useState(false)
  const navigate = useNavigate()
  const previous = data?.find((w) => comparable(r, w))
  const a = rate(r),
    b = previous ? rate(previous) : null
  const issues = frequencies(r.parts)
  const history = '/history?mode=' + mode
  const path = runPath(r.id)
  const remove = async () => {
    try {
      await api(path, 'DELETE', { confirm: 'DELETE' })
      navigate(history, { replace: true })
      notify('Session deleted.')
    } catch (e) {
      notify(info(e), true)
      ask(false)
    }
  }
  return (
    <div className="wrap">
      <Link className="text-btn" to={history}>
        <ArrowLeft />
        Session history
      </Link>
      <Banner
        eyebrow={source(r) + ' · ' + (r.ended ? 'Session complete' : 'In progress')}
        title={r.title}
        description={dateLabel(r.ended ?? r.created)}
      >
        {!r.ended ? (
          <Link to={'/live/' + r.id} className="primary">
            <Play />
            Resume session
          </Link>
        ) : (
          r.steps.length > 0 && (
            <button
              disabled={busy}
              className="primary"
              onClick={() => void begin({ title: r.title, steps: r.steps }, mode)}
            >
              <Play />
              Restart
            </button>
          )
        )}
        <Link className="secondary" to={'/analytics?mode=' + mode}>
          Analytics
          <ArrowUpRight />
        </Link>
      </Banner>
      {r.mode === 'legacy' && (
        <p className="notice">
          Imported record. Original totals are preserved and can differ from old rep events.
        </p>
      )}
      {r.mode === 'demo' && (
        <p className="notice">
          Simulated landmarks · This session is kept separate from camera activity.
        </p>
      )}
      {r.ended && !hasActivity(r) && (
        <p className="notice">
          No active time or repetitions were recorded. This session stays in history and is excluded from
          activity totals.
        </p>
      )}
      <div className="metric-grid">
        {[
          ['Active time', fmt(r.seconds)],
          ['Repetitions', r.reps],
          ['In range', a === null ? '—' : r.correct + ' / ' + (r.reps - r.unassessed)],
          ['Unassessed', r.unassessed],
          ['Timed work', fmt(r.hold)],
        ].map(([k, v]) => (
          <div key={k} className="panel metric">
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="split">
        <section className="stack">
          <h2>Exercise breakdown</h2>
          {r.parts.map((part, i) => (
            <article key={i} className="panel pad stack">
              <div className="row between">
                <h3>{part.name}</h3>
                <span className="tag">
                  {part.done && <CheckCircle2 />} Set {part.number}
                </span>
              </div>
              <div className="row between">
                <span>
                  {part.timed
                    ? part.hold.toFixed(1) + ' s best interval'
                    : part.reps && part.reps === part.unassessed
                      ? part.reps + (part.reps === 1 ? ' cycle' : ' cycles') + ' · unassessed'
                      : part.reps +
                        (part.reps === 1 ? ' rep' : ' reps') +
                        ' · ' +
                        part.correct +
                        ' in range'}
                </span>
                <span>{fmt(part.seconds)}</span>
              </div>
              {!!part.events?.length && (
                <div className="event-blocks" aria-label="Recorded cycle outcomes">
                  {part.events.map((e, n) => (
                    <i
                      key={n}
                      className={e.correct === null ? 'neutral' : e.correct ? 'good' : 'bad'}
                      title={
                        'Event ' + (n + 1) + ' · ' + (e.issue ?? (e.correct ? 'In range' : 'Unassessed'))
                      }
                    />
                  ))}
                </div>
              )}
              {!!part.events?.length && (
                <details>
                  <summary>
                    {part.timed ? 'Interval details' : 'Rep details'} · {part.events.length}
                  </summary>
                  <div className="scroll-table">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Side</th>
                          <th>Peak</th>
                          <th>Time</th>
                          <th>Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {part.events.map((e, n) => (
                          <tr key={n}>
                            <td>{n + 1}</td>
                            <td>{e.side ?? '—'}</td>
                            <td>{e.peak == null ? '—' : Math.round(e.peak) + '°'}</td>
                            <td>{e.seconds == null ? '—' : e.seconds.toFixed(1) + ' s'}</td>
                            <td>
                              {e.issue ??
                                (e.correct === null ? 'Unassessed' : e.correct ? 'In range' : 'Review')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </article>
          ))}
        </section>
        <aside className="stack">
          <section className="panel pad stack">
            <h2>Form review</h2>
            <strong className="score">{percent(a)}</strong>
            <p>
              {a == null
                ? 'No scored repetitions. Time and movement counts are reported separately.'
                : b === null
                  ? 'Complete another comparable session to measure change.'
                  : (a - b > 0 ? '+' : '') +
                    (a - b) +
                    ' percentage points vs. the previous matching session.'}
            </p>
            {previous && (
              <Link className="text-btn" to={'/session/' + previous.id}>
                Previous session
                <ArrowUpRight />
              </Link>
            )}
            <h3>Frequent corrections</h3>
            {issues.length ? (
              issues.map(([label, n]) => (
                <div key={label} className="row between">
                  <span>{label}</span>
                  <b>{n}×</b>
                </div>
              ))
            ) : (
              <p>No correction events recorded.</p>
            )}
          </section>
          <div className="panel pad stack">
            <h2>Session report</h2>
            <div className="actions">
              <a className="secondary" href={'/api/' + path + '/export/pdf'} download>
                <FileText />
                Export PDF
              </a>
              <a className="secondary" href={'/api/' + path + '/export/csv'} download>
                <Download />
                Export CSV
              </a>
            </div>
            <button onClick={() => ask(true)} className="text-btn danger">
              <Trash2 />
              Delete session
            </button>
          </div>
        </aside>
      </div>
      {confirm && (
        <Confirm
          title="Delete session?"
          detail="Remove the session and all its events from this local profile. This cannot be undone."
          confirm="Delete permanently"
          close={() => ask(false)}
          accept={() => void remove()}
        />
      )}
    </div>
  )
}
