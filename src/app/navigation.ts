import {
  CalendarDays,
  Dumbbell,
  House,
  LineChart,
  Salad,
  Settings,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  /** Shorter label for the mobile bottom bar */
  shortLabel: string
  icon: LucideIcon
  /** Shown directly in the mobile bottom bar; others live under "More" */
  inBottomBar: boolean
}

// Single source of truth for navigation (sidebar, bottom bar, More sheet).
export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Tổng quan', shortLabel: 'Home', icon: House, inBottomBar: true },
  { path: '/workout', label: 'Tập luyện', shortLabel: 'Tập', icon: Dumbbell, inBottomBar: true },
  { path: '/nutrition', label: 'Dinh dưỡng', shortLabel: 'Ăn uống', icon: Salad, inBottomBar: true },
  { path: '/progress', label: 'Tiến độ', shortLabel: 'Tiến độ', icon: LineChart, inBottomBar: true },
  { path: '/calendar', label: 'Lịch', shortLabel: 'Lịch', icon: CalendarDays, inBottomBar: false },
  { path: '/ai', label: 'AI Coach', shortLabel: 'AI Coach', icon: Sparkles, inBottomBar: false },
  { path: '/settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, inBottomBar: false },
]

export const BOTTOM_BAR_ITEMS = NAV_ITEMS.filter((i) => i.inBottomBar)
export const MORE_ITEMS = NAV_ITEMS.filter((i) => !i.inBottomBar)
