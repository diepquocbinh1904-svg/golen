import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface GlassCardProps {
  title?: string
  /** Right side of the header: badge, link, meta text */
  action?: ReactNode
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}

export function GlassCard({ title, action, children, className, as: Tag = 'section' }: GlassCardProps) {
  return (
    <Tag className={cn('glass relative rounded-card p-4 sm:p-5', className)} aria-label={title}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-[13px] font-medium tracking-wide text-ink-2 uppercase">{title}</h2>}
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      {children}
    </Tag>
  )
}
