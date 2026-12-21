import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  BookOpen,
  ChartNoAxesCombined,
  ClipboardList,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Settings2,
  Sun,
  UserRound,
  X,
} from 'lucide-react'
import { Provider, useStudio } from './state'
import { Brand, Empty, Loader } from './ui'
import Home from './pages/Home'
import { Library, Detail } from './pages/Library'
import { Account, Settings } from './pages/Settings'
import { History as HistoryPage, Summary } from './pages/History'
import './styles/base.css'
import './styles/fonts.css'
import './styles/pages.css'
import './styles/live.css'

const Live = lazy(() => import('./pages/Live'))
const Routines = lazy(() => import('./pages/Routines'))
const Dashboard = lazy(() => import('./pages/Activity').then((m) => ({ default: m.Dashboard })))
const Analytics = lazy(() => import('./pages/Activity').then((m) => ({ default: m.Analytics })))
const links = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/library', label: 'Exercises', icon: BookOpen },
  { to: '/routines', label: 'Routines', icon: ClipboardList },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings2 },
]

function Navigation() {
  const { prefs, setPrefs, profile } = useStudio()
  const [open, toggle] = useState(false)
  const dark = prefs.theme === 'dark'
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  return (
    <header className="site-head">
      <div className="nav-shell">
        <Brand />
        <nav className={open ? 'open' : ''} id="navigation" aria-label="Main">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => toggle(false)}>
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="actions">
          <button
            className="icon"
            title="Change theme"
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setPrefs({ theme: dark ? 'light' : 'dark' })}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <Link to={profile.guest ? '/login' : '/settings'} className="profile">
            <UserRound />
            {profile.guest ? 'Sign in' : profile.name?.split(' ')[0]}
          </Link>
          <button
            className="icon menu"
            aria-controls="navigation"
            aria-expanded={open}
            aria-label="Navigation menu"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}

// A tab that spans an upgrade may still request the previous build's page chunks.
// Reloading the current URL reuses its saved run ID instead of creating a second run.
class PageBoundary extends Component<{ children: ReactNode }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="boot">
        <section className="panel empty" role="alert">
          <h1>Couldn’t open this page</h1>
          <p>
            The local app may have been updated or interrupted. Reload to try again. You can also
            reopen saved sessions from History.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            <a className="secondary" href="/">
              Return home
            </a>
          </div>
        </section>
      </main>
    )
  }
}

function App() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    document.title =
      (links.find((x) => x.to === pathname)?.label ??
        (pathname.startsWith('/live') ? 'Live coaching' : 'Movement studio')) + ' · AI-Physio'
    if (hash === '#privacy') document.getElementById('privacy')?.scrollIntoView()
    else {
      window.scrollTo(0, 0)
      document.getElementById('content')?.focus({ preventScroll: true })
    }
  }, [pathname, hash])
  if (pathname.startsWith('/live/'))
    return (
      <Suspense fallback={<Loader />}>
        <Routes>
          <Route path="/live/:id" element={<Live />} />
        </Routes>
      </Suspense>
    )
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <Navigation key={pathname} />
      <main id="content" tabIndex={-1}>
        <Suspense fallback={<Loader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/library" element={<Library />} />
            <Route path="/exercise/:id" element={<Detail />} />
            <Route path="/routines" element={<Routines />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/session/:id" element={<Summary />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/login" element={<Account />} />
            <Route
              path="*"
              element={
                <div className="wrap">
                  <Empty title="Page unavailable" detail="Return to your movement studio.">
                    <Link className="primary" to="/">
                      Home
                    </Link>
                  </Empty>
                </div>
              }
            />
          </Routes>
        </Suspense>
      </main>
      <footer>
        <span>AI-Physio · Local movement studio</span>
        <span>
          Automated feedback has limits. This tool cannot diagnose or replace professional care.
        </span>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <PageBoundary>
      <Provider>
        <App />
      </Provider>
    </PageBoundary>
  </BrowserRouter>,
)
