'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { guestText } from '@/lib/hub/guest-i18n'
import type { GuestLang } from '@/lib/hub/guest-page-view'
import type { MidstayItem } from '@/lib/hub/midstay'

const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
const btn = 'rounded-full border border-white/20 px-3 py-1.5 text-sm text-zinc-100 disabled:opacity-50'

/** Междинните почиствания на престоя: всяко може да се откаже или премести отделно. */
export function MidstayPicker({ token, lang, items, minDate, maxDate, endpoint, onDone }: {
  token: string; lang: GuestLang; items: MidstayItem[]
  /** първата и последната дата, които могат да се изберат (вътре в престоя, от утре) */
  minDate: string; maxDate: string
  /** За приложението на Слав: друг адрес вместо публичния. */
  endpoint?: string; onDone?: () => void
}) {
  const t = guestText(lang)
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [pick, setPick] = useState('')
  const [msg, setMsg] = useState('')

  async function send(planned: string, action: 'skip' | 'reset' | 'move', to?: string) {
    setBusy(planned); setMsg('')
    try {
      const r = await fetch(endpoint ?? `/api/g/${encodeURIComponent(token)}/midstay`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planned, action, to }),
      })
      if (r.ok) { setOpen(null); setPick(''); if (onDone) onDone(); else router.refresh(); return }
      const j = await r.json().catch(() => ({}))
      setMsg(j?.error === 'too_late' ? t.midTooLate : t.midError)
    } catch {
      setMsg(t.midError)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      {items.map(it => {
        const moved = it.date != null && it.date !== it.planned
        const label = it.date == null ? t.midSkipped(dm(it.planned)) : moved ? t.midMoved(dm(it.date), dm(it.planned)) : t.midOn(dm(it.date))
        return (
          <div key={it.planned} className="space-y-2 rounded-xl border border-white/10 p-3">
            <p className={it.date == null ? 'text-zinc-400 line-through' : 'font-medium text-zinc-100'}>{label}</p>
            <div className="flex flex-wrap gap-2">
              {it.date != null && <button type="button" className={btn} disabled={busy === it.planned} onClick={() => send(it.planned, 'skip')}>{t.midSkip}</button>}
              {it.date != null && <button type="button" className={btn} disabled={busy === it.planned} onClick={() => { setOpen(open === it.planned ? null : it.planned); setPick(it.date ?? '') }}>{t.midMove}</button>}
              {(it.date == null || moved) && <button type="button" className={btn} disabled={busy === it.planned} onClick={() => send(it.planned, 'reset')}>{t.midReset}</button>}
            </div>
            {open === it.planned && (
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs text-zinc-400">{t.midPick}
                  <input type="date" value={pick} min={minDate} max={maxDate} onChange={e => setPick(e.target.value)}
                    className="mt-1 block rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-[15px] text-zinc-100" />
                </label>
                <button type="button" className={btn} disabled={!pick || busy === it.planned} onClick={() => send(it.planned, 'move', pick)}>{t.midSave}</button>
                <button type="button" className={btn} onClick={() => setOpen(null)}>{t.midCancel}</button>
              </div>
            )}
          </div>
        )
      })}
      {msg && <p role="alert" className="text-sm text-amber-300">{msg}</p>}
    </div>
  )
}
