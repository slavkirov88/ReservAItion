'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { addDays, todayInSofia } from '@/lib/hub/dates'

type Quote = { total: number; nights: number; weekendNights: number; description: string }
type Result = {
  propertyId: string; name: string; city: string | null; building: string | null
  capacityGuests: number | null; capacityUnknown: boolean; quote: Quote | null; quoteMissing?: boolean; missingNights?: number; minStayWarning: boolean
  blockedBy: { start: string; end: string; source: string }[]; freeNights: string[]
}
type Data = { free: Result[]; almostFree: Result[]; from: string; to: string; nights: number }
type PropLite = { city: string | null; building: string | null }

const SOURCE_LABEL: Record<string, string> = {
  booking: 'Booking', airbnb: 'Airbnb', direct: 'Директна', hold: 'Задържана', manual: 'Затворено',
}
const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
const money = (n: number) => `${n.toFixed(2).replace('.', ',')} €`
const placeOf = (r: { city: string | null; building: string | null }) => [r.city ?? 'Без град', r.building].filter(Boolean).join(' · ')

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

function clientText(r: Result, from: string, to: string, nights: number): string {
  const lines = [
    `${r.name}${r.city || r.building ? ` (${[r.city, r.building].filter(Boolean).join(', ')})` : ''}`,
    `Дати: ${dm(from)} - ${dm(to)} (${nights} ${nights === 1 ? 'нощувка' : 'нощувки'})`,
  ]
  if (r.quote) lines.push(`Цена: ${money(r.quote.total)}`)
  if (r.capacityGuests != null) lines.push(`Побира до ${r.capacityGuests} души`)
  return lines.join('\n')
}

function group(list: Result[]): [string, Result[]][] {
  const m = new Map<string, Result[]>()
  for (const r of list) {
    const k = placeOf(r)
    m.set(k, [...(m.get(k) ?? []), r])
  }
  return [...m.entries()]
}

function Card({ r, from, to, nights, guests, onHeld }: { r: Result; from: string; to: string; nights: number; guests: string; onHeld: () => void }) {
  const [copied, setCopied] = useState(false)
  const [holdOpen, setHoldOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function copyText() {
    try {
      await navigator.clipboard.writeText(clientText(r, from, to, nights))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { setNote('Неуспешно копиране') }
  }

  async function hold(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setNote('')
    try {
      const res = await fetch('/api/hub/reservations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: r.propertyId, checkIn: from, checkOut: to,
          guestName: String(f.get('name') ?? '').trim(), guestPhone: String(f.get('phone') ?? '').trim(),
          adults: Number(guests) >= 1 ? Math.min(30, Number(guests)) : 2, children: 0,
          totalAmount: r.quote?.total ?? null, mode: 'hold',
        }),
      })
      if (!res.ok) { setNote(await errorOf(res)); return }
      const body = await res.json().catch(() => ({}))
      setNote(body.message ? `Задържано. ${body.message}` : 'Задържано')
      setHoldOpen(false)
      onHeld()
    } catch {
      setNote('Грешка при връзката')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 rounded border p-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-semibold">{r.name}</p>
          {r.building && <p className="text-muted-foreground">{r.building}</p>}
        </div>
        <p className="text-muted-foreground">{r.capacityGuests != null ? `до ${r.capacityGuests} души` : 'брой гости: питай'}</p>
      </div>
      {r.quote
        ? <p><span className="font-medium">{money(r.quote.total)}</span> <span className="text-muted-foreground">({r.quote.description})</span></p>
        : r.quoteMissing
          ? <p className="text-amber-500">няма цена за {r.missingNights ?? 0} {r.missingNights === 1 ? 'нощ' : 'нощи'}</p>
          : <p className="text-muted-foreground">Няма зададена цена</p>}
      {r.minStayWarning && <p className="text-amber-500">Под минималния престой за този имот.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copyText} className="rounded border px-3 py-1 hover:bg-muted">{copied ? 'Копирано' : 'Копирай за клиента'}</button>
        <button type="button" onClick={() => setHoldOpen(o => !o)} className="rounded bg-primary px-3 py-1 text-primary-foreground">Задръж</button>
      </div>
      {holdOpen && (
        <form onSubmit={hold} className="flex flex-wrap items-end gap-2">
          <label>Име<input name="name" required className="block border bg-background p-1" /></label>
          <label>Телефон<input name="phone" required minLength={5} className="block border bg-background p-1" /></label>
          <button disabled={busy} className="rounded bg-primary px-3 py-1 text-primary-foreground disabled:opacity-50">{busy ? 'Задържам...' : 'Запази задържането'}</button>
        </form>
      )}
      {note && <p className="whitespace-pre-line">{note}</p>}
    </div>
  )
}

export default function SearchPage() {
  const today = todayInSofia()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(addDays(today, 2))
  const [guests, setGuests] = useState('')
  const [city, setCity] = useState('')
  const [building, setBuilding] = useState('')
  const [props, setProps] = useState<PropLite[]>([])
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const seq = useRef(0)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    fetch('/api/hub/properties').then(r => (r.ok ? r.json() : null)).then(j => setProps(j?.properties ?? [])).catch(() => {})
  }, [])

  const cities = useMemo(() => [...new Set(props.map(p => (p.city ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'bg')), [props])
  const buildings = useMemo(
    () => [...new Set(props.filter(p => !city || (p.city ?? '').trim() === city).map(p => (p.building ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'bg')),
    [props, city],
  )

  useEffect(() => {
    const id = ++seq.current
    if (!from || !to || to <= from) { setData(null); setError(to && from && to <= from ? 'Напускането трябва да е след пристигането' : ''); return }
    const p = new URLSearchParams({ from, to })
    if (guests) p.set('guests', guests)
    if (city) p.set('city', city)
    if (building) p.set('building', building)
    setLoading(true)
    fetch(`/api/hub/availability?${p}`)
      .then(async r => {
        if (id !== seq.current) return
        if (!r.ok) { setError(await errorOf(r)); setData(null); return }
        const j = await r.json()
        if (id !== seq.current) return
        setError(''); setData(j)
      })
      .catch(() => { if (id === seq.current) setError('Грешка при връзката') })
      .finally(() => { if (id === seq.current) setLoading(false) })
  }, [from, to, guests, city, building, version])

  const refresh = useCallback(() => setVersion(v => v + 1), [])
  const input = 'block border bg-background p-1'

  return (
    <div className="space-y-6">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Свободни</h1>

      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>От<input type="date" value={from} onChange={e => setFrom(e.target.value)} className={input} /></label>
        <label>До<input type="date" value={to} onChange={e => setTo(e.target.value)} className={input} /></label>
        <label>Гости<input type="number" min={1} max={100} value={guests} onChange={e => setGuests(e.target.value)} className={`${input} w-20`} /></label>
        <label>Град
          <select value={city} onChange={e => { setCity(e.target.value); setBuilding('') }} className={input}>
            <option value="">Всички</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Сграда
          <select value={building} onChange={e => setBuilding(e.target.value)} className={input}>
            <option value="">Всички</option>
            {buildings.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}
      {loading && <p className="text-sm text-muted-foreground">Търся...</p>}

      {data && (
        <>
          <p className="text-sm text-muted-foreground">{dm(data.from)} - {dm(data.to)} · {data.nights} {data.nights === 1 ? 'нощувка' : 'нощувки'}</p>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Свободни имоти ({data.free.length})</h2>
            {data.free.length === 0 && <p className="text-sm text-muted-foreground">Няма свободни имоти за тези дати. Виж „Почти свободни“ по-долу или опитай други дати.</p>}
            {group(data.free).map(([title, list]) => (
              <div key={title} className="space-y-2">
                <h3 className="font-medium">{title}</h3>
                {list.map(r => <Card key={r.propertyId} r={r} from={data.from} to={data.to} nights={data.nights} guests={guests} onHeld={refresh} />)}
              </div>
            ))}
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Почти свободни ({data.almostFree.length})</h2>
            <p className="text-sm text-muted-foreground">Заети най-много 2 нощи в периода. Може да предложиш други дати.</p>
            {data.almostFree.length === 0 && <p className="text-sm text-muted-foreground">Няма почти свободни имоти.</p>}
            {group(data.almostFree).map(([title, list]) => (
              <div key={title} className="space-y-2">
                <h3 className="font-medium">{title}</h3>
                {list.map(r => (
                  <div key={r.propertyId} className="rounded border p-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-muted-foreground">{r.capacityGuests != null ? `до ${r.capacityGuests} души` : 'брой гости: питай'}</p>
                    </div>
                    <p className="text-amber-500">Заето: {r.blockedBy.map(b => `${dm(b.start)} - ${dm(b.end)} (${SOURCE_LABEL[b.source] ?? b.source})`).join(', ')}</p>
                    <p className="text-muted-foreground">Свободни нощи: {r.freeNights.map(dm).join(', ')}</p>
                  </div>
                ))}
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  )
}
