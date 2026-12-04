import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, X } from 'lucide-react'
import { cn } from '../../lib/cn'

type Tone = 'success' | 'error'
interface ToastItem {
  id: number
  tone: Tone
  message: string
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {})

/** Every save shows a clear success or failure (spec: no silent failures). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const dismiss = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id))
  const show = useCallback((message: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random()
    setItems((xs) => [...xs.slice(-2), { id, tone, message }])
    window.setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 3000)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 z-50 flex flex-col items-center gap-2 md:right-6 md:left-auto md:w-96"
        style={{ top: 'max(12px, env(safe-area-inset-top))' }}
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cn('glass-strong pointer-events-auto flex w-full items-start gap-3 rounded-2xl p-3.5 text-sm', t.tone === 'error' && 'border-danger/50')}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-hidden />
            ) : (
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden />
            )}
            <p className="flex-1 leading-snug">{t.message}</p>
            <button type="button" aria-label="Đóng thông báo" onClick={() => dismiss(t.id)} className="-m-1 p-1 text-ink-3">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
