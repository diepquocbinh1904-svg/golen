import type { ReactNode } from 'react'

export function PageHeader({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex items-end justify-between gap-4 pt-2">
      <div>
        {eyebrow && <p className="mb-1 text-[13px] text-ink-3">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
      </div>
      {action}
    </header>
  )
}
