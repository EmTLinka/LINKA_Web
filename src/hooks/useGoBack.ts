import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * A ‹ back link that returns to where the reader came from (the Sado map,
 * a place, a memory) rather than to one fixed page. Only when there is
 * nothing in LINKA to go back to (a shared link opened fresh) does it go to
 * `fallback`. The link's own href stays `fallback`, for a new tab.
 *
 * React Router keeps `idx` (0 for the first entry of this visit) in
 * history.state; a saved form replaces its own entry, so Back never lands on
 * a form just sent.
 */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  return (event?: MouseEvent<HTMLElement>) => {
    if (event && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return
    event?.preventDefault()
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }
}
