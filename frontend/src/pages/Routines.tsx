import { useState } from 'react'
import { ArrowDown, ArrowUp, Camera, Edit3, Play, Plus, Save, Trash2 } from 'lucide-react'
import { useStudio } from '../state'
import { Banner, Confirm, Illustration, Numbers } from '../ui'
import { newStep } from '../api'
import type { Plan, Step } from '../types'

export default function Routines() {
  const {
    exercises,
    profile: { preferences },
    save,
    notify,
    busy,
    begin,
  } = useStudio()
  const plans = preferences.routines
  const [title, setTitle] = useState('')
  const [steps, setSteps] = useState<Step[]>([newStep(exercises[0])])
  const [editing, edit] = useState<number | null>(null),
    [remove, ask] = useState<number | null>(null)
  const [saving, store] = useState(false)
  const find = (id: string) => exercises.find((e) => e.id === id)!
  const update = (i: number, step: Step) => setSteps(steps.map((x, n) => (n === i ? step : x)))
  const move = (i: number, d: number) => {
    const next = [...steps]
    next.splice(i + d, 0, ...next.splice(i, 1))
    setSteps(next)
  }
  const reset = () => {
    edit(null)
    setTitle('')
    setSteps([newStep(exercises[0])])
  }
  const saveAll = async (routines: Plan[]) => {
    if (saving) return
    store(true)
    const ok = await save({ ...preferences, routines })
    store(false)
    if (ok) {
      reset()
      notify('Routines updated.')
    }
  }
  return (
    <div className="wrap">
      <Banner
        title="Workout builder"
        eyebrow="Routines"
        description="Choose your own sequence, targets and rest intervals."
      />
      <div className="split">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const plan = { title: title.trim(), steps }
            if (!plan.title) {
              notify('Enter a routine name.', true)
              return
            }
            void saveAll(
              editing === null ? [...plans, plan] : plans.map((p, n) => (n === editing ? plan : p)),
            )
          }}
        >
          <label>
            Routine name
            <input
              value={title}
              placeholder="e.g. Morning mobility"
              maxLength={70}
              required
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          {steps.map((step, i) => {
            const ex = find(step.exercise)
            return (
              <section className="panel pad stack" key={i} aria-label={'Movement ' + (i + 1)}>
                <div className="row between">
                  <span className="eyebrow">Movement {i + 1}</span>
                  <div className="actions">
                    <button
                      type="button"
                      className="icon"
                      aria-label="Move up"
                      disabled={!i}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      type="button"
                      className="icon"
                      aria-label="Move down"
                      disabled={i === steps.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </button>
                    <button
                      type="button"
                      className="icon danger"
                      aria-label="Remove movement"
                      disabled={steps.length === 1}
                      onClick={() => setSteps(steps.filter((_, n) => n !== i))}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                <div className="routine-pick">
                  <Illustration ex={ex} />
                  <label>
                    Exercise
                    <select value={ex.id} onChange={(e) => update(i, newStep(find(e.target.value)))}>
                      {exercises.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Numbers step={step} ex={ex} onChange={(v) => update(i, v)} />
              </section>
            )
          })}
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={steps.length >= 12}
              onClick={() => setSteps([...steps, newStep(exercises[steps.length % exercises.length])])}
            >
              <Plus />
              Add movement
            </button>
            <button className="primary" disabled={saving || (editing === null && plans.length >= 30)}>
              <Save />
              {editing === null ? 'Save routine' : 'Save changes'}
            </button>
            {editing !== null && (
              <button className="text-btn" type="button" onClick={reset}>
                Cancel
              </button>
            )}
          </div>
          <small>
            Up to 12 movements per routine. Rest applies between sets and before the next movement.
          </small>
        </form>
        <aside className="stack saved">
          <h2>Saved routines · {plans.length}</h2>
          {!plans.length && (
            <section className="empty panel">
              <h3>Your first routine starts here</h3>
              <p>Add movements on this page and save your plan to run it again.</p>
            </section>
          )}
          {plans.map((plan, i) => (
            <article key={i} className="panel pad stack">
              <div className="row between">
                <h3>{plan.title}</h3>
                <div className="actions">
                  <button
                    className="icon"
                    aria-label={'Edit ' + plan.title}
                    onClick={() => {
                      edit(i)
                      setTitle(plan.title)
                      setSteps(plan.steps)
                      window.scrollTo(0, 0)
                    }}
                  >
                    <Edit3 />
                  </button>
                  <button
                    className="icon danger"
                    aria-label={'Delete ' + plan.title}
                    onClick={() => ask(i)}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
              {plan.steps.map((s, n) => (
                <div key={n} className="row between">
                  <span>{find(s.exercise).name}</span>
                  <small>
                    {s.sets} × {s.target}{' '}
                    {find(s.exercise).timed
                      ? 's'
                      : find(s.exercise).kind === 'motion'
                        ? 'cycles'
                        : 'reps'}
                  </small>
                </div>
              ))}
              <div className="actions">
                <button className="primary" disabled={busy} onClick={() => void begin(plan, 'camera')}>
                  <Camera />
                  Start routine
                </button>
                <button className="secondary" disabled={busy} onClick={() => void begin(plan, 'demo')}>
                  <Play />
                  Simulate
                </button>
              </div>
            </article>
          ))}
        </aside>
      </div>
      {remove !== null && (
        <Confirm
          title="Delete this routine?"
          detail="Your completed sessions will remain in history."
          confirm="Delete routine"
          close={() => ask(null)}
          accept={() => {
            void saveAll(plans.filter((_, i) => i !== remove))
            ask(null)
          }}
        />
      )}
    </div>
  )
}
