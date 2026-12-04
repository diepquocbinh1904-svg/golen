import { useId } from 'react'

export interface TrendPoint {
  label: string
  /** null = no record that day. Gaps are drawn as gaps, never interpolated. */
  value: number | null
}

interface TrendChartProps {
  points: TrendPoint[]
  height?: number
  /** Text alternative for screen readers (spec: charts need textual summaries) */
  summary: string
  unit?: string
}

/** Lightweight SVG line chart. Replaced by a full chart library decision in Sprint 5. */
export function TrendChart({ points, height = 96, summary, unit = '' }: TrendChartProps) {
  const id = useId()
  const W = 320
  const pad = 8
  const vals = points.map((p) => p.value).filter((v): v is number => v != null)
  if (vals.length < 2) {
    return <p className="py-6 text-center text-sm text-ink-3">Cần ít nhất 2 lần ghi để vẽ xu hướng.</p>
  }
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const x = (i: number) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * W)
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2)

  // Split into continuous segments so missing days stay visible as gaps
  const segments: Array<Array<[number, number]>> = []
  let cur: Array<[number, number]> = []
  points.forEach((p, i) => {
    if (p.value == null) {
      if (cur.length) segments.push(cur)
      cur = []
    } else cur.push([x(i), y(p.value)])
  })
  if (cur.length) segments.push(cur)

  const lastIdx = points.map((p) => p.value != null).lastIndexOf(true)
  const last = points[lastIdx]

  return (
    <figure>
      <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="w-full overflow-visible" style={{ height }} role="img" aria-label={summary}>
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {segments.map((seg, si) => {
          const line = seg.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join(' ')
          const area = `${line} L${seg[seg.length - 1][0]},${height} L${seg[0][0]},${height} Z`
          return (
            <g key={si}>
              {seg.length > 1 && <path d={area} fill={`url(#${id}-fill)`} />}
              <path d={line} fill="none" stroke="var(--color-accent-bright)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 6px rgb(76 141 255 / .7))' }} />
              {seg.length === 1 && <circle cx={seg[0][0]} cy={seg[0][1]} r={3} fill="var(--color-accent-bright)" />}
            </g>
          )
        })}
      </svg>
      {last?.value != null && (
        // HTML dot so it stays round when the SVG stretches
        <span
          aria-hidden
          className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-accent bg-ink"
          style={{ left: `${(x(lastIdx) / W) * 100}%`, top: y(last.value) }}
        />
      )}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-ink-3">
        {points.map((p, i) => (
          <span key={i} className={p.value == null ? 'opacity-50' : ''}>{p.label}</span>
        ))}
      </div>
      <figcaption className="sr-only">
        {summary} {unit}
      </figcaption>
    </figure>
  )
}
