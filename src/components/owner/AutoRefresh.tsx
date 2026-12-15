'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Обновява страницата на всеки няколко минути (само докато е видима), за да не се презарежда на ръка. */
export function AutoRefresh({ minutes = 10 }: { minutes?: number }) {
  const router = useRouter()
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh() }
    const id = setInterval(refresh, minutes * 60_000)
    // Като се върне към страницата след дълго време, показва пресни данни веднага.
    let hiddenAt = 0
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) router.refresh()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [router, minutes])
  return null
}
