'use client'
import { useEffect, useState } from 'react'
import { STAGE_LABEL, type Stage } from '@/lib/crm/guest-body'

export type GuestHit = { id: string; name: string; phone: string; email: string; stage: Stage; stays: number }

/** До 5 съвпадения от CRM-а, докато пишеш име или телефон. Избор попълва формата. */
export function GuestSuggest({ query, onPick, hidden }: { query: string; onPick: (g: GuestHit) => void; hidden?: boolean }) {
  const [hits, setHits] = useState<GuestHit[]>([])
  const [dismissed, setDismissed] = useState('')

  useEffect(() => {
    const term = query.trim()
    const digits = term.replace(/\D/g, '')
    if (term.length < 3 && digits.length < 4) return
    let stale = false
    const t = setTimeout(() => {
      fetch(`/api/hub/guests?q=${encodeURIComponent(term)}&limit=5`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => { if (!stale) setHits(((d?.guests ?? []) as GuestHit[]).slice(0, 5)) })
        .catch(() => { if (!stale) setHits([]) })
    }, 250)
    return () => { stale = true; clearTimeout(t) }
  }, [query])

  const t = query.trim()
  const long = t.length >= 3 || t.replace(/\D/g, '').length >= 4
  if (hidden || !long || hits.length === 0 || dismissed === query) return null
  return (
    <div className="rounded-lg border bg-popover p-1 text-sm shadow-sm" role="listbox" aria-label="Гости от CRM">
      <p className="px-2 py-1 text-xs text-muted-foreground">От CRM-а: избери, за да попълниш</p>
      {hits.map(g => (
        <button key={g.id} type="button" role="option" aria-selected={false}
          onClick={() => { onPick(g); setDismissed(query) }}
          className="flex w-full flex-wrap items-center gap-x-3 rounded-md px-2 py-1.5 text-left hover:bg-muted">
          <span className="font-medium">{g.name || 'Без име'}</span>
          <span className="text-muted-foreground">{g.phone || g.email}</span>
          <span className="ml-auto text-xs text-muted-foreground">{g.stays > 0 ? `${g.stays}× при нас` : STAGE_LABEL[g.stage]}</span>
        </button>
      ))}
    </div>
  )
}
