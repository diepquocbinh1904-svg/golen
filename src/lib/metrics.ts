// Shared calculations. UI components must call these instead of re-implementing math.

/** Fraction 0..1 of current vs target; null when target is missing or not positive. */
export function ratio(current: number, target: number | null | undefined): number | null {
  if (target == null || target <= 0) return null
  return Math.max(0, current / target)
}

/** Percentage clamped to 0..100 for progress bars. */
export function clampPct(fraction: number | null): number {
  if (fraction == null || !Number.isFinite(fraction)) return 0
  return Math.min(100, Math.max(0, fraction * 100))
}

/**
 * Progress from a starting weight toward a target weight (works for both loss and gain).
 * Returns null when either end is unknown or they are equal.
 */
export function goalProgress(start: number | null, current: number | null, target: number | null): number | null {
  if (start == null || current == null || target == null || start === target) return null
  return (start - current) / (start - target)
}

/** Mean of recorded values only — missing days are skipped, never filled in. */
export function average(values: Array<number | null>): number | null {
  const real = values.filter((v): v is number => v != null && Number.isFinite(v))
  if (real.length === 0) return null
  return real.reduce((a, b) => a + b, 0) / real.length
}

/** Weekly completion: completed workouts / scheduled workouts (planned rest days are excluded). */
export function completionRate(completed: number, scheduled: number): number | null {
  if (scheduled <= 0) return null
  return completed / scheduled
}
