'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { CalendarGrid, COLOR, LEGEND } from '@/components/properties/CalendarGrid'
import { MonthCalendar } from '@/components/properties/MonthCalendar'
import { MONTH_NAMES_BG, addMonths, monthRange } from '@/lib/hub/date-range'
import { todayInSofia } from '@/lib/hub/dates'
import type { OccupancyItem } from '@/lib/hub/types'

type Data = { from: string; days: number; properties: { id: string; name: string }[]; items: Record<string, OccupancyItem[]> }

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

export default function PropertiesPage() {
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [sel, setSel] = useState<{ propertyId: string; item: OccupancyItem } | null>(null)
  const [msg, setMsg] = useState('')
  const [loadError, setLoadError] = useState('')
  const [version, setVersion] = useState(0)
  const today = todayInSofia()
  const [ym, setYm] = useState({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) })
  const [view, setView] = useState<'all' | 'one'>('all')
  const [oneId, setOneId] = useState('')
  const seq = useRef(0)

  useEffect(() => {
    const my = ++seq.current
    const { from, days } = monthRange(ym.year, ym.month)
    fetch(`/api/hub/calendar?from=${from}&days=${days}`)
      .then(async r => {
        if (my !== seq.current) return
        if (r.ok) { const d = await r.json(); if (my === seq.current) { setData(d); setLoadError('') } } else setLoadError(await errorOf(r))
      })
      .catch(() => { if (my === seq.current) setLoadError('Неуспешно зареждане на календара') })
  }, [version, ym])

  async function saveGuests(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!sel) return
    const f = new FormData(e.currentTarget)
    // Сумите се пращат само ако са попълнени, за да не изтрием вече въведена сума.
    const amounts: { totalAmount?: number; paidAmount?: number } = {}
    if (f.get('total')) amounts.totalAmount = Number(f.get('total'))
    if (f.get('paid')) amounts.paidAmount = Number(f.get('paid'))
    const r = await fetch(`/api/hub/external-blocks/${sel.item.refId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...amounts,
        adults: Number(f.get('adults')), children: Number(f.get('children') || 0), cot: f.get('cot') === 'on',
        extraTowels: Number(f.get('towels') || 0), extraSheets: Number(f.get('sheets') || 0), note: String(f.get('note') || ''),
      }),
    })
    if (r.ok) { setMsg('Запазено'); setSel(null); setVersion(v => v + 1) } else setMsg(await errorOf(r))
  }

  async function cancelReservation() {
    if (!sel) return
    if (!confirm('Да откажа ли резервацията? Датите се освобождават в календара и в Booking/Airbnb (със закъснение). Връщането на пари е отделно.')) return
    try {
      const r = await fetch(`/api/hub/reservations/${sel.item.refId}/cancel`, { method: 'POST' })
      if (r.ok) { setMsg('Резервацията е отказана, датите са свободни'); setSel(null); setVersion(v => v + 1) } else setMsg(await errorOf(r))
    } catch { setMsg('Грешка при връзката') }
  }

  async function addCleaning(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const r = await fetch('/api/hub/cleaning-tasks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId: f.get('propertyId'), date: f.get('date'), time: f.get('time') || null, note: String(f.get('note') || '') }),
    })
    if (r.ok) { setMsg('Почистването е добавено'); setVersion(v => v + 1) } else setMsg(await errorOf(r))
  }

  if (!data) return <div><PropertiesNav />{loadError ? <p className="text-sm text-red-600">{loadError}</p> : <p>Зареждане...</p>}</div>
  const selectedOne = data.properties.some(p => p.id === oneId) ? oneId : (data.properties[0]?.id ?? '')
  const isExternal = sel && (sel.item.source === 'booking' || sel.item.source === 'airbnb')
  return (
    <div className="space-y-6">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Календар на имотите</h1>
      {data.properties.length === 0 && <p>Още няма имоти. Добави ги в &bdquo;Имоти и линкове&ldquo;.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Предишен месец" className="rounded border px-3 py-1 hover:bg-accent" onClick={() => setYm(v => addMonths(v.year, v.month, -1))}>‹</button>
        <span className="min-w-40 text-center text-lg font-semibold capitalize">{MONTH_NAMES_BG[ym.month - 1]} {ym.year}</span>
        <button type="button" aria-label="Следващ месец" className="rounded border px-3 py-1 hover:bg-accent" onClick={() => setYm(v => addMonths(v.year, v.month, 1))}>›</button>
        <button type="button" className="rounded border px-3 py-1 text-sm hover:bg-accent" onClick={() => setYm({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) })}>Днес</button>
        <span className="ml-auto flex overflow-hidden rounded border text-sm">
          <button type="button" className={`px-3 py-1 ${view === 'all' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`} onClick={() => setView('all')}>Всички имоти</button>
          <button type="button" className={`px-3 py-1 ${view === 'one' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`} onClick={() => setView('one')}>Един имот</button>
        </span>
      </div>
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {view === 'all' ? (
        <CalendarGrid
          from={data.from} days={data.days} properties={data.properties} items={data.items}
          onFree={(pid, day) => router.push(`/properties/new?property=${pid}&date=${day}`)}
          onItem={(propertyId, item) => setSel({ propertyId, item })}
        />
      ) : (
        <div className="space-y-2">
          <select value={selectedOne} onChange={e => setOneId(e.target.value)} className="border bg-background p-1 text-sm">
            {data.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="flex flex-wrap gap-3 text-xs">
            {LEGEND.map(([s, l]) => <span key={s} className="flex items-center gap-1"><i className={`inline-block h-3 w-3 rounded ${COLOR[s]}`} />{l}</span>)}
          </div>
          {selectedOne && (
            <MonthCalendar
              year={ym.year} month={ym.month} items={data.items[selectedOne] ?? []} today={today}
              onFree={day => router.push(`/properties/new?property=${selectedOne}&date=${day}`)}
              onItem={item => setSel({ propertyId: selectedOne, item })}
            />
          )}
        </div>
      )}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}

      {sel && (
        <div className="rounded border p-3 text-sm">
          <p className="font-medium">{sel.item.label}: {sel.item.start} до {sel.item.end}</p>
          {isExternal ? (
            <form key={sel.item.refId} onSubmit={saveGuests} className="mt-2 grid max-w-md grid-cols-2 gap-2">
              <label>Възрастни<input name="adults" type="number" min={1} max={30} required className="w-full border bg-background p-1" /></label>
              <label>Деца<input name="children" type="number" min={0} defaultValue={0} className="w-full border bg-background p-1" /></label>
              <label>Допълнителни кърпи<input name="towels" type="number" min={0} defaultValue={0} className="w-full border bg-background p-1" /></label>
              <label>Допълнителни чаршафи<input name="sheets" type="number" min={0} defaultValue={0} className="w-full border bg-background p-1" /></label>
              <label className="col-span-2"><input name="cot" type="checkbox" /> Кошара</label>
              <label>Обща сума (€)<input name="total" type="number" min={0} step="0.01" placeholder="въведи сума" className="w-full border bg-background p-1" /></label>
              <label>Платено (€)<input name="paid" type="number" min={0} step="0.01" placeholder="въведи сума" className="w-full border bg-background p-1" /></label>
              <label className="col-span-2">Бележка<input name="note" maxLength={500} className="w-full border bg-background p-1" /></label>
              <button className="col-span-2 rounded bg-primary p-2 text-primary-foreground">Запази гостите</button>
            </form>
          ) : sel.item.source === 'direct' || sel.item.source === 'hold' ? (
            <div className="mt-2 space-y-2">
              <p className="text-muted-foreground">Задържаните се управляват и от &bdquo;Задържани&ldquo;.</p>
              <button type="button" className="rounded border border-red-600 px-3 py-1 text-red-600" onClick={cancelReservation}>Откажи резервацията</button>
            </div>
          ) : <p className="text-muted-foreground">Ръчно затворена дата.</p>}
          <button type="button" className="mt-2 underline" onClick={() => setSel(null)}>затвори</button>
        </div>
      )}

      <form onSubmit={addCleaning} className="grid max-w-md grid-cols-2 gap-2 rounded border p-3 text-sm">
        <h2 className="col-span-2 font-semibold">Добави допълнително почистване</h2>
        <label className="col-span-2">Имот
          <select name="propertyId" required className="w-full border bg-background p-1">{data.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
        <label>Дата<input name="date" type="date" required className="w-full border bg-background p-1" /></label>
        <label>Час (по желание)<input name="time" type="time" className="w-full border bg-background p-1" /></label>
        <label className="col-span-2">Бележка<input name="note" maxLength={500} placeholder="по желание на госта" className="w-full border bg-background p-1" /></label>
        <button className="col-span-2 rounded bg-primary p-2 text-primary-foreground">Добави</button>
      </form>
    </div>
  )
}
