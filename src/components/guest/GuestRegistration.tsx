'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { guestText } from '@/lib/hub/guest-i18n'
import type { GuestLang } from '@/lib/hub/guest-page-view'
import { ESTI_ERROR_TEXT, MAX_ESTI_PERSONS, egnInfo, type EstiErrorCode, type EstiFieldError, type EstiPerson } from '@/lib/hub/esti-guest'

type Draft = { firstName: string; lastName: string; day: string; month: string; year: string; sex: '' | 'M' | 'F'; citizenship: string; egn: string; docType: 'passport' | 'id_card'; docNumber: string }

const empty = (): Draft => ({ firstName: '', lastName: '', day: '', month: '', year: '', sex: '', citizenship: 'BG', egn: '', docType: 'passport', docNumber: '' })
const fromPerson = (p: EstiPerson): Draft => ({
  firstName: p.firstName, lastName: p.lastName, year: p.birthDate.slice(0, 4), month: String(Number(p.birthDate.slice(5, 7))), day: String(Number(p.birthDate.slice(8, 10))),
  sex: p.sex, citizenship: p.citizenship, egn: p.egn ?? '', docType: p.docType ?? 'passport', docNumber: p.docNumber ?? '',
})
const toBody = (d: Draft) => ({
  firstName: d.firstName, lastName: d.lastName, sex: d.sex,
  birthDate: d.year && d.month && d.day ? `${d.year}-${d.month.padStart(2, '0')}-${d.day.padStart(2, '0')}` : '',
  citizenship: d.citizenship,
  ...(d.citizenship === 'BG' ? { egn: d.egn.trim() } : { docType: d.docType, docNumber: d.docNumber }),
})

const input = 'w-full rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-[15px] text-zinc-100 outline-none focus:border-amber-200/70'
const label = 'mb-1 block text-xs text-zinc-400'

export function GuestRegistration({ token, lang, initial, expected, locked, cleared, countries, months, endpoint, method = 'POST', onDone }: {
  token: string; lang: GuestLang; initial: EstiPerson[]; expected: number | null; locked: boolean; cleared: boolean
  /** Подредени на сървъра, за да съвпадат при хидратация. */
  countries: { code: string; name: string }[]; months: string[]
  /** За приложението на Slav: друг адрес и метод вместо публичния. */
  endpoint?: string; method?: 'POST' | 'PUT'; onDone?: () => void
}) {
  const t = guestText(lang)
  const errText = ESTI_ERROR_TEXT[lang]
  const router = useRouter()
  const [editing, setEditing] = useState(!cleared && !locked)
  const [rows, setRows] = useState<Draft[]>(() => initial.length > 0
    ? initial.map(fromPerson)
    : Array.from({ length: Math.min(Math.max(expected ?? 1, 1), MAX_ESTI_PERSONS) }, empty))
  const [errors, setErrors] = useState<EstiFieldError[]>([])
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)

  const years = useMemo(() => {
    const now = new Date().getFullYear()
    return Array.from({ length: now - 1900 + 1 }, (_, i) => String(now - i))
  }, [])

  const set = (i: number, patch: Partial<Draft>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  // От валидно ЕГН попълваме датата на раждане и пола.
  const setEgn = (i: number, value: string) => {
    const egn = value.replace(/\D/g, '').slice(0, 10)
    const info = egnInfo(egn)
    set(i, info
      ? { egn, sex: info.sex, year: info.birthDate.slice(0, 4), month: String(Number(info.birthDate.slice(5, 7))), day: String(Number(info.birthDate.slice(8, 10))) }
      : { egn })
  }
  const errOf = (i: number, field: string): string | null => {
    const e = errors.find(x => x.person === i && x.field === field)
    return e ? errText[e.code as EstiErrorCode] ?? errText.invalid : null
  }

  async function submit() {
    setSending(true); setFailed(false); setErrors([])
    try {
      const r = await fetch(endpoint ?? `/api/g/${encodeURIComponent(token)}/registration`, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persons: rows.map(toBody) }),
      })
      if (r.ok) { setEditing(false); if (onDone) onDone(); else router.refresh(); return }
      const j = await r.json().catch(() => ({}))
      if (Array.isArray(j.errors)) setErrors(j.errors)
      setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setSending(false)
    }
  }

  if (locked) return <p className="text-zinc-300">{t.regLocked}</p>
  if (!editing) {
    return (
      <div className="space-y-3">
        <p className="text-emerald-300">{t.regDone}</p>
        <ul className="text-zinc-300">{rows.map((r, i) => <li key={i}>{r.firstName} {r.lastName}</li>)}</ul>
        <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-white/20 px-4 py-2 text-sm">{t.edit}</button>
      </div>
    )
  }

  const Err = ({ i, f }: { i: number; f: string }) => {
    const m = errOf(i, f)
    return m ? <p className="mt-1 text-xs text-red-300">{m}</p> : null
  }

  return (
    <div className="space-y-4">
      <p>{t.regIntro}</p>
      {rows.map((r, i) => {
        const foreign = r.citizenship !== 'BG'
        return (
          <div key={i} className="space-y-3 rounded-xl border border-white/10 p-4">
            <div className="flex items-center justify-between">
              <p className="font-medium text-zinc-100">{t.guestN(i + 1)}</p>
              {rows.length > 1 && (
                <button type="button" onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} className="text-xs text-zinc-400 underline">{t.remove}</button>
              )}
            </div>
            <div>
              <label className={label} htmlFor={`c${i}`}>{t.citizenship}</label>
              <select id={`c${i}`} className={input} value={r.citizenship} onChange={e => set(i, { citizenship: e.target.value })}>
                {countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              <Err i={i} f="citizenship" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor={`f${i}`}>{t.firstName}</label>
                <input id={`f${i}`} className={input} autoComplete="off" maxLength={150} value={r.firstName} onChange={e => set(i, { firstName: e.target.value })} />
                <Err i={i} f="firstName" />
              </div>
              <div>
                <label className={label} htmlFor={`l${i}`}>{t.lastName}</label>
                <input id={`l${i}`} className={input} autoComplete="off" maxLength={150} value={r.lastName} onChange={e => set(i, { lastName: e.target.value })} />
                <Err i={i} f="lastName" />
              </div>
            </div>
            {foreign && <p className="-mt-1 text-xs text-zinc-500">{t.latinHint}</p>}
            {!foreign && (
              <div>
                <label className={label} htmlFor={`e${i}`}>{t.egn}</label>
                <input id={`e${i}`} className={input} inputMode="numeric" autoComplete="off" maxLength={10} value={r.egn} onChange={e => setEgn(i, e.target.value)} />
                <p className="mt-1 text-xs text-zinc-500">{t.egnHint}</p>
                <Err i={i} f="egn" />
              </div>
            )}
            <div>
              <span className={label}>{t.birthDate}</span>
              <div className="grid grid-cols-[1fr_2fr_1.3fr] gap-2">
                <select aria-label={t.day} className={input} value={r.day} onChange={e => set(i, { day: e.target.value })}>
                  <option value="">{t.day}</option>
                  {Array.from({ length: 31 }, (_, d) => <option key={d} value={String(d + 1)}>{d + 1}</option>)}
                </select>
                <select aria-label={t.month} className={input} value={r.month} onChange={e => set(i, { month: e.target.value })}>
                  <option value="">{t.month}</option>
                  {months.map((m, k) => <option key={k} value={String(k + 1)}>{m}</option>)}
                </select>
                <select aria-label={t.year} className={input} value={r.year} onChange={e => set(i, { year: e.target.value })}>
                  <option value="">{t.year}</option>
                  {years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <Err i={i} f="birthDate" />
            </div>
            <div>
              <span className={label}>{t.sex}</span>
              <div className="flex gap-2">
                {(['M', 'F'] as const).map(v => (
                  <button key={v} type="button" onClick={() => set(i, { sex: v })}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm ${r.sex === v ? 'border-amber-200 bg-amber-200 text-zinc-900' : 'border-white/15 text-zinc-200'}`}>
                    {v === 'M' ? t.male : t.female}
                  </button>
                ))}
              </div>
              <Err i={i} f="sex" />
            </div>
            {foreign && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={label} htmlFor={`dt${i}`}>{t.docType}</label>
                  <select id={`dt${i}`} className={input} value={r.docType} onChange={e => set(i, { docType: e.target.value === 'id_card' ? 'id_card' : 'passport' })}>
                    <option value="passport">{t.passport}</option>
                    <option value="id_card">{t.idCard}</option>
                  </select>
                </div>
                <div>
                  <label className={label} htmlFor={`dn${i}`}>{t.docNumber}</label>
                  <input id={`dn${i}`} className={input} autoComplete="off" maxLength={20} value={r.docNumber} onChange={e => set(i, { docNumber: e.target.value })} />
                  <Err i={i} f="docNumber" />
                </div>
              </div>
            )}
          </div>
        )
      })}
      {rows.length < MAX_ESTI_PERSONS && (
        <button type="button" onClick={() => setRows(rs => [...rs, empty()])} className="rounded-full border border-white/20 px-4 py-2 text-sm">{t.addGuest}</button>
      )}
      {failed && <p className="text-sm text-red-300">{t.regError}</p>}
      <button type="button" disabled={sending} onClick={submit}
        className="w-full rounded-full bg-amber-200 px-4 py-3 font-medium text-zinc-900 disabled:opacity-60">
        {sending ? t.sending : t.send}
      </button>
      <p className="text-xs text-zinc-500">{t.regLaw}</p>
    </div>
  )
}
