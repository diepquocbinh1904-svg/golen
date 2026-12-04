import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

type CardVariant = 'surface' | 'hero' | 'glass'

interface GlassCardProps {
  title?: string
  /** Right side of the header: badge, link, meta text */
  action?: ReactNode
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
  /**
   * surface (default): solid navy, for content and numbers.
   * hero: solid navy with accent glow, for the one key metric on a screen.
   * glass: translucent blur, only for floating chrome / overlays.
   */
  variant?: CardVariant
}

const variantClass: Record<CardVariant, string> = {
  surface: 'surface',
  hero: 'surface-hero',
  glass: 'glass',
}

export function GlassCard({ title, action, children, className, as: Tag = 'section', variant = 'surface' }: GlassCardProps) {
  return (
    <Tag className={cn(variantClass[variant], 'relative rounded-card p-4 sm:p-5', className)} aria-label={title}>
      {(title || action) && (
        <header className="mb-3 flex min-h-11 items-center justify-between gap-3">
          {title && <h2 className="text-[13px] font-semibold tracking-wide text-ink-2 uppercase">{title}</h2>}
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      {children}
    </Tag>
  )
}
