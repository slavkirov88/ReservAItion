'use client'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { MonthRow, YearPicture } from '@/lib/hub/owner-finance'

const MONTHS = ['Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни', 'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември']
const eur = (n: number) => `${n.toLocaleString('bg-BG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
type Resp = (YearPicture & { empty: false }) | { year: number; empty: true }

function Cells({ r }: { r: MonthRow }) {
  return (
    <>
      <td className="px-2 py-1.5 text-right">{r.nights || '–'}</td>
      <td className="px-2 py-1.5 text-right">{r.revenue ? eur(r.revenue) : '–'}</td>
      <td className="px-2 py-1.5 text-right">{r.expenses ? eur(r.expenses) : '–'}</td>
      <td className="px-2 py-1.5 text-right">{r.revenue || r.expenses ? eur(r.net) : '–'}</td>
      <td className="px-2 py-1.5 text-right font-medium">{r.revenue || r.expenses ? eur(r.owner) : '–'}</td>
      <td className="px-2 py-1.5 text-right text-muted-foreground">{r.manager ? eur(r.manager) : '–'}</td>
    </>
  )
}

/** Месечна картина на парите на собственика: приход, разходи, чисто, негова част и моя дял. */
export function OwnerFinance({ ownerId }: { ownerId: string }) {
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [data, setData] = useState<{ year: number; resp: Resp } | { year: number; error: string } | null>(null)

  useEffect(() => {
    let stale = false
    fetch(`/api/hub/owners/${ownerId}/finance?year=${year}`)
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (stale) return
        setData(r.ok ? { year, resp: d as Resp } : { year, error: (d as { error?: string }).error ?? `Грешка ${r.status}` })
      })
      .catch(() => { if (!stale) setData({ year, error: 'Неуспешно зареждане' }) })
    return () => { stale = true }
  }, [ownerId, year])

  const cur = data && data.year === year ? data : null
  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Пари по месеци</h2>
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="outline" onClick={() => setYear(y => y - 1)} aria-label="Предишна година">←</Button>
          <span className="w-12 text-center text-sm font-medium">{year}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setYear(y => y + 1)} aria-label="Следваща година">→</Button>
        </div>
      </div>
      {!cur && <Skeleton className="h-40 w-full" />}
      {cur && 'error' in cur && <p role="alert" className="text-sm text-red-400">{cur.error}</p>}
      {cur && 'resp' in cur && cur.resp.empty && <p className="text-sm text-muted-foreground">Още няма свързани имоти, затова няма какво да се смята.</p>}
      {cur && 'resp' in cur && !cur.resp.empty && (() => {
        const d = cur.resp
        return (
          <>
            {d.feeMissingCount > 0 && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-300">За {d.feeMissingCount} от имотите няма зададен процент за управление, затова твоят дял там е 0.</p>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-2 py-1.5 font-normal">Месец</th>
                    <th className="px-2 py-1.5 text-right font-normal">Нощи</th>
                    <th className="px-2 py-1.5 text-right font-normal">Приход</th>
                    <th className="px-2 py-1.5 text-right font-normal">Разходи</th>
                    <th className="px-2 py-1.5 text-right font-normal">Чисто</th>
                    <th className="px-2 py-1.5 text-right font-normal">Негова част</th>
                    <th className="px-2 py-1.5 text-right font-normal">Моя дял</th>
                  </tr>
                </thead>
                <tbody>
                  {d.months.map((m, i) => (
                    <tr key={m.month} className="border-b last:border-0"><td className="px-2 py-1.5">{MONTHS[i]}</td><Cells r={m} /></tr>
                  ))}
                  <tr className="border-t-2 font-semibold"><td className="px-2 py-1.5">Година {d.year}</td><Cells r={d.total} /></tr>
                </tbody>
              </table>
            </div>
            {d.properties.length > 1 && (
              <ul className="divide-y text-sm">
                {d.properties.map(p => (
                  <li key={p.propertyId} className="flex flex-wrap justify-between gap-2 py-1.5">
                    <span>{p.name}{p.feePct != null && <span className="text-muted-foreground"> · моят дял {p.feePct} %</span>}</span>
                    <span className="text-muted-foreground">приход {eur(p.revenue)} · негова част <span className="text-foreground">{eur(p.ownerPayout)}</span></span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">Приходът се води към месеца на настаняването; нощите се броят в месеца, в който са. Процентът е по имот и може да се променя в данните на имота.</p>
          </>
        )
      })()}
    </section>
  )
}
