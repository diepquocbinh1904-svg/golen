import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

const tones: Record<Tone, string> = {
  neutral: 'text-ink-2 bg-white/6 border-white/12',
  accent: 'text-accent-bright bg-accent/12 border-accent/35',
  success: 'text-success bg-success/10 border-success/30',
  warning: 'text-warning bg-warning/10 border-warning/35',
  danger: 'text-danger bg-danger/10 border-danger/35',
}

export function Badge({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current shadow-[0_0_8px_currentColor]" aria-hidden />}
      {children}
    </span>
  )
}

/** Required on any card that shows temporary sample values instead of database records. */
export function PreviewBadge() {
  return (
    <Badge tone="warning" className="uppercase tracking-wider">
      Dữ liệu mẫu
    </Badge>
  )
}

/** Marks values produced or estimated by AI (never presented as confirmed records). */
export function AiBadge({ children = 'AI ước tính' }: { children?: ReactNode }) {
  return <Badge tone="accent">{children}</Badge>
}
