import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <div className="glass-chip grid size-14 place-items-center rounded-2xl text-accent-bright">
        <Icon size={24} aria-hidden />
      </div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="max-w-sm text-sm leading-relaxed text-ink-2">{body}</p>
      {action}
    </div>
  )
}
