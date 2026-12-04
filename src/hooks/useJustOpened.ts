import { useState } from 'react'

/**
 * True during the render in which `open` flips from false to true.
 * Lets a sheet reset its form while rendering (React's "adjust state on prop change"
 * pattern) instead of in an effect, which would paint stale values first.
 */
export function useJustOpened(open: boolean): boolean {
  const [prev, setPrev] = useState(false)
  if (open !== prev) {
    setPrev(open)
    return open
  }
  return false
}
