import { useId } from 'react'
import { clampPct } from '../../lib/metrics'

interface ProgressBarProps {
  /** 0..1 (values above 1 are shown full) */
  value: number | null
  color?: string
  label: string
  height?: number
}

export function ProgressBar({ value, color = 'var(--color-accent)', label, height = 6 }: ProgressBarProps) {
  const pct = clampPct(value)
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="w-full overflow-hidden rounded-pill bg-white/8"
      style={{ height }}
    >
      <div className="h-full rounded-pill transition-[width] duration-500" style={{ width: `${pct}%`, background: color, boxShadow: `0 0 12px ${color}` }} />
    </div>
  )
}

interface ProgressRingProps {
  value: number | null
  size?: number
  stroke?: number
  label: string
  children?: React.ReactNode
}

export function ProgressRing({ value, size = 96, stroke = 9, label, children }: ProgressRingProps) {
  const id = useId()
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = clampPct(value)
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(pct)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--color-accent-bright)" />
            <stop offset="1" stopColor="var(--color-accent-deep)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ filter: 'drop-shadow(0 0 6px rgb(76 141 255 / 0.6))', transition: 'stroke-dashoffset .6s' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}
