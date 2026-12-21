import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Code2,
  Eye,
  EyeOff,
  FlaskConical,
  Focus,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Repeat2,
  RotateCcw,
  ScanLine,
  SkipForward,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useLoad, useStudio } from '../state'
import { newStep, runPath } from '../api'
import { Brand, Confirm, Dialog, fmt, Loader, Numbers } from '../ui'
import { joint, Skeleton } from '../vision/Skeleton'
import { LiveConnection } from '../vision/stream'
import { listCameras } from '../vision/camera'
import type { Exercise, Run, Scenario, State, Step, Timing } from '../types'

export default function Live() {
  const { id = '' } = useParams()
  const { data, error, retry } = useLoad<Run>(runPath(id))
  if (!data)
    return (
      <main className="wrap">
        <Link to="/history" className="text-btn">
          <ArrowLeft />
          History
        </Link>
        <Loader error={error} retry={retry} />
      </main>
    )
  return <SessionView key={data.id} run={data} />
}

const color = {
  guidance: '#86c0ff',
  neutral: '#c6d2dc',
  adjust: '#ffca73',
  alert: '#ff807d',
  success: '#55efbd',
}
const feedback = {
  guidance: 'Coach cue',
  neutral: 'Tracking',
  adjust: 'Adjustment',
  alert: 'Check form',
  success: 'In range',
}

function Inspection({ state: s, timing: t, ex }: { state: State; timing: Timing; ex: Exercise }) {
  const ms = (n: number | null) => (n === null ? '—' : n.toFixed(1) + ' ms')
  return (
    <section className="panel inspector">
      <div className="row between">
        <h2>Assessment details</h2>
        <span className="tag">{s.points.filter(Boolean).length} visible</span>
      </div>
      <div className="data-grid">
        <div>
          <small>Processed FPS</small>
          <strong>{t.fps || '—'}</strong>
        </div>
        <div>
          <small>Model inference</small>
          <strong>{t.latency == null ? 'Simulated' : ms(t.latency)}</strong>
        </div>
        <div>
          <small>Server round trip</small>
          <strong>{ms(t.roundtrip)}</strong>
        </div>
        <div>
          <small>Visibility floor</small>
          <strong>{Math.round(s.event.confidence * 100)}%</strong>
        </div>
        {t.init !== null && (
          <>
            <div>
              <small>Model startup</small>
              <strong>{ms(t.init)}</strong>
            </div>
            <div>
              <small>Camera startup</small>
              <strong>{ms(t.capture)}</strong>
            </div>
          </>
        )}
        <div>
          <small>Current phase</small>
          <strong>{s.event.phase}</strong>
        </div>
        <div>
          <small>Event number</small>
          <strong>{s.event.seq}</strong>
        </div>
      </div>
      <p>
        <b>Applied rule</b> · {s.event.rule || ex.assessment}
      </p>
      <p>
        <b>Observation</b> · {s.event.message}
      </p>
      <details>
        <summary>
          Landmark coordinates
          <ChevronDown />
        </summary>
        <div className="scroll-table">
          <table>
            <thead>
              <tr>
                <th>Point</th>
                <th>X</th>
                <th>Y</th>
                <th>Visibility</th>
              </tr>
            </thead>
            <tbody>
              {s.points.map(
                (p, i) =>
                  p && (
                    <tr key={i}>
                      <td>{joint(i)}</td>
                      <td>{p[0].toFixed(3)}</td>
                      <td>{p[1].toFixed(3)}</td>
                      <td>{Math.round(p[2] * 100)}%</td>
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

function SwitchForm({
  ex,
  change,
  close,
}: {
  ex: Exercise
  change: (step: Step) => void
  close: () => void
}) {
  const { exercises } = useStudio()
  const [step, setStep] = useState(newStep(exercises.find((e) => e.id !== ex.id)!))
  const chosen = exercises.find((e) => e.id === step.exercise)!
  return (
    <Dialog title="Switch exercise" close={close}>
      <p>
        Keep completed work and replace the remaining plan. The next exercise starts with a new setup.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          change(step)
        }}
      >
        <label>
          Next exercise
          <select
            value={step.exercise}
            onChange={(e) => setStep(newStep(exercises.find((x) => x.id === e.target.value)!))}
          >
            {exercises
              .filter((e) => e.id !== ex.id)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </label>
        <Numbers step={step} onChange={setStep} ex={chosen} />
        <button className="primary">Confirm switch</button>
      </form>
    </Dialog>
  )
}

function SessionView({ run }: { run: Run }) {
  const { exercises, prefs, setPrefs, audio, speak, notify } = useStudio()
  const demo = run.mode === 'demo'
  const nav = useNavigate()
  const video = useRef<HTMLVideoElement>(null),
    root = useRef<HTMLDivElement>(null)
  const channel = useRef<LiveConnection | null>(null)
  const [state, setState] = useState<State>()
  const [error, setError] = useState(''),
    [note, setNote] = useState('Connecting to your local studio…')
  const [attempt, retry] = useState(0)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [inspect, toggleInspect] = useState(false),
    [full, setFull] = useState(false),
    [focus, setFocus] = useState(false)
  const [modal, setModal] = useState<'reset' | 'switch' | 'end' | ''>('')
  const [timing, setTiming] = useState<Timing>({
    fps: 0,
    latency: null,
    roundtrip: 0,
    init: null,
    capture: null,
  })
  const [expired, setExpired] = useState(false)
  const station = useRef(0)
  const cameras = useCallback(() => {
    void listCameras()
      .then(setDevices)
      .catch(() => setDevices([]))
  }, [])
  useEffect(() => {
    if (run.ended) {
      nav('/session/' + run.id, { replace: true })
      return
    }
    const connection = new LiveConnection(run.id, demo, speak, {
      state: (s) => {
        station.current =
          ['running', 'learning', 'countdown'].includes(s.status) || (s.status === 'setup' && s.ready)
            ? s.event.expires
            : 0
        setExpired(false)
        setState(s)
        if (demo) setNote('')
      },
      finish: () => nav('/session/' + run.id, { replace: true }),
      fail: (reason) => {
        setError(reason)
        setNote('')
        setState(undefined)
      },
      note: setNote,
      timing: setTiming,
      devices: cameras,
    })
    const expire = setInterval(() => {
      if (station.current && Date.now() >= station.current) {
        setExpired(true)
        speak.stop()
        station.current = 0
      }
    }, 50)
    channel.current = connection
    connection.open(video.current!, prefs.camera)
    if (!demo) {
      cameras()
      navigator.mediaDevices?.addEventListener?.('devicechange', cameras)
    }
    return () => {
      clearInterval(expire)
      connection.close()
      channel.current = null
      navigator.mediaDevices?.removeEventListener?.('devicechange', cameras)
    }
  }, [attempt, run.id, run.ended, demo, speak, nav, prefs.camera, cameras])
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement))
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) setFull(false)
    }
    document.addEventListener('fullscreenchange', on)
    window.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', on)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (full) setFull(false)
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen()
      else setFull(true)
    } catch {
      setFull(!full)
    }
  }
  const reconnect = () => {
    setState(undefined)
    setNote('Reconnecting…')
    setError('')
    retry((v) => v + 1)
  }
  const send = (kind: 'pause' | 'resume' | 'reset' | 'start' | 'end' | 'skip') => {
    channel.current?.send({ kind })
    setModal('')
  }
  const confirm = (what: 'reset' | 'switch' | 'end') => {
    if (state && ['running', 'countdown', 'learning'].includes(state.status)) send('pause')
    setModal(what)
  }
  const step = state?.step ?? run.steps[run.parts.at(-1)?.step ?? 0]
  const ex = exercises.find((x) => x.id === step.exercise)!
  if (!ex)
    return (
      <main className="wrap">
        <Loader error="This exercise is no longer in the catalog." />
      </main>
    )
  const status = state?.status ?? 'setup'
  const active = status === 'running',
    paused = status === 'paused',
    rest = status === 'rest',
    setup = status === 'setup',
    learning = status === 'learning'
  const timed = ex.timed
  const event = state?.event
  const stale = expired && !paused && !rest
  const waiting = !!error || !!note || stale
  const tracked = event?.tracking === 'tracking' && !waiting
  const message =
    error ||
    note ||
    (stale ? 'Waiting for fresh landmarks…' : rest ? 'Rest before the next set.' : event?.message)
  const severity = tracked && !rest ? event!.severity : 'neutral'
  const count = state?.count ?? 0
  const held = active && !waiting ? (event?.held ?? 0) : 0
  const progress = Math.min(1, (timed ? held : count) / step.target)
  const voiceMissing = audio === 'Text only' || audio === 'Playback blocked'
  const toggled = prefs.muted || prefs.volume === 0
  const scenario = state?.scenario ?? 'auto'
  const changeCamera = (id: string) => {
    setState(undefined)
    setError('')
    setNote('Switching camera…')
    setPrefs({ camera: id })
  }
  return (
    <div ref={root} className={'live-page' + (full ? ' full' : '') + (focus ? ' focus' : '')}>
      <header className="live-head">
        <Brand />
        <div className="live-title">
          <h1>{ex.name}</h1>
          <span className="tag">
            {demo ? (
              <>
                <FlaskConical />
                Simulation
              </>
            ) : (
              'Camera'
            )}
          </span>
        </div>
        <div className="actions">
          <button
            className="icon"
            title="Focus mode"
            aria-label="Focus mode"
            aria-pressed={focus}
            onClick={() => setFocus(!focus)}
          >
            <Focus />
          </button>
          <button
            className="icon"
            title="Fullscreen"
            aria-label="Fullscreen"
            aria-pressed={full}
            onClick={() => void fullscreen()}
          >
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
          <Link className="text-btn" to={'/history?mode=' + run.mode} title="Save and exit">
            Save & exit
          </Link>
        </div>
      </header>
      <main id="content" className="live-body">
        <div className="stage-col">
          <div className={'viewfinder' + (demo ? ' grid-back' : '')} data-testid="viewport">
            <div className={'scene' + (!demo && prefs.mirror ? ' mirrored' : '')}>
              <video ref={video} muted playsInline aria-label="Live camera preview" hidden={demo} />
              {tracked && state && (prefs.overlay || demo) && (
                <Skeleton
                  figure={demo}
                  points={state.points}
                  width={state.width}
                  height={state.height}
                  required={state.needed}
                  axes={state.axes}
                  affected={event?.affected}
                  accent={color[severity]}
                />
              )}
            </div>
            <div className="view-labels">
              <span className={'tracking' + (tracked ? ' yes' : '')}>
                <ScanLine />
                {tracked
                  ? 'Tracking · ' + Math.round(event!.confidence * 100) + '%'
                  : paused
                    ? 'Paused'
                    : rest
                      ? 'Rest'
                      : error
                        ? 'Unavailable'
                        : 'Positioning'}
              </span>
              <span className="clock">
                <Timer />
                {fmt(state?.seconds ?? 0)}
              </span>
            </div>
            {(!tracked || status === 'countdown' || learning) && (
              <div
                className={'view-info' + (tracked ? ' counter' : '')}
                role={error ? 'alert' : undefined}
              >
                {error ? (
                  <>
                    <CircleAlert />
                    <h2>{message}</h2>
                    <button className="primary" onClick={reconnect}>
                      <RefreshCw />
                      Reconnect
                    </button>
                  </>
                ) : paused ? (
                  <>
                    <Pause />
                    <h2>{message}</h2>
                  </>
                ) : rest ? (
                  <>
                    <strong>{state?.remaining}</strong>
                    <h2>Rest before {ex.name}</h2>
                  </>
                ) : tracked ? (
                  <strong aria-label="Countdown">{state?.remaining}</strong>
                ) : (
                  <>
                    <ScanLine />
                    <h2>{message}</h2>
                  </>
                )}
              </div>
            )}
            <div className="view-bottom">
              <span>
                {demo ? 'Simulated input' : prefs.mirror ? 'Mirrored preview' : 'Camera preview'}
              </span>
              {demo ? (
                <span>No camera used</span>
              ) : (
                <button
                  className="icon"
                  title="Show skeleton"
                  aria-label="Show skeleton"
                  aria-pressed={prefs.overlay}
                  onClick={() => setPrefs({ overlay: !prefs.overlay })}
                >
                  {prefs.overlay ? <Eye /> : <EyeOff />}
                </button>
              )}
            </div>
          </div>
          <div className="live-controls">
            <div className="actions">
              <button
                className="icon"
                disabled={!state || rest}
                onClick={() => confirm('reset')}
                title="Reset this set"
                aria-label="Reset set"
              >
                <RotateCcw />
              </button>
              <button
                className="icon"
                disabled={!state || state.index >= 11}
                onClick={() => confirm('switch')}
                title="Switch exercise"
                aria-label="Switch exercise"
              >
                <Repeat2 />
              </button>
              <button
                className="icon"
                title={toggled ? 'Unmute' : 'Mute'}
                aria-label={toggled ? 'Unmute' : 'Mute'}
                onClick={() => {
                  if (!toggled) speak.stop()
                  setPrefs({ muted: !toggled, volume: prefs.volume || 0.85 })
                }}
              >
                {toggled ? <VolumeX /> : <Volume2 />}
              </button>
            </div>
            {setup ? (
              <button
                className="primary"
                disabled={!state?.ready || waiting}
                onClick={() => send('start')}
              >
                <Play />
                {run.started ? 'Continue set' : 'Start set'}
              </button>
            ) : paused ? (
              <button className="primary" onClick={() => send('resume')}>
                <Play />
                Resume
              </button>
            ) : rest ? (
              <button className="primary" onClick={() => send('skip')}>
                <SkipForward />
                Skip rest
              </button>
            ) : (
              <button className="secondary" onClick={() => send('pause')}>
                <Pause />
                Pause
              </button>
            )}
            <button className="danger secondary" disabled={!state} onClick={() => confirm('end')}>
              <Square />
              End session
            </button>
          </div>
        </div>
        <aside className="coach">
          <section className="panel progress-panel">
            <div className="row between">
              <span className="eyebrow">
                {setup ? 'Setup' : rest ? 'Up next' : 'Set ' + (state?.set ?? 1) + ' of ' + step.sets}
              </span>
              <span className="muted">
                {(state?.stepCount ?? 1) > 1
                  ? 'Exercise ' + ((state?.index ?? 0) + 1) + ' of ' + state?.stepCount
                  : ex.category}
              </span>
            </div>
            <div className="row between">
              <div className="count">
                <strong data-testid="count">{timed ? Math.floor(held) : count}</strong>
                <span>
                  / {step.target} {timed ? 's' : ex.kind === 'motion' ? 'cycles' : 'reps'}
                </span>
              </div>
              <div className="phase">
                <Activity />
                {ex.rule.alternate && tracked && state ? state.side + ' · ' : ''}
                {waiting ? 'Waiting' : rest ? 'Rest' : (event?.phase ?? 'Setup')}
              </div>
            </div>
            <progress max="1" value={progress} aria-label="Target progress" />
            {!timed && ex.kind === 'rep' && count > 0 && (
              <small>
                {state?.correct} of {count} {count === 1 ? 'rep' : 'reps'} in range
              </small>
            )}
            <div className={'cue ' + severity} data-testid="cue" role="status" aria-atomic="true">
              <span>
                {severity === 'success' ? (
                  <CheckCircle2 />
                ) : severity === 'alert' || severity === 'adjust' ? (
                  <CircleAlert />
                ) : (
                  <ScanLine />
                )}
                {feedback[severity]}
              </span>
              <strong>{message}</strong>
              {tracked && !!event?.affected.length && (
                <small>{event.affected.map(joint).join(', ')}</small>
              )}
            </div>
            {tracked && state && (
              <div className="measurements">
                {Object.entries(state.angles).map(([key, v]) => (
                  <div key={key}>
                    <small>{key}</small>
                    <strong>{ex.kind === 'motion' ? v.toFixed(2) + ' ×' : Math.round(v) + '°'}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
          {(setup || learning || paused || rest) && (
            <section className="panel setup-guide">
              <h2>{demo ? 'Practice setup' : 'Camera setup'}</h2>
              <p>{ex.camera}</p>
              {!demo && state?.canChangeSide && (
                <div className="row between">
                  <small>{ex.rule.alternate ? 'First side' : 'Tracked side'}</small>
                  <div className="segmented" role="group" aria-label="Tracked side">
                    {(['left', 'right'] as const).map((side) => (
                      <button
                        key={side}
                        aria-pressed={step.side === side}
                        onClick={() => channel.current?.send({ kind: 'side', side })}
                      >
                        {side === 'left' ? 'Left' : 'Right'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p>{ex.steps[0]}</p>
              <small>Keep in view · {state?.needed.map(joint).join(', ') || 'Checking landmarks'}</small>
              {ex.kind === 'motion' && (
                <small>
                  After the countdown, hold still for one second. Show one full movement over the next
                  four seconds.
                </small>
              )}
              {!demo && (
                <>
                  <label>
                    Camera
                    <select value={prefs.camera} onChange={(e) => changeCamera(e.target.value)}>
                      <option value="">Default camera</option>
                      {devices
                        .filter((d) => d.deviceId)
                        .map((d, i) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || 'Camera ' + (i + 1)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button className="text-btn" onClick={() => setPrefs({ mirror: !prefs.mirror })}>
                    {prefs.mirror ? 'Turn mirroring off' : 'Mirror preview'}
                  </button>
                </>
              )}
            </section>
          )}
          <div className="panel tools">
            {demo && (
              <label>
                Demo movement
                <select
                  aria-label="Demo movement"
                  value={scenario}
                  disabled={!state || learning || rest}
                  onChange={(e) =>
                    channel.current?.send({ kind: 'scenario', scenario: e.target.value as Scenario })
                  }
                >
                  <option value="auto">Automatic sequence</option>
                  <option value="good">
                    {ex.kind === 'rep' || ex.kind === 'hold' ? 'In range' : 'Full movement'}
                  </option>
                  <option value="fault">
                    {ex.kind === 'rep' || ex.kind === 'hold'
                      ? 'Show correction'
                      : ex.kind === 'guided'
                        ? 'Obscured joint'
                        : 'Small movement'}
                  </option>
                  {!timed && <option value="partial">Partial movement</option>}
                  <option value="lost">Tracking lost</option>
                </select>
              </label>
            )}
            <div className="row between">
              <span className="row muted">
                <Volume2 />
                {audio}
              </span>
              <button
                className="text-btn"
                onClick={() => {
                  if (toggled) {
                    notify('Unmute audio before testing.')
                    return
                  }
                  speak.test()
                }}
              >
                Test speaker
              </button>
            </div>
            {voiceMissing && (
              <small>
                {audio === 'Text only'
                  ? 'No local voice available. Follow the on-screen cues.'
                  : 'Playback blocked. Try the speaker test again.'}
              </small>
            )}
            <button className="text-btn" aria-expanded={inspect} onClick={() => toggleInspect(!inspect)}>
              <Code2 />
              {inspect ? 'Hide assessment details' : 'Inspect assessment'}
            </button>
          </div>
          {inspect && state && <Inspection state={state} timing={timing} ex={ex} />}
        </aside>
      </main>
      {modal === 'reset' && (
        <Confirm
          title="Reset this set?"
          detail="Clear this set’s repetitions, timing and corrections. Other sets stay saved."
          confirm="Reset this set"
          close={() => setModal('')}
          accept={() => send('reset')}
        />
      )}
      {modal === 'end' && (
        <Confirm
          title="Finish this session?"
          detail="Your recorded work will be saved to session history."
          confirm="Finish session"
          close={() => setModal('')}
          accept={() => send('end')}
        />
      )}
      {modal === 'switch' && (
        <SwitchForm
          ex={ex}
          close={() => setModal('')}
          change={(step) => {
            channel.current?.send({ kind: 'switch', step })
            setModal('')
          }}
        />
      )}
    </div>
  )
}
