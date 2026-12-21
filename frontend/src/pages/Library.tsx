import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronRight,
  Heart,
  Play,
  Search,
  Target,
  TriangleAlert,
} from 'lucide-react'
import { useStudio } from '../state'
import { Banner, Empty, Favorite, Illustration, kindLabel, Numbers } from '../ui'
import { newStep } from '../api'
import type { Exercise, Mode } from '../types'

export function Library() {
  const { exercises, profile } = useStudio()
  const [params, set] = useSearchParams()
  const get = (key: string) => params.get(key) ?? ''
  const change = (key: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(key, v)
    else next.delete(key)
    set(next, { replace: true })
  }
  const choices = (key: 'region' | 'category' | 'difficulty') =>
    [...new Set(exercises.map((e) => e[key]))].sort()
  const filtered = exercises.filter(
    (ex) =>
      (!get('favorites') || profile.preferences.favorites.includes(ex.id)) &&
      (['category', 'region', 'difficulty'] as const).every((k) => !get(k) || ex[k] === get(k)) &&
      [ex.name, ex.category, ex.region, ex.focus]
        .join(' ')
        .toLowerCase()
        .includes(get('search').trim().toLowerCase()),
  )
  return (
    <div className="wrap">
      <Banner
        eyebrow="Movement studio"
        title="Exercise library"
        description="Choose a movement to see the setup, tracking rules and camera limits."
      >
        <Link className="secondary" to="/routines">
          Build a routine
          <ArrowRight />
        </Link>
      </Banner>
      <div className="filters">
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Search exercises or muscles"
            aria-label="Search exercises"
            value={get('search')}
            onChange={(e) => change('search', e.target.value)}
          />
        </label>
        {(['region', 'difficulty'] as const).map((k) => (
          <select
            key={k}
            aria-label={k === 'region' ? 'Body region' : 'Difficulty'}
            value={get(k)}
            onChange={(e) => change(k, e.target.value)}
          >
            <option value="">{k === 'region' ? 'All regions' : 'All levels'}</option>
            {choices(k).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
        <button
          className="secondary"
          aria-pressed={!!get('favorites')}
          onClick={() => change('favorites', get('favorites') ? '' : '1')}
        >
          <Heart />
          Favorites
        </button>
      </div>
      <div className="categories">
        {['', ...choices('category')].map((cat) => (
          <button
            key={cat}
            className="pill"
            aria-pressed={get('category') === cat}
            onClick={() => change('category', cat)}
          >
            {cat || 'All exercises'}
          </button>
        ))}
        <small role="status">
          {filtered.length} {filtered.length === 1 ? 'exercise' : 'exercises'}
        </small>
      </div>
      {!filtered.length ? (
        <Empty title="No matching movements" detail="Try a different keyword or clear your filters.">
          <button className="secondary" onClick={() => set({})}>
            Clear filters
          </button>
        </Empty>
      ) : (
        <div className="library-grid">
          {filtered.map((ex) => (
            <article className="exercise panel" key={ex.id}>
              <Link to={'/exercise/' + ex.id}>
                <Illustration ex={ex} />
                <div className="card-copy">
                  <div className="row between">
                    <span className="eyebrow">{ex.category}</span>
                    <small>{ex.difficulty}</small>
                  </div>
                  <h2>{ex.name}</h2>
                  <p>{ex.focus}</p>
                  <div className="row between">
                    <span className="tag">{kindLabel[ex.kind]}</span>
                    <ChevronRight />
                  </div>
                </div>
              </Link>
              <Favorite id={ex.id} />
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export function Detail() {
  const { id } = useParams()
  const ex = useStudio().exercises.find((item) => item.id === id)
  if (!ex)
    return (
      <div className="wrap">
        <Empty title="Exercise unavailable" detail="This entry isn’t in the local catalog.">
          <Link className="primary" to="/library">
            Open library
          </Link>
        </Empty>
      </div>
    )
  return <ExerciseDetail key={ex.id} ex={ex} />
}

function ExerciseDetail({ ex }: { ex: Exercise }) {
  const { busy, begin } = useStudio()
  const [step, configure] = useState(newStep(ex))
  const [stage, show] = useState(2)
  const submit = (mode: Mode) => void begin({ title: ex.name, steps: [step] }, mode)
  return (
    <div className="wrap">
      <Link className="text-btn" to="/library">
        <ArrowLeft />
        Exercise library
      </Link>
      <Banner
        title={ex.name}
        eyebrow={ex.category + ' · ' + ex.difficulty}
        description={ex.focus + ' · ' + ex.region}
      >
        <Favorite id={ex.id} />
      </Banner>
      <div className="split detail">
        <section className="panel demonstration">
          <Illustration ex={ex} stage={stage} />
          {ex.kind !== 'hold' && (
            <div className="segmented" role="group" aria-label="Illustration stage">
              {['Start', 'Midpoint', ex.kind === 'guided' ? 'End' : 'Target'].map((text, i) => (
                <button key={text} aria-pressed={stage === i} onClick={() => show(i)}>
                  {text}
                </button>
              ))}
            </div>
          )}
          <div className="card-copy">
            <h2>How to move</h2>
            <ol className="steps">
              {ex.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p className="tip">
              <TriangleAlert />
              {ex.tip}
            </p>
          </div>
        </section>
        <div className="stack">
          <form
            className="panel pad stack"
            onSubmit={(e) => {
              e.preventDefault()
              submit(
                (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'demo'
                  ? 'demo'
                  : 'camera',
              )
            }}
          >
            <div className="row between">
              <h2>Session goals</h2>
              <span className="tag">{kindLabel[ex.kind]}</span>
            </div>
            <Numbers ex={ex} step={step} onChange={configure} />
            <p>{ex.assessment}</p>
            <div className="actions">
              <button className="primary" value="camera" disabled={busy}>
                <Camera />
                Camera setup
              </button>
              <button className="secondary" value="demo" disabled={busy}>
                <Play />
                Try demo
              </button>
            </div>
            <small>
              Choose targets that match your own plan. Automated feedback has limits and cannot replace a
              clinician.
            </small>
          </form>
          <section className="panel pad stack">
            <h2 className="row">
              <Camera />
              Camera position
            </h2>
            <p>{ex.camera}</p>
            <h2 className="row">
              <Target />
              What’s measured
            </h2>
            <p>{ex.limit}</p>
          </section>
        </div>
      </div>
    </div>
  )
}
