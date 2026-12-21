import {
  ArrowUpRight,
  AudioLines,
  ChartNoAxesCombined,
  ChevronRight,
  Focus,
  LockKeyhole,
  ScanLine,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { DemoButton, StartButton } from '../ui'
import { useStudio } from '../state'

// Illustration anchors on the original generated reference, in source image pixels.
// No live metrics or form claims are attached to this static visual.
function Preview() {
  const { demo, busy } = useStudio()
  const points = [
    [638, 300],
    [887, 310],
    [1108, 289],
    [544, 605],
    [738, 613],
    [646, 874],
    [749, 934],
  ]
  return (
    <button
      className="hero-preview"
      disabled={busy}
      onClick={demo}
      aria-label="Open interactive squat demo"
    >
      <img
        src="/sample-squat.png"
        alt="Illustrated side view of a squat in a training studio"
        width="1448"
        height="1086"
      />
      <svg className="skeleton" viewBox="0 0 1448 1086" aria-hidden="true">
        <g fill="none" stroke="#5afddd" strokeWidth="6" strokeLinecap="round">
          <path d="M1108 289 887 310 638 300 544 605 738 613 646 874 749 934" />
          <path d="M654 609 A84 84 0 0 0 710 692" strokeDasharray="8 7" strokeWidth="4" />
        </g>
        {points.map(([x, y], i) => (
          <g key={i}>
            <circle
              cx={x}
              cy={y}
              r={i === 4 ? 38 : 25}
              fill="#4cffcf"
              fillOpacity=".17"
              stroke="#5cffe2"
              strokeWidth="2"
            />
            <circle cx={x} cy={y} r="10" fill="#6dffdf" stroke="#effff9" strokeWidth="4" />
          </g>
        ))}
      </svg>
      <span className="preview-label">
        <ScanLine />
        Pose preview
      </span>
      <span className="preview-footer">
        <span>
          <small>Interactive demo</small>
          <strong>Bodyweight squat</strong>
        </span>
        <span className="launch">
          <ArrowUpRight />
        </span>
      </span>
    </button>
  )
}
export default function Home() {
  return (
    <div className="wrap landing">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="signal" />
            Real-time movement analysis
          </div>
          <h1>
            See how
            <br />
            <em>you move.</em>
          </h1>
          <p>
            Practice rehabilitation exercises with live pose tracking, spoken cues and a clear record of
            each rep.
          </p>
          <div className="actions">
            <StartButton />
            <DemoButton />
          </div>
          <Link className="privacy-line" to="/settings#privacy">
            <LockKeyhole />
            Video stays on your device.
            <ChevronRight />
          </Link>
        </div>
        <Preview />
      </section>
      <section className="highlights" aria-label="Features">
        {[
          {
            Icon: Focus,
            title: 'Follow your form',
            copy: 'See the joints and angles behind each movement check.',
          },
          {
            Icon: AudioLines,
            title: 'Hear the correction',
            copy: 'Get short voice cues when a movement needs attention.',
          },
          {
            Icon: ChartNoAxesCombined,
            title: 'Track your progress',
            copy: 'Compare sessions and take your results with you.',
          },
        ].map(({ Icon, title, copy }) => (
          <div key={title}>
            <span className="symbol">
              <Icon />
            </span>
            <div>
              <h2>{title}</h2>
              <p>{copy}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
