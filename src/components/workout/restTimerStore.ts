// Rest timer state shared by the set rows and the floating bar. Survives reloads via localStorage.
import { useSyncExternalStore } from 'react'
import { db } from '../../data/localDb'
import { updateSet } from '../../services/workouts'

export interface RestTimer {
  /** Set whose rest this is (rest_seconds is written back to it) */
  setId: string
  startedAt: number
  endsAt: number
  total: number
}

const KEY = 'golen.rest'
let state: RestTimer | null = read()
const subs = new Set<() => void>()
let audio: AudioContext | null = null

function read(): RestTimer | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RestTimer | null
    return v && typeof v.endsAt === 'number' ? v : null
  } catch {
    return null
  }
}

function set(next: RestTimer | null) {
  state = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  subs.forEach((fn) => fn())
}

export const restTimer = {
  subscribe(fn: () => void) {
    subs.add(fn)
    return () => subs.delete(fn)
  },
  get: () => state,
  /** Call from a tap handler: also unlocks audio on iOS so the end beep can play. */
  start(setId: string, seconds: number) {
    try {
      audio ??= new AudioContext()
      void audio.resume()
    } catch {
      audio = null
    }
    const now = Date.now()
    set({ setId, startedAt: now, endsAt: now + seconds * 1000, total: seconds })
  },
  adjust(deltaSeconds: number) {
    if (!state) return
    const endsAt = Math.max(Date.now(), state.endsAt + deltaSeconds * 1000)
    set({ ...state, endsAt, total: Math.max(0, state.total + deltaSeconds) })
  },
  /** Returns how long the rest actually lasted, in seconds. */
  stop(): { setId: string; seconds: number } | null {
    if (!state) return null
    const r = { setId: state.setId, seconds: Math.round((Math.min(Date.now(), state.endsAt) - state.startedAt) / 1000) }
    set(null)
    return r
  },
  beep() {
    navigator.vibrate?.([200, 100, 200])
    if (!audio) return
    const t = audio.currentTime
    for (const [i, f] of [880, 1175].entries()) {
      const o = audio.createOscillator()
      const g = audio.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + i * 0.18)
      g.gain.exponentialRampToValueAtTime(0.3, t + i * 0.18 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16)
      o.connect(g).connect(audio.destination)
      o.start(t + i * 0.18)
      o.stop(t + i * 0.18 + 0.17)
    }
  },
}

export const useRestTimer = () => useSyncExternalStore(restTimer.subscribe, restTimer.get)

/** Stop the timer and save how long the rest lasted on the set that started it. */
export async function finishRest(): Promise<void> {
  const r = restTimer.stop()
  if (!r) return
  const s = await db.set_logs.get(r.setId)
  if (s) await updateSet(s, { rest_seconds: r.seconds })
}
