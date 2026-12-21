import { useId } from 'react'
import type { Pose } from '../types'

const segments = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 29],
  [27, 31],
  [28, 30],
  [28, 32],
  [29, 31],
  [30, 32],
]
export function joint(i: number) {
  const name: Record<number, string> = {
    7: 'ear',
    11: 'shoulder',
    13: 'elbow',
    15: 'wrist',
    23: 'hip',
    25: 'knee',
    27: 'ankle',
    29: 'heel',
    31: 'toe',
  }
  return name[i % 2 ? i : i - 1]
    ? (i % 2 ? 'Left ' : 'Right ') + name[i % 2 ? i : i - 1]
    : i === 0
      ? 'Nose'
      : 'Point ' + i
}

export function Skeleton({
  points,
  width = 960,
  height = 720,
  accent = '#5cf4cf',
  affected = [],
  required = [],
  axes = [],
  figure = false,
  compact = false,
}: {
  points: Pose
  width?: number
  height?: number
  accent?: string
  affected?: number[]
  required?: number[]
  axes?: [number, number, number][]
  figure?: boolean
  compact?: boolean
}) {
  const xy = (i: number) => {
    const p = points[i]
    return p ? [p[0] * width, p[1] * height] : null
  }
  const scale = Math.max(width, height) / 960
  // Use native image coordinates. The same transform mirrors both video and SVG.
  const arc = ([i, j, k]: [number, number, number]) => {
    const a = xy(i),
      b = xy(j),
      c = xy(k)
    if (!a || !b || !c) return null
    const ux = a[0] - b[0],
      uy = a[1] - b[1],
      vx = c[0] - b[0],
      vy = c[1] - b[1]
    const u = Math.hypot(ux, uy),
      v = Math.hypot(vx, vy)
    const radius = Math.min(59 * scale, u * 0.39, v * 0.39)
    if (radius < 22 * scale) return null
    const start = [b[0] + (radius * ux) / u, b[1] + (radius * uy) / u]
    const end = [b[0] + (radius * vx) / v, b[1] + (radius * vy) / v]
    const turn = ux * vy - uy * vx > 0 ? 1 : 0
    const d =
      'M ' + start.join(' ') + ' A ' + radius + ' ' + radius + ' 0 0 ' + turn + ' ' + end.join(' ')
    const color = affected.includes(j) ? accent : '#83e9ff'
    return (
      <g key={j} data-joint={j}>
        <path d={d + ' L ' + b.join(' ') + ' Z'} fill={color} fillOpacity={0.12} />
        <path d={d} fill="none" stroke="#001725" strokeWidth={6 * scale} />
        <path d={d} fill="none" stroke={color} strokeWidth={3.5 * scale} strokeLinecap="round" />
      </g>
    )
  }
  const line = (a: number, b: number, w: number, c: string, key: string) => {
    const u = xy(a),
      v = xy(b)
    return u && v ? (
      <line
        key={key}
        x1={u[0]}
        y1={u[1]}
        x2={v[0]}
        y2={v[1]}
        strokeWidth={w * scale}
        stroke={c}
        strokeLinecap="round"
      />
    ) : null
  }
  const shoulders = [xy(11), xy(12)],
    hips = [xy(23), xy(24)],
    ears = [xy(7), xy(8)]
  const middle = (p: (number[] | null)[]) =>
    p[0] && p[1] ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : null
  const head = middle(ears),
    chest = middle(shoulders),
    waist = middle(hips)
  const gradient = useId()
  // The demonstration underlay is constructed from the same points as the overlay.
  // Draw a tapered segment in local coordinates, then rotate it into the pose.
  const segment = (a: number[], b: number[], start: number, end: number, fill: string, key: string) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const length = Math.hypot(dx, dy)
    if (length < 1) return null
    const turn = (Math.atan2(dy, dx) * 180) / Math.PI
    const bulge = Math.max(start, end) * 1.15
    const path = [
      'M',
      0,
      -start,
      'Q',
      length * 0.37,
      -bulge,
      length,
      -end,
      'A',
      end,
      end,
      0,
      0,
      1,
      length,
      end,
      'Q',
      length * 0.41,
      bulge,
      0,
      start,
      'A',
      start,
      start,
      0,
      0,
      1,
      0,
      -start,
      'Z',
    ].join(' ')
    return (
      <path
        key={key}
        transform={'translate(' + a.join(' ') + ') rotate(' + turn + ')'}
        d={path}
        fill={fill}
        stroke="#a2d4e5"
        strokeOpacity=".22"
        strokeWidth="1.6"
      />
    )
  }
  const near = required.includes(26) || required.includes(14) ? 1 : 0
  const limb = (side: number) => {
    const fill = side === near ? 'url(#' + gradient + ')' : '#2b506b'
    return [
      [11, 13, 23, 17],
      [13, 15, 18, 12],
      [23, 25, 34, 23],
      [25, 27, 23, 14],
      [29, 31, 16, 12],
    ].map(([a, b, r, s]) => {
      const u = xy(a + side),
        v = xy(b + side)
      return u && v ? segment(u, v, r, s, fill, String(a)) : null
    })
  }
  const outline = compact ? 10 : 5
  return (
    <svg
      className="skeleton"
      viewBox={'0 0 ' + width + ' ' + height}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {figure && head && chest && waist && (
        <g>
          <defs>
            <linearGradient id={gradient} x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#789db1" />
              <stop offset="36%" stopColor="#537e97" />
              <stop offset="100%" stopColor="#2e536f" />
            </linearGradient>
          </defs>
          <g>{limb(1 - near)}</g>
          <line
            x1={head[0]}
            y1={head[1]}
            x2={chest[0]}
            y2={chest[1]}
            stroke="#568096"
            strokeWidth="31"
          />
          {segment(
            chest,
            waist,
            Math.max(42, Math.abs(chest[0] - shoulders[0]![0])),
            Math.max(39, Math.abs(waist[0] - hips[0]![0])),
            'url(#' + gradient + ')',
            'torso',
          )}
          <ellipse
            cx={head[0]}
            cy={head[1]}
            rx="35"
            ry="41"
            fill={'url(#' + gradient + ')'}
            stroke="#a2d4e5"
            strokeOpacity=".68"
            strokeWidth="2"
          />
          {required.includes(7) && required.includes(8) && line(7, 8, 4, '#d6ecf6', 'ears')}
          <g>{limb(near)}</g>
        </g>
      )}
      {segments.map(([a, b], i) => line(a, b, outline + 4, '#001b2e88', 'shade' + i))}
      {segments.map(([a, b], i) =>
        line(
          a,
          b,
          outline,
          affected.some((id) => id === a || id === b)
            ? accent
            : required.includes(a) && required.includes(b)
              ? '#60f3d2'
              : '#d3edfa',
          'edge' + i,
        ),
      )}
      {axes.map(arc)}
      {points.map((p, i) => {
        if (!p || (i < 11 && !required.includes(i)) || (i > 16 && i < 23)) return null
        const x = p[0] * width,
          y = p[1] * height
        const flag = affected.includes(i),
          active = required.includes(i)
        const color = flag ? accent : active ? '#47e8c3' : '#eefaff'
        const r = (compact ? 12 : flag ? 12 : active ? 9 : 6) * scale
        return (
          <g key={i}>
            {(flag || active) && (
              <circle
                cx={x}
                cy={y}
                r={r * 2.15}
                stroke={color}
                fill={color}
                strokeWidth={scale * 1.7}
                fillOpacity={0.15}
                strokeOpacity={0.6}
              />
            )}
            <circle cx={x} cy={y} r={r} fill={color} stroke="#0a2735" strokeWidth={scale * 2.6} />
          </g>
        )
      })}
    </svg>
  )
}
