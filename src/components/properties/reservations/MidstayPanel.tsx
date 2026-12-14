'use client'
import { useCallback, useEffect, useState } from 'react'
import { MidstayPicker } from '@/components/guest/MidstayPicker'
import type { MidstayItem } from '@/lib/hub/midstay'

type State = { items: MidstayItem[]; minDate: string; maxDate: string }

/** Междинните почиствания в резервацията: Слав ги отказва или мести, ако гостът му е казал по телефона. */
export function MidstayPanel({ id }: { id: string }) {
  const [s, setS] = useState<State | null>(null)
  const url = `/api/hub/reservations/${id}/midstay`
  const load = useCallback(() => {
    fetch(url).then(r => (r.ok ? r.json() : null)).then(d => setS(d)).catch(() => setS(null))
  }, [url])
  useEffect(() => { load() }, [load])
  if (!s || s.items.length === 0) return null
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Междинно почистване</p>
      <p className="text-xs text-muted-foreground">Ако гостът иска да откаже или да смени деня, промени го тук.</p>
      <MidstayPicker token="" lang="bg" items={s.items} minDate={s.minDate} maxDate={s.maxDate} endpoint={url} onDone={load} />
    </div>
  )
}
