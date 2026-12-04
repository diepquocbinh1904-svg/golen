import { AlertTriangle, Check, CloudOff, HardDrive, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../app/authContext'
import { useSyncStatus } from '../../hooks/useData'
import { formatTime } from '../../lib/format'
import { cn } from '../../lib/cn'

/** Always-visible, honest save/sync indicator. */
export function SyncStatus({ className }: { className?: string }) {
  const s = useSyncStatus()
  const { status } = useAuth()

  let icon = <HardDrive size={13} aria-hidden />
  let text = 'Lưu trên máy này · chưa đồng bộ'
  let tone = 'text-ink-3'

  if (status === 'signed_in') {
    switch (s.state) {
      case 'syncing':
        icon = <Loader2 size={13} className="animate-spin" aria-hidden />
        text = 'Đang đồng bộ…'
        break
      case 'offline':
        icon = <CloudOff size={13} aria-hidden />
        text = s.pending ? `Offline · ${s.pending} mục chờ đồng bộ` : 'Offline · đã lưu trên máy'
        tone = 'text-warning'
        break
      case 'error':
        icon = <AlertTriangle size={13} aria-hidden />
        text = s.failed.length ? `${s.failed.length} mục không lưu được lên mây` : 'Đồng bộ lỗi · sẽ thử lại'
        tone = 'text-danger'
        break
      default:
        icon = <Check size={13} className="text-success" aria-hidden />
        text = s.pending
          ? `${s.pending} mục chờ đồng bộ`
          : s.lastSyncedAt
            ? `Đã đồng bộ · ${formatTime(new Date(s.lastSyncedAt), Intl.DateTimeFormat().resolvedOptions().timeZone)}`
            : 'Đã kết nối'
    }
  } else if (s.pending) {
    text = `Lưu trên máy này · ${s.pending} mục chưa đồng bộ`
  }

  return (
    <Link to="/settings#sync" role="status" className={cn('inline-flex items-center gap-1.5 text-[12px] hover:underline', tone, className)}>
      {icon}
      {text}
    </Link>
  )
}
