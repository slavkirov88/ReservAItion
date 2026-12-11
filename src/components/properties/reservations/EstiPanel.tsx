'use client'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { GuestRegistration } from '@/components/guest/GuestRegistration'
import { copyText } from '@/components/properties/setup/shared'
import { countryOptions, monthNames, type EstiPerson } from '@/lib/hub/esti-guest'
import type { EstiStatus } from '@/lib/hub/esti-status'

type State = { enabled: boolean; expected: number | null; persons: EstiPerson[]; exportedCount: number; status: EstiStatus }

const tone: Record<string, string> = {
  done: 'bg-emerald-500/15 text-emerald-300', partial: 'bg-amber-500/15 text-amber-300',
  missing: 'bg-red-500/15 text-red-300', unlocked: 'bg-zinc-500/20 text-zinc-300', purged: 'bg-zinc-500/20 text-zinc-400',
}

/** ЕСТИ блок в резервацията: статус, гостите, линк за Booking/Airbnb, ръчно отключване. */
export function EstiPanel({ kind, id }: { kind: 'reservation' | 'block'; id: string }) {
  const [s, setS] = useState<State | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const url = `/api/hub/esti/stay?kind=${kind}&id=${id}`

  const load = useCallback(() => {
    fetch(url).then(r => (r.ok ? r.json() : null)).then(d => setS(d)).catch(() => setS(null))
  }, [url])
  useEffect(() => { load() }, [load])

  async function copyLink() {
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/external-blocks/${id}/guest-link`, { method: 'POST' })
      const d = r.ok ? await r.json() as { token?: string } : null
      if (!d?.token) { toast.error('Не успях да направя линк'); return }
      const ok = await copyText(`${window.location.origin}/g/${d.token}`)
      if (ok) toast.success('Линкът е копиран. Прати го в чата на Booking/Airbnb.')
      else toast.error('Не успях да копирам')
    } finally { setBusy(false) }
  }

  async function setUnlocked(unlocked: boolean) {
    setBusy(true)
    try {
      const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unlocked }) })
      if (r.ok) { toast.success(unlocked ? 'Кодът е отключен за госта' : 'Кодът пак чака регистрация'); load() } else toast.error('Не успях')
    } finally { setBusy(false) }
  }

  if (s === undefined || s === null) return null
  const linkButton = kind === 'block' && (
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={copyLink}>Копирай линк за госта</Button>
  )
  if (!s.enabled || s.status.kind === 'off') return linkButton ? <div>{linkButton}</div> : null
  const st = s.status

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone[st.kind] ?? ''}`}>{st.label}</span>
        {st.warn && <span className="text-xs text-amber-300">{st.warn}</span>}
      </div>
      {s.persons.length > 0 && !editing && (
        <ul className="text-sm text-muted-foreground">
          {s.persons.map((p, i) => <li key={i}>{p.firstName} {p.lastName} · {p.birthDate.split('-').reverse().join('.')}{p.citizenship !== 'BG' ? ` · ${p.citizenship}` : ''}</li>)}
        </ul>
      )}
      {editing ? (
        <GuestRegistration token="" lang="bg" initial={s.persons} expected={s.expected} locked={false} cleared={false}
          countries={countryOptions('bg')} months={monthNames('bg')} endpoint={url} method="PUT"
          onDone={() => { setEditing(false); toast.success('Гостите са запазени'); load() }} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {linkButton}
          {!st.exported && (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              {s.persons.length > 0 ? 'Редактирай гостите' : 'Въведи гостите'}
            </Button>
          )}
          {st.kind === 'missing' && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setUnlocked(true)}>Отключи без ЕСТИ</Button>}
          {st.kind === 'unlocked' && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setUnlocked(false)}>Върни заключването</Button>}
        </div>
      )}
    </div>
  )
}
