import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Camera,
  Download,
  Headphones,
  LogOut,
  Monitor,
  ShieldCheck,
  Trash2,
  User,
  Volume2,
} from 'lucide-react'
import { api, info } from '../api'
import { useStudio } from '../state'
import { localVoices } from '../feedback/speech'
import { listCameras } from '../vision/camera'
import { Banner, Confirm, Toggle } from '../ui'
import type { Profile } from '../types'

function refreshIdentity(path: string) {
  try {
    localStorage.setItem('physio-profile-changed', String(Date.now()))
  } catch {
    /* Storage unavailable */
  }
  location.replace(path)
}

export function Account() {
  const [register, create] = useState(false),
    [working, set] = useState(false),
    [error, fail] = useState('')
  const { profile } = useStudio()
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    set(true)
    fail('')
    try {
      await api(register ? 'signup' : 'login', 'POST', Object.fromEntries(new FormData(e.currentTarget)))
      refreshIdentity('/dashboard')
    } catch (reason) {
      fail(info(reason))
      set(false)
    }
  }
  if (!profile.guest)
    return (
      <div className="wrap">
        <Link className="primary" to="/settings">
          Manage your account
        </Link>
      </div>
    )
  return (
    <div className="wrap auth">
      <section className="panel pad stack">
        <div className="eyebrow">Local account</div>
        <h1>{register ? 'Create account' : 'Welcome back'}</h1>
        <p>
          {register
            ? 'Your guest activity will move to this account.'
            : 'Sign in to access saved activity on this installation.'}
        </p>
        <form className="stack" onSubmit={(e) => void submit(e)}>
          {register && (
            <label>
              Name
              <input name="name" required maxLength={70} autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="username" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              required
              minLength={register ? 8 : 1}
              maxLength={256}
            />
          </label>
          {register && <small>Use at least eight characters.</small>}
          {error && (
            <p role="alert" className="danger">
              {error}
            </p>
          )}
          <button className="primary" disabled={working}>
            {register ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <button
          className="text-btn"
          onClick={() => {
            fail('')
            create(!register)
          }}
        >
          {register ? 'Already have an account? Sign in' : 'Create a local account'}
        </button>
        <Link className="text-btn muted" to="/dashboard">
          Continue as guest
        </Link>
      </section>
    </div>
  )
}

export function Settings() {
  const { prefs, setPrefs, profile, update, notify, audio, speak } = useStudio()
  const [voices, fill] = useState(localVoices)
  const [cameras, show] = useState<MediaDeviceInfo[]>([])
  const [erase, ask] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    const refresh = () => fill(localVoices())
    window.speechSynthesis?.addEventListener?.('voiceschanged', refresh)
    void listCameras()
      .then(show)
      .catch(() => show([]))
    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', refresh)
      speak.stop()
    }
  }, [speak])
  const changeProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSaving(true)
    try {
      const form = new FormData(e.currentTarget)
      const person = Object.fromEntries([...form.entries()].map(([k, v]) => [k, v || null]))
      update(await api<Profile>('me', 'PUT', person))
      notify('Profile saved.')
    } catch (e) {
      notify(info(e), true)
    } finally {
      setSaving(false)
    }
  }
  const signOut = async (remove = false) => {
    try {
      if (remove) {
        await api('me', 'DELETE', { confirm: 'DELETE' })
        localStorage.removeItem('physio-options')
      } else await api('logout', 'POST')
      refreshIdentity('/')
    } catch (e) {
      notify(info(e), true)
      ask(false)
    }
  }
  const range = (
    label: string,
    name: 'volume' | 'rate' | 'cooldown',
    min: number,
    max: number,
    step: number,
  ) => (
    <label>
      <span className="row between">
        {label}
        <b>
          {name === 'volume'
            ? Math.round(prefs.volume * 100) + '%'
            : prefs[name] + (name === 'rate' ? '×' : ' s')}
        </b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={prefs[name]}
        onChange={(e) => setPrefs({ [name]: Number(e.target.value) })}
      />
    </label>
  )
  return (
    <div className="wrap">
      <Banner
        eyebrow="Local studio"
        title="Settings"
        description="Manage your profile, equipment and stored activity."
      />
      <div className="two">
        <div className="stack">
          <form className="panel pad stack" onSubmit={(e) => void changeProfile(e)}>
            <h2 className="row">
              <User />
              Profile
            </h2>
            <label>
              Display name
              <input
                required
                name="name"
                maxLength={70}
                defaultValue={profile.name ?? ''}
                placeholder="Your name"
              />
            </label>
            {profile.guest ? (
              <p>
                Guest history is tied to this browser. Create a local account before clearing cookies to
                keep access.
              </p>
            ) : (
              <>
                <p>{profile.email}</p>
                <div className="two">
                  <label>
                    Phone
                    <input name="phone" type="tel" maxLength={30} defaultValue={profile.phone ?? ''} />
                  </label>
                  <label>
                    Birth date
                    <input name="dob" type="date" defaultValue={profile.dob ?? ''} />
                  </label>
                  <label>
                    Height (cm)
                    <input
                      name="height"
                      type="number"
                      min={1}
                      max={300}
                      step={0.1}
                      defaultValue={profile.height ?? ''}
                    />
                  </label>
                  <label>
                    Weight (kg)
                    <input
                      name="weight"
                      type="number"
                      min={1}
                      max={1000}
                      step={0.1}
                      defaultValue={profile.weight ?? ''}
                    />
                  </label>
                  <label>
                    Age
                    <input name="age" type="number" min={1} max={125} defaultValue={profile.age ?? ''} />
                  </label>
                </div>
                <small>
                  Optional fields are stored on this computer. They do not change movement rules.
                </small>
                {profile.height && profile.weight ? (
                  <span>
                    Calculated BMI · {(profile.weight / (profile.height / 100) ** 2).toFixed(1)}
                  </span>
                ) : null}
              </>
            )}
            <div className="actions">
              <button className="primary" disabled={saving}>
                Save profile
              </button>
              {profile.guest ? (
                <Link className="secondary" to="/login">
                  Sign in or register
                </Link>
              ) : (
                <button className="secondary" type="button" onClick={() => void signOut()}>
                  <LogOut />
                  Sign out
                </button>
              )}
            </div>
          </form>
          <section className="panel pad stack">
            <h2 className="row">
              <Monitor />
              Display & accessibility
            </h2>
            <Toggle
              label="Dark theme"
              checked={prefs.theme === 'dark'}
              onChange={(v) => setPrefs({ theme: v ? 'dark' : 'light' })}
            />
            <Toggle
              label="Larger text"
              checked={prefs.large}
              onChange={(large) => setPrefs({ large })}
            />
            <Toggle
              label="Reduce motion"
              detail="Minimize interface transitions. Exercise playback stays active."
              checked={prefs.reduced}
              onChange={(reduced) => setPrefs({ reduced })}
            />
          </section>
          <section className="panel pad stack">
            <h2 className="row">
              <Camera />
              Camera
            </h2>
            <label>
              Preferred camera
              <select value={prefs.camera} onChange={(e) => setPrefs({ camera: e.target.value })}>
                <option value="">System default</option>
                {cameras
                  .filter((d) => d.deviceId)
                  .map((c, i) => (
                    <option key={c.deviceId} value={c.deviceId}>
                      {c.label || 'Camera ' + (i + 1)}
                    </option>
                  ))}
              </select>
            </label>
            <small>Camera names become available after permission is granted during setup.</small>
            <Toggle
              label="Mirror preview"
              checked={prefs.mirror}
              onChange={(mirror) => setPrefs({ mirror })}
            />
            <Toggle
              label="Show camera skeleton"
              checked={prefs.overlay}
              onChange={(overlay) => setPrefs({ overlay })}
            />
          </section>
        </div>
        <div className="stack">
          <section className="panel pad stack">
            <div className="row between">
              <h2 className="row">
                <Headphones />
                Audio coaching
              </h2>
              <span role="status" className="tag">
                {audio}
              </span>
            </div>
            <Toggle
              label="Voice cues"
              checked={!prefs.muted}
              onChange={(v) => setPrefs({ muted: !v })}
            />
            <label>
              On-device voice
              <select value={prefs.voice} onChange={(e) => setPrefs({ voice: e.target.value })}>
                <option value="">Automatic local voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} · {v.lang}
                  </option>
                ))}
              </select>
            </label>
            {range('Volume', 'volume', 0, 1, 0.05)}
            {range('Speech rate', 'rate', 0.6, 1.6, 0.1)}
            {range('Cue cooldown', 'cooldown', 1, 12, 1)}
            <button
              className="secondary"
              disabled={prefs.muted || prefs.volume === 0 || !voices.length}
              onClick={() => speak.test()}
            >
              <Volume2 />
              Test speaker
            </button>
            <small>
              {!voices.length
                ? 'No on-device voice was found. Coaching text remains available.'
                : 'Only local voices are offered. Your browser and device control playback.'}
            </small>
          </section>
          <section className="panel pad stack" id="privacy">
            <h2 className="row">
              <ShieldCheck />
              Privacy & data
            </h2>
            <p>
              Video stays in your browser. The local service evaluates landmark coordinates in memory and
              saves exercise plans, times, outcomes and corrections in SQLite. No recordings or landmark
              traces are stored.
            </p>
            <p>
              Device preferences are saved in this browser. Guest access uses a cookie. Downloads may
              contain personal information.
            </p>
            <a className="secondary" download href="/api/export/json">
              <Download />
              Export my data
            </a>
            <button className="text-btn danger" onClick={() => ask(true)}>
              <Trash2 />
              Delete my local data
            </button>
            <small>
              The active database is separate from the original coursework database and its backups.
              Deleting here leaves those files untouched.
            </small>
          </section>
        </div>
      </div>
      {erase && (
        <Confirm
          title="Delete this local profile?"
          detail="This permanently removes this profile, routines and sessions from the active database and clears device preferences. Original imports, backups and downloaded files remain."
          confirm="Delete my data"
          close={() => ask(false)}
          accept={() => void signOut(true)}
        />
      )}
    </div>
  )
}
