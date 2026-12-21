import { it, beforeEach, afterEach, vi, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { Provider } from '../src/state'
import { Library, Detail } from '../src/pages/Library'
import { Dashboard } from '../src/pages/Activity'
import { Settings } from '../src/pages/Settings'
import Home from '../src/pages/Home'
import { Loader } from '../src/ui'
import { Skeleton, joint } from '../src/vision/Skeleton'

const profile = {
  id: 'guest',
  guest: true,
  name: 'Test Person',
  preferences: { favorites: ['squat'], routines: [] },
}
const squat = {
  id: 'squat',
  name: 'Squat',
  timed: false,
  category: 'Lower body',
  region: 'Knees',
  difficulty: 'Basic',
  focus: 'Quads',
  kind: 'rep',
  preview: [[], [], []],
  steps: ['Stand.', 'Bend.', 'Return.'],
  landmarks: [23, 25, 27],
  rule: { alternate: false },
}
const catalog = [
  squat,
  {
    ...squat,
    id: 'plank',
    name: 'Plank',
    region: 'Core',
    category: 'Core & back',
    difficulty: 'Intermediate',
    kind: 'hold',
    timed: true,
    focus: 'Trunk',
  },
]
const fixture = vi.fn(async (path: string) => {
  if (path === '/api/bootstrap') return Response.json(profile)
  if (path === '/api/exercises') return Response.json(catalog)
  if (path.startsWith('/api/runs?')) return Response.json([])
  return Response.json({ error: 'Unavailable' }, { status: 503 })
})
function renderStudio(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Provider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/exercise/:id" element={<Detail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/live/:id" element={<h1>Camera opened</h1>} />
        </Routes>
      </Provider>
    </MemoryRouter>,
  )
}
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', fixture)
  vi.stubGlobal('speechSynthesis', undefined)
  fixture.mockClear()
})
afterEach(() => vi.unstubAllGlobals())
it('opens the library, filters by region, difficulty and favorites and recovers from an empty result', async () => {
  const user = userEvent.setup()
  renderStudio('/')
  await user.click(await screen.findByRole('link', { name: 'Start assessment' }))
  expect(screen.getAllByRole('article')).toHaveLength(2)
  await user.selectOptions(screen.getByLabelText('Body region'), 'Core')
  expect(screen.getAllByRole('article')).toHaveLength(1)
  await user.selectOptions(screen.getByLabelText('Difficulty'), 'Basic')
  expect(screen.getByText('No matching movements')).toBeVisible()
  await user.click(screen.getByText('Clear filters'))
  await user.click(screen.getByRole('button', { name: 'Favorites' }))
  expect(screen.getByRole('heading', { name: 'Squat' })).toBeVisible()
  expect(screen.queryByText('Plank')).toBeNull()
  await user.type(screen.getByLabelText('Search exercises'), 'quads')
  await user.click(screen.getByRole('link', { name: /Squat/ }))
  expect(screen.getByText('Session goals')).toBeVisible()
})
it('uses native validation and submits the chosen goals with a single idempotency key', async () => {
  const user = userEvent.setup()
  renderStudio('/exercise/plank')
  const duration = await screen.findByLabelText('Seconds')
  expect(screen.queryByRole('group', { name: 'Illustration stage' })).toBeNull()
  fireEvent.change(duration, { target: { value: '301' } })
  expect(duration).toBeInvalid()
  await user.click(screen.getByText('Camera setup'))
  expect(fixture).toHaveBeenCalledTimes(2)
  fireEvent.change(duration, { target: { value: '20' } })
  await user.selectOptions(screen.getByRole('combobox', { name: /Side/ }), 'right')
  fixture.mockResolvedValueOnce(Response.json({ id: 'run1' }))
  await user.click(screen.getByText('Camera setup'))
  expect(await screen.findByText('Camera opened')).toBeVisible()
  const init = vi.mocked(fetch).mock.calls.at(-1)?.[1]
  expect(JSON.parse(String(init?.body))).toMatchObject({
    id: expect.any(String),
    mode: 'camera',
    steps: [{ exercise: 'plank', target: 20, side: 'right' }],
  })
})
it('lets guided timers show each movement stage without implying a scored target', async () => {
  const user = userEvent.setup()
  fixture.mockResolvedValueOnce(Response.json(profile))
  fixture.mockResolvedValueOnce(
    Response.json([{ ...squat, id: 'cat_cow', name: 'Cat-Cow Stretch', timed: true, kind: 'guided' }]),
  )
  renderStudio('/exercise/cat_cow')
  const end = await screen.findByRole('button', { name: 'End' })
  expect(end).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Midpoint' }))
  expect(end).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByRole('button', { name: 'Midpoint' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByLabelText('Seconds')).toBeVisible()
})
it('renders an empty dashboard with the local name and real zero counts', async () => {
  renderStudio('/dashboard')
  expect(await screen.findByText('Welcome, Test')).toBeVisible()
  expect(await screen.findByText('Ready for your first session?')).toBeVisible()
  expect(screen.getByText('Repetitions').parentElement).toHaveTextContent('0')
  expect(screen.getByText('In range').parentElement).toHaveTextContent('—')
})
it('changes device preferences, persists the theme and falls back when speech is absent', async () => {
  const user = userEvent.setup()
  renderStudio('/settings')
  await user.click(await screen.findByText('Dark theme'))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(JSON.parse(localStorage.getItem('physio-options')!).theme).toBe('light')
  await user.click(screen.getByText('Larger text'))
  expect(document.documentElement.dataset.large).toBe('true')
  expect(screen.getByText(/No on-device voice/)).toBeVisible()
  await user.click(screen.getByText('Voice cues'))
  expect(screen.getByText('Muted')).toBeVisible()
})
it('offers an actionable error state and loading skeleton', async () => {
  const retry = vi.fn()
  const { rerender } = render(<Loader />)
  expect(screen.getByRole('status')).toHaveAccessibleName('Loading')
  rerender(<Loader error="Try later" retry={retry} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Try later')
  await userEvent.click(screen.getByRole('button'))
  expect(retry).toHaveBeenCalledOnce()
})
it('keeps the aspect ratio, identifies anatomical sides and highlights the selected joint', () => {
  const points = Array.from({ length: 33 }, (_, i): [number, number, number] | null =>
    i === 26 ? [0.25, 0.5, 0.9] : null,
  )
  const { container } = render(
    <Skeleton points={points} width={1280} height={720} affected={[26]} accent="#ff6600" />,
  )
  expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 1280 720')
  expect(container.querySelector('circle')).toHaveAttribute('cx', '320')
  expect(container.querySelector('circle')).toHaveAttribute('cy', '360')
  expect(container.querySelector('circle')).toHaveAttribute('fill', '#ff6600')
  expect(joint(26)).toBe('Right knee')
  expect(joint(25)).toBe('Left knee')
})
