import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { api, bindProfile, info, start } from './api'
import { SpeechCoach, type AudioStatus } from './feedback/speech'
import type { Exercise, Mode, Options, Plan, Preferences, Profile, Run } from './types'
import { CircleAlert, CheckCircle2, RefreshCw, X } from 'lucide-react'

const defaults: Options = {
  theme: 'dark',
  mirror: true,
  overlay: true,
  camera: '',
  muted: false,
  rate: 1,
  volume: 0.85,
  cooldown: 3,
  voice: '',
  reduced: false,
  large: false,
}
function options() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('physio-options') ?? '{}') } as Options
  } catch {
    return defaults
  }
}

interface Studio {
  profile: Profile
  exercises: Exercise[]
  prefs: Options
  setPrefs: (v: Partial<Options>) => void
  update: (p: Profile) => void
  save: (p: Preferences) => Promise<boolean>
  speak: SpeechCoach
  audio: AudioStatus
  notify: (message: string, error?: boolean) => void
  begin: (plan: Plan, mode: Mode) => Promise<void>
  busy: boolean
  demo: () => void
}
const Context = createContext<Studio | null>(null)
export function useStudio() {
  const value = useContext(Context)
  if (!value) throw new Error('Studio provider missing')
  return value
}

export function Provider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>()
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [prefs, configure] = useState<Options>(options)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [notice, setNotice] = useState<{ message: string; error: boolean }>()
  const [audio, setAudio] = useState<AudioStatus>('Ready')
  const [speak] = useState(() => new SpeechCoach(prefs, setAudio))
  const [busy, setBusy] = useState(false)
  const starting = useRef(false)
  const requestId = useRef<{ key: string; id: ReturnType<typeof crypto.randomUUID> } | null>(null)
  const navigate = useNavigate()
  const update = useCallback((user: Profile) => {
    bindProfile(user.id)
    setProfile(user)
  }, [])
  useEffect(() => {
    let gone = false
    async function load() {
      try {
        const initial = () => api<Profile>('bootstrap', 'POST')
        const getProfile = () =>
          navigator.locks ? navigator.locks.request('physio-bootstrap', initial) : initial()
        const [user, catalog] = await Promise.all([getProfile(), api<Exercise[]>('exercises')])
        if (!gone) {
          update(user)
          setExercises(catalog)
        }
      } catch (e) {
        if (!gone) setError(info(e))
      }
    }
    void load()
    return () => {
      gone = true
    }
  }, [attempt, update])
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
    document.documentElement.dataset.reduced = String(prefs.reduced)
    document.documentElement.dataset.large = String(prefs.large)
    try {
      localStorage.setItem('physio-options', JSON.stringify(prefs))
    } catch {
      /* Session-only preferences */
    }
    const refresh = () => speak.refresh(prefs)
    refresh()
    window.speechSynthesis?.addEventListener?.('voiceschanged', refresh)
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', refresh)
  }, [prefs, speak])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(undefined), 4600)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    const onChange = (e: StorageEvent) => {
      if (e.key === 'physio-profile-changed') location.replace('/')
    }
    window.addEventListener('storage', onChange)
    return () => window.removeEventListener('storage', onChange)
  }, [])
  const notify = useCallback((message: string, error = false) => setNotice({ message, error }), [])
  if (error)
    return (
      <main className="boot">
        <div className="panel empty" role="alert">
          <CircleAlert />
          <h1>Connection unavailable</h1>
          <p>{error}</p>
          <button
            className="primary"
            onClick={() => {
              setError('')
              retry((v) => v + 1)
            }}
          >
            <RefreshCw />
            Retry connection
          </button>
        </div>
      </main>
    )
  if (!profile || !exercises.length)
    return (
      <main className="boot" role="status">
        <img src="/mark.svg" alt="AI-Physio" />
        <p>Opening your local studio…</p>
      </main>
    )
  const save = async (p: Preferences) => {
    try {
      const preferences = await api<Preferences>('preferences', 'PUT', p)
      setProfile((old) => (old ? { ...old, preferences } : old))
      return true
    } catch (e) {
      notify(info(e), true)
      return false
    }
  }
  const begin = async (plan: Plan, mode: Mode) => {
    if (starting.current) return
    starting.current = true
    setBusy(true)
    const key = JSON.stringify([profile.id, plan, mode])
    try {
      if (requestId.current?.key !== key) requestId.current = { key, id: crypto.randomUUID() }
      const run = await start(plan, mode, requestId.current.id)
      requestId.current = null
      navigate('/live/' + run.id)
    } catch (e) {
      notify(info(e), true)
    } finally {
      starting.current = false
      setBusy(false)
    }
  }
  const demo = () =>
    void begin(
      { title: 'Squat', steps: [{ exercise: 'squat', sets: 1, target: 3, rest: 0, side: 'left' }] },
      'demo',
    )
  return (
    <Context.Provider
      value={{
        profile,
        exercises,
        prefs,
        setPrefs: (patch) => configure((v) => ({ ...v, ...patch })),
        update,
        save,
        notify,
        speak,
        audio,
        begin,
        demo,
        busy,
      }}
    >
      {children}
      {notice && (
        <div
          className={'toast ' + (notice.error ? 'danger' : '')}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.error ? <CircleAlert /> : <CheckCircle2 />}
          {notice.message}
          <button className="icon" aria-label="Dismiss message" onClick={() => setNotice(undefined)}>
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  )
}

export function useLoad<T>(path: string) {
  const [value, setValue] = useState<{ path: string; data?: T; error?: string }>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api<T>(path, 'GET', undefined, AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]))
      .then((data) => {
        if (!controller.signal.aborted) setValue({ path, data })
      })
      .catch((e) => {
        if (!controller.signal.aborted) setValue({ path, error: info(e) })
      })
    return () => controller.abort()
  }, [path, attempt])
  return {
    data: value?.path === path ? value.data : undefined,
    error: value?.path === path ? value.error : undefined,
    retry: () => {
      setValue(undefined)
      retry((n) => n + 1)
    },
  }
}

export function useRuns(mode: Mode) {
  return useLoad<Run[]>('runs?mode=' + mode + '&include_open=true')
}
