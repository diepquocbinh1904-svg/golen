import type { LucideIcon } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { GlassCard } from '../components/ui/GlassCard'

export interface ModuleSection {
  title: string
  description: string
  icon: LucideIcon
}

interface ModulePageProps {
  title: string
  eyebrow: string
  sprint: string
  intro: string
  sections: ModuleSection[]
  note?: React.ReactNode
}

/**
 * Shell for modules that are not built yet. Shows the planned structure (from the spec)
 * so navigation is reviewable — never fake data or fake controls.
 */
export function ModulePage({ title, eyebrow, sprint, intro, sections, note }: ModulePageProps) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} action={<Badge tone="accent">{sprint}</Badge>} />
      <p className="mb-5 max-w-2xl text-[15px] leading-relaxed text-ink-2">{intro}</p>
      {note}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.map(({ title: t, description, icon: Icon }) => (
          <GlassCard key={t} as="article">
            <div className="glass-chip mb-4 grid size-12 place-items-center rounded-2xl text-accent-bright">
              <Icon size={22} aria-hidden />
            </div>
            <h2 className="font-display text-xl font-semibold">{t}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{description}</p>
          </GlassCard>
        ))}
      </div>
    </>
  )
}
