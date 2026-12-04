import { NavLink } from 'react-router-dom'
import { NAV_ITEMS } from '../../app/navigation'
import { cn } from '../../lib/cn'
import { SyncStatus } from './SyncStatus'

/** Desktop/tablet navigation. Icons only at md, full labels from xl. */
export function Sidebar() {
  return (
    <aside className="glass-strong fixed inset-y-4 left-4 z-30 hidden w-[76px] flex-col rounded-[28px] p-3 md:flex xl:w-[248px] xl:p-4">
      <div className="mb-6 flex items-center gap-3 px-1 pt-1">
        <img src="/favicon.svg" alt="" className="size-11 rounded-2xl shadow-[0_0_24px_rgb(76_141_255/0.35)]" />
        <div className="hidden xl:block">
          <p className="font-display text-lg leading-tight font-semibold">Gym Tracker</p>
          <p className="text-[12px] text-ink-3">Personal edition</p>
        </div>
      </div>

      <nav aria-label="Điều hướng chính" className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            title={label}
            className={({ isActive }) =>
              cn(
                'group relative flex min-h-12 items-center justify-center gap-3 rounded-2xl px-3 text-sm font-medium transition xl:justify-start',
                isActive ? 'bg-white/12 text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]' : 'text-ink-2 hover:bg-white/6 hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute top-1/2 left-0 h-6 w-1 -translate-y-1/2 rounded-r-full bg-accent shadow-[0_0_12px_var(--color-accent)]" aria-hidden />}
                <Icon size={20} className={cn(isActive && 'text-accent-bright drop-shadow-[0_0_8px_rgb(76_141_255/0.8)]')} aria-hidden />
                <span className="hidden xl:inline">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="hidden rounded-2xl bg-white/5 p-3 xl:block">
        <SyncStatus />
      </div>
    </aside>
  )
}
