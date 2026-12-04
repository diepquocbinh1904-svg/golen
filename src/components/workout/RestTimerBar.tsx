import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, Timer, X } from 'lucide-react'
import { formatDuration } from '../../services/workouts'
import { finishRest, restTimer, useRestTimer } from './restTimerStore'

/** Floating countdown above the tab bar. Beeps and vibrates once when rest is over. */
export function RestTimerBar() {
  const t = useRestTimer()
  const [now, setNow] = useState(() => Date.now())
  const beeped = useRef<string | null>(null)

  useEffect(() => {
    if (!t) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [t])

  const left = t ? Math.max(0, (t.endsAt - now) / 1000) : 0
  const done = t != null && left <= 0

  useEffect(() => {
    if (!done || !t || beeped.current === t.setId + t.endsAt) return
    beeped.current = t.setId + t.endsAt
    restTimer.beep()
    // keep "Hết giờ nghỉ" visible briefly, then close and save the rest length
    const id = window.setTimeout(() => void finishRest(), 4000)
    return () => window.clearTimeout(id)
  }, [done, t])

  if (!t) return null
  const pct = t.total > 0 ? Math.min(100, (1 - left / t.total) * 100) : 100

  return (
    <div
      role="timer"
      aria-live={done ? 'assertive' : 'off'}
      aria-label={done ? 'Hết giờ nghỉ' : `Nghỉ còn ${formatDuration(left)}`}
      className="glass-strong fixed inset-x-3 z-30 overflow-hidden rounded-2xl md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
      style={{ bottom: 'calc(max(12px, env(safe-area-inset-bottom) - 6px) + 84px)' }}
    >
      <div className="absolute inset-y-0 left-0 bg-accent/20 transition-[width] duration-300" style={{ width: `${pct}%` }} aria-hidden />
      <div className="relative flex items-center gap-2 p-2 pl-4">
        <Timer size={18} className={done ? 'text-success' : 'text-accent-bright'} aria-hidden />
        <div className="flex-1">
          <p className="text-[12px] text-ink-3">{done ? 'Hết giờ nghỉ' : 'Nghỉ giữa set'}</p>
          <p className={`font-display text-2xl leading-none font-semibold tabular ${done ? 'text-success' : ''}`}>{done ? 'Vào set!' : formatDuration(left)}</p>
        </div>
        {!done && (
          <>
            <button type="button" aria-label="Bớt 15 giây" onClick={() => restTimer.adjust(-15)} className="pressable grid size-11 place-items-center rounded-full bg-white/8 text-ink-2">
              <Minus size={16} />
            </button>
            <button type="button" aria-label="Thêm 15 giây" onClick={() => restTimer.adjust(15)} className="pressable grid size-11 place-items-center rounded-full bg-white/8 text-ink-2">
              <Plus size={16} />
            </button>
          </>
        )}
        <button type="button" onClick={() => void finishRest()} className="pressable flex min-h-11 items-center gap-1 rounded-full bg-white/12 px-3 text-sm font-medium">
          {done ? 'Đóng' : 'Bỏ qua'}
          {done && <X size={14} aria-hidden />}
        </button>
      </div>
    </div>
  )
}
