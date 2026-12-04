import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BodyLogSheet } from '../components/body/BodyLogSheet'
import { Onboarding } from '../components/onboarding/Onboarding'
import { ComingSoonCard, GoalCard, MilestonesCard, StreakCard, TodayLogCard, WeightCard } from '../components/dashboard/DashboardCards'
import { TodayNutritionCard } from '../components/nutrition/NutritionSummary'
import { SyncStatus } from '../components/layout/SyncStatus'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useBodyLogs, useGoals, useNutritionData, useNutritionTargets, useProfile, useSyncStatus, useToday } from '../hooks/useData'
import { greetingFor } from '../hooks/useToday'
import { formatLongDate } from '../lib/format'
import { targetOn } from '../services/goals'
import { dayTotals, dayWater, waterTarget } from '../services/meals'
import { ONBOARDED_KEY, shouldOnboard } from '../services/onboarding'

export function DashboardPage() {
  const { now, today, tz } = useToday()
  const profile = useProfile()
  const goals = useGoals()
  const targets = useNutritionTargets()
  const logs = useBodyLogs()
  const nutrition = useNutritionData()
  const [logOpen, setLogOpen] = useState(false)
  const sync = useSyncStatus()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(ONBOARDED_KEY) === '1')
  const onboarding = shouldOnboard({ profile, logs, goals, dismissed, synced: sync.state === 'local' || sync.lastSyncedAt != null })

  const loading = !profile || !goals || !targets || !logs || !nutrition
  const goal = goals?.find((g) => g.status === 'active') ?? null
  const target = targets ? targetOn(targets, today) : null
  const name = profile?.display_name

  return (
    <>
      <section className="relative mb-5 pt-2 md:mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[14px] text-ink-2">{formatLongDate(now, tz)}</p>
            <h1 className="mt-1 font-display text-[32px] leading-[1.1] font-semibold tracking-tight md:text-5xl">
              {greetingFor(now, tz)}
              {name ? `, ${name}` : ''}
              <br />
              <span className="bg-gradient-to-r from-ink via-accent-bright to-accent bg-clip-text text-transparent">sẵn sàng chưa?</span>
            </h1>
          </div>
          <div className="hidden md:block">
            <Button variant="accent" icon={<Plus size={18} />} onClick={() => setLogOpen(true)}>
              Ghi cân nặng
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          {goal ? (
            <Badge tone="accent" dot>{goal.name}</Badge>
          ) : (
            goals && <Link to="/settings"><Badge tone="warning">Chưa có mục tiêu · đặt ngay</Badge></Link>
          )}
          <SyncStatus />
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface h-48 animate-pulse rounded-card" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 xl:gap-5">
          <WeightCard logs={logs} today={today} tz={tz} goal={goal} onLog={() => setLogOpen(true)} />
          <StreakCard logs={logs} today={today} tz={tz} profile={profile} />
          <MilestonesCard logs={logs} today={today} tz={tz} goal={goal} />
          <TodayNutritionCard
            totals={dayTotals(nutrition, today, tz)}
            target={target}
            water={dayWater(nutrition.water, today, tz).total}
            waterGoal={waterTarget(logs.find((l) => l.weight_kg != null)?.weight_kg ?? null)}
            waterLogs={dayWater(nutrition.water, today, tz).logs}
            today={today}
            tz={tz}
          />
          <GoalCard goal={goal} target={target} today={today} />
          <TodayLogCard logs={logs} today={today} tz={tz} />
          <ComingSoonCard />
        </div>
      )}

      {/* Room for the floating button so it never covers the last card */}
      <div className="h-16 md:hidden" aria-hidden />

      {/* Mobile floating action, above the tab bar */}
      <button
        type="button"
        onClick={() => setLogOpen(true)}
        className="glow-accent pressable fixed right-4 z-20 flex h-14 cursor-pointer items-center gap-2 rounded-pill bg-accent px-5 font-semibold text-white md:hidden"
        style={{ bottom: 'calc(max(12px, env(safe-area-inset-bottom) - 6px) + 84px)' }}
      >
        <Plus size={20} aria-hidden />
        Ghi cân
      </button>

      <BodyLogSheet open={logOpen} onClose={() => setLogOpen(false)} />
      {onboarding && <Onboarding today={today} onDone={() => setDismissed(true)} />}
    </>
  )
}
