import { useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BOTTOM_BAR_ITEMS, MORE_ITEMS } from '../../app/navigation'
import { cn } from '../../lib/cn'
import { Sheet } from '../ui/Sheet'

const itemClass = 'flex min-h-14 min-w-14 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition active:scale-95'

/** Floating liquid-glass tab bar for phones. Sits above the iPhone home indicator. */
export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const moreActive = MORE_ITEMS.some((i) => pathname.startsWith(i.path))

  return (
    <>
      <nav
        aria-label="Điều hướng chính"
        className="fixed inset-x-3 z-30 md:hidden"
        style={{ bottom: 'max(12px, calc(env(safe-area-inset-bottom) - 6px))' }}
      >
        <div className="glass-strong flex items-center gap-1 rounded-[26px] p-1.5">
          {BOTTOM_BAR_ITEMS.map(({ path, shortLabel, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              className={({ isActive }) => cn(itemClass, isActive ? 'bg-white/12 text-accent-bright' : 'text-ink-3')}
            >
              {({ isActive }) => (
                <>
                  <Icon size={22} className={cn(isActive && 'drop-shadow-[0_0_8px_rgb(76_141_255/0.9)]')} aria-hidden />
                  {shortLabel}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={cn(itemClass, moreActive ? 'bg-white/12 text-accent-bright' : 'text-ink-3')}
          >
            <Ellipsis size={22} aria-hidden />
            Thêm
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Thêm">
        <ul className="flex flex-col gap-2">
          {MORE_ITEMS.map(({ path, label, icon: Icon }) => (
            <li key={path}>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false)
                  navigate(path)
                }}
                className="glass-chip flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-base font-medium"
              >
                <Icon size={20} className="text-accent-bright" aria-hidden />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  )
}
