'use client'
import { useEffect, useRef, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { EXPENSE_CATEGORIES, EXPENSE_LABELS, type FinanceSummary, type FinanceTotals } from '@/lib/hub/finance'

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const eur = (n: number) => `${n.toFixed(2)} €`

export default function ReportPage() {
  const year = Number(todayInSofia().slice(0, 4))
  const [from, setFrom] = useState(`${year}-01-01`)
  const [to, setTo] = useState(`${year}-12-31`) // включително
  const [data, setData] = useState<FinanceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [allProps, setAllProps] = useState<{ id: string; name: string }[]>([])
  const [picked, setPicked] = useState<string[]>([]) // празно = всички имоти
  const seq = useRef(0)

  const toExclusive = to ? addDays(to, 1) : ''
  const propsQs = picked.length > 0 ? `&properties=${picked.join(',')}` : ''
  const qs = `from=${from}&to=${toExclusive}${propsQs}`

  useEffect(() => {
    fetch('/api/hub/properties').then(r => r.json()).then(d => setAllProps((d.properties ?? []).map((p: { id: string; name: string }) => ({ id: p.id, name: p.name })))).catch(() => {})
  }, [])

  function togglePicked(id: string) {
    setPicked(cur => cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id])
  }

  useEffect(() => {
    if (!from || !to) { setLoading(false); return }
    const id = ++seq.current
    setLoading(true); setError('')
    fetch(`/api/hub/report?from=${from}&to=${addDays(to, 1)}${propsQs}`)
      .then(async r => {
        if (id !== seq.current) return
        if (r.ok) setData(await r.json()); else { setData(null); setError(await errorOf(r)) }
      })
      .catch(() => { if (id === seq.current) { setData(null); setError('Неуспешно зареждане на отчета') } })
      .finally(() => { if (id === seq.current) setLoading(false) })
  }, [from, to, propsQs])

  function preset(f: string, t: string) { setFrom(f); setTo(t) }

  const row = (key: string, name: string, f: FinanceTotals, bold = false, pct?: { feePct: number | null; feeMissing: boolean }) => (
    <tr key={key} className={`border-b ${bold ? 'font-semibold' : ''}`}>
      <td className="p-1">{name}</td>
      <td className="p-1 text-right">{f.nights}</td>
      <td className="p-1 text-right">{eur(f.revenue)}</td>
      <td className="p-1 text-right">{eur(f.paid)}</td>
      <td className="p-1 text-right">{eur(f.remaining)}</td>
      <td className={`p-1 text-right ${f.unpriced > 0 ? 'font-semibold text-amber-600' : ''}`}>{f.unpriced > 0 ? `${f.unpriced} (попълни цени)` : '0'}</td>
      <td className="p-1 text-right">{eur(f.expensesTotal)}</td>
      <td className={`p-1 text-right ${f.profit < 0 ? 'text-red-600' : ''}`}>{eur(f.profit)}</td>
      <td className="p-1 text-right">{f.occupancyPct.toFixed(1)}%</td>
      <td className={`p-1 text-right ${f.netRevenue < 0 ? 'text-red-600' : ''}`}>{eur(f.netRevenue)}</td>
      <td className={`p-1 text-right ${pct?.feeMissing ? 'text-amber-600' : ''}`}>{pct ? (pct.feeMissing ? 'няма процент' : `${pct.feePct}%`) : ''}</td>
      <td className="p-1 text-right">{eur(f.managementFee)}</td>
      <td className="p-1 text-right">{eur(f.ownerPayout)}</td>
    </tr>
  )

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Отчет</h1>

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <button type="button" className="rounded border px-3 py-1" onClick={() => preset(`${year}-01-01`, `${year}-12-31`)}>Тази година</button>
        <button type="button" className="rounded border px-3 py-1" onClick={() => preset(`${year}-05-01`, `${year}-09-30`)}>Лято май-септември</button>
        <button type="button" className="rounded border px-3 py-1" onClick={() => preset(`${year - 1}-01-01`, `${year - 1}-12-31`)}>Миналата година</button>
        <label>От<input type="date" value={from} onChange={e => setFrom(e.target.value)} className="block border bg-background p-1" /></label>
        <label>До (включително)<input type="date" value={to} onChange={e => setTo(e.target.value)} className="block border bg-background p-1" /></label>
        {from && to && to >= from && (
          <a href={`/api/hub/report?${qs}&format=csv`} className="rounded bg-primary px-3 py-1 text-primary-foreground">Изтегли Excel</a>
        )}
      </div>

      {allProps.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-medium">Имоти:</span>
          <button type="button" className={`rounded border px-3 py-1 ${picked.length === 0 ? 'bg-primary text-primary-foreground' : ''}`} onClick={() => setPicked([])}>Всички</button>
          {allProps.map(p => (
            <label key={p.id} className="flex items-center gap-1">
              <input type="checkbox" checked={picked.includes(p.id)} onChange={() => togglePicked(p.id)} /> {p.name}
            </label>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading &&<p className="text-sm text-muted-foreground">Зареждане...</p>}
      {!loading && data && (
        <>
          {data.properties.length === 0 && <p className="text-muted-foreground">Още няма имоти.</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-1">Имот</th><th className="p-1 text-right">Нощувки</th><th className="p-1 text-right">Приход</th>
                  <th className="p-1 text-right">Платено</th><th className="p-1 text-right">Остава</th><th className="p-1 text-right">Без цена</th>
                  <th className="p-1 text-right">Разходи</th><th className="p-1 text-right">Печалба</th><th className="p-1 text-right">Заетост %</th>
                  <th className="p-1 text-right">Чист приход</th><th className="p-1 text-right">Процент</th>
                  <th className="p-1 text-right">Твой дял</th><th className="p-1 text-right">На собственика</th>
                </tr>
              </thead>
              <tbody>
                {data.properties.map(p => row(p.propertyId, p.name, p, false, p))}
                {row('total', 'Общо', data.totals, true)}
              </tbody>
            </table>
          </div>
          {data.totals.feeMissingCount > 0 && (
            <p className="text-sm text-amber-600">За {data.totals.feeMissingCount} имота няма процент. Задай го в Имоти и линкове.</p>
          )}

          <section className="max-w-sm text-sm">
            <h2 className="mb-1 font-semibold">Разходи по категория</h2>
            <table className="w-full">
              <tbody>
                {EXPENSE_CATEGORIES.map(c => (
                  <tr key={c} className="border-b"><td className="p-1">{EXPENSE_LABELS[c]}</td><td className="p-1 text-right">{eur(data.totals.expensesByCategory[c])}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          <p className="text-sm text-muted-foreground">Очаквани от задържани: {eur(data.totals.expectedRevenue)}</p>
        </>
      )}
    </div>
  )
}
