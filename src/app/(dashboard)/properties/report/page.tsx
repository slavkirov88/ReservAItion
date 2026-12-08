'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import type { FinanceSummary, FinanceTotals } from '@/lib/hub/finance'
import { categoryShares, clampPct, kpiSummary, periodPresets, reportWarnings } from '@/lib/hub/report-view'
import { cn } from '@/lib/utils'

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const chip = 'rounded-full border px-3 py-1 text-sm transition-colors'
const chipOn = 'border-primary bg-primary text-primary-foreground'
const chipOff = 'hover:bg-muted'

function Occupancy({ pct }: { pct: number }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${clampPct(pct)}%` }} />
      </div>
      <span className="w-12 text-right font-mono text-xs tabular-nums">{pct.toFixed(1)}%</span>
    </div>
  )
}

type Pct = { feePct: number | null; feeMissing: boolean }
const pctText = (p?: Pct) => (!p ? '' : p.feeMissing ? 'няма' : `${p.feePct}%`)

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-mono text-sm tabular-nums">{children}</dd></div>
}

export default function ReportPage() {
  const year = Number(todayInSofia().slice(0, 4))
  const presets = periodPresets(year)
  const [from, setFrom] = useState(`${year}-01-01`)
  const [to, setTo] = useState(`${year}-12-31`) // включително
  const [data, setData] = useState<FinanceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [allProps, setAllProps] = useState<{ id: string; name: string }[]>([])
  const [picked, setPicked] = useState<string[]>([]) // празно = всички имоти
  const seq = useRef(0)

  const validRange = !!from && !!to && to >= from
  const propsQs = picked.length > 0 ? `&properties=${picked.join(',')}` : ''
  const qs = validRange ? `from=${from}&to=${addDays(to, 1)}${propsQs}` : ''

  useEffect(() => {
    fetch('/api/hub/properties').then(r => r.json())
      .then(d => setAllProps((d.properties ?? []).map((p: { id: string; name: string }) => ({ id: p.id, name: p.name }))))
      .catch(() => toast.error('Неуспешно зареждане на имотите'))
  }, [])

  useEffect(() => {
    if (!validRange) { setLoading(false); return }
    const id = ++seq.current
    setLoading(true); setFailed(false)
    fetch(`/api/hub/report?${qs}`)
      .then(async r => {
        if (id !== seq.current) return
        if (r.ok) setData(await r.json())
        else { setData(null); setFailed(true); toast.error(await errorOf(r)) }
      })
      .catch(() => { if (id === seq.current) { setData(null); setFailed(true); toast.error('Неуспешно зареждане на отчета') } })
      .finally(() => { if (id === seq.current) setLoading(false) })
  }, [qs, validRange])

  const toggle = (id: string) => setPicked(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))
  const allSelected = picked.length === 0 || picked.length === allProps.length

  const kpis = data ? kpiSummary(data.totals) : []
  const warnings = data ? reportWarnings(data.totals) : []
  const shares = data ? categoryShares(data.totals.expensesByCategory) : []

  const th = 'px-2 py-2 font-medium'
  const row = (key: string, name: string, f: FinanceTotals, pct?: Pct, total = false) => (
    <tr key={key} className={cn('border-b', total && 'border-t-2 bg-muted/40 font-semibold')}>
      <td className="px-2 py-2">{name}</td>
      <td className="px-2 py-2 text-right font-mono tabular-nums">{f.nights}</td>
      <td className="px-2 py-2"><Occupancy pct={f.occupancyPct} /></td>
      <td className="px-2 py-2"><Money value={f.revenue} align="right" /></td>
      <td className="px-2 py-2">
        <Money value={f.paid} align="right" />
        <span className={cn('block text-right text-xs', f.remaining > 0 ? 'text-amber-500' : 'text-muted-foreground')}>остава <Money value={f.remaining} className="inline" /></span>
      </td>
      <td className="px-2 py-2"><Money value={f.expensesTotal} align="right" /></td>
      <td className="px-2 py-2"><Money value={f.netRevenue} align="right" /></td>
      <td className={cn('px-2 py-2 text-right font-mono tabular-nums', pct?.feeMissing && 'text-amber-500')}>{pctText(pct)}</td>
      <td className="px-2 py-2"><Money value={f.managementFee} align="right" /></td>
      <td className="px-2 py-2"><Money value={f.ownerPayout} align="right" /></td>
    </tr>
  )

  const card = (key: string, name: string, f: FinanceTotals, pct?: Pct, total = false) => (
    <Card key={key} size="sm" className={cn(total && 'bg-muted/40')}>
      <CardHeader><CardTitle className="flex items-center justify-between gap-2"><span>{name}</span>{pct?.feeMissing && <Badge variant="outline" className="border-amber-500/30 bg-amber-500/15 text-amber-300">няма процент</Badge>}</CardTitle></CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Cell label="Нощувки">{f.nights}</Cell>
          <Cell label="Заетост">{f.occupancyPct.toFixed(1)}%</Cell>
          <Cell label="Приход"><Money value={f.revenue} /></Cell>
          <Cell label="Платено / остава"><Money value={f.paid} /> / <Money value={f.remaining} className={f.remaining > 0 ? 'text-amber-500' : undefined} /></Cell>
          <Cell label="Разходи"><Money value={f.expensesTotal} /></Cell>
          <Cell label="Чист приход"><Money value={f.netRevenue} /></Cell>
          <Cell label="Процент">{pct ? pctText(pct) : '-'}</Cell>
          <Cell label="Твой дял"><Money value={f.managementFee} /></Cell>
          <Cell label="На собственика"><Money value={f.ownerPayout} /></Cell>
        </dl>
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader
        title="Отчет"
        description="Приход, разходи и дял за избрания период."
        actions={validRange ? <a href={`/api/hub/report?${qs}&format=csv`} className={buttonVariants({ size: 'sm' })}>Изтегли Excel</a> : undefined}
      />

      <Card size="sm">
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Период">
              {presets.map(p => (
                <button key={p.key} type="button" aria-pressed={from === p.from && to === p.to} onClick={() => { setFrom(p.from); setTo(p.to) }}
                  className={cn(chip, from === p.from && to === p.to ? chipOn : chipOff)}>{p.label}</button>
              ))}
            </div>
            <div className="space-y-1"><Label htmlFor="rep-from">От</Label><Input id="rep-from" type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-40" /></div>
            <div className="space-y-1"><Label htmlFor="rep-to">До (включително)</Label><Input id="rep-to" type="date" value={to} onChange={e => setTo(e.target.value)} aria-invalid={!!from && !!to && to < from} className="w-40" /></div>
          </div>
          {!!from && !!to && to < from && <p role="alert" className="text-sm text-red-400">Крайната дата е преди началната.</p>}
          {allProps.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Имоти">
              <button type="button" aria-pressed={allSelected} onClick={() => setPicked([])} className={cn(chip, allSelected ? chipOn : chipOff)}>Всички имоти</button>
              {allProps.map(p => {
                const on = picked.includes(p.id)
                return <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.id)} className={cn(chip, on ? chipOn : chipOff)}>{p.name}</button>
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {loading && (
        <div className="space-y-3" aria-busy="true">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}</div>
          <Skeleton className="h-48 w-full" />
        </div>
      )}

      {!loading && failed && <EmptyState title="Отчетът не се зареди" hint="Провери връзката и опитай с друг период." />}

      {!loading && data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {kpis.map(k => (
              <Card key={k.key} size="sm" className={cn(k.key === 'owner' && 'col-span-2 lg:col-span-1')}>
                <CardContent className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">{k.label}</div>
                  <Money value={k.value} className="block text-xl font-semibold sm:text-2xl" />
                  <div className="text-xs text-muted-foreground">{k.caption}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {warnings.length > 0 && (
            <div className="space-y-1">
              {warnings.map(w => (
                <p key={w.kind} className="flex flex-wrap items-center gap-x-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
                  <span>{w.text}</span>
                  <Link href={w.href} className="font-medium underline underline-offset-2">{w.linkLabel}</Link>
                </p>
              ))}
            </div>
          )}

          {data.properties.length === 0 ? (
            <EmptyState title="Още няма имоти" hint="Добави първия си имот, за да виждаш отчет." action={{ label: 'Към имотите', href: '/properties/setup' }} />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-xl ring-1 ring-foreground/10 md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className={th}>Имот</th><th className={cn(th, 'text-right')}>Нощувки</th><th className={cn(th, 'text-right')}>Заетост</th>
                      <th className={cn(th, 'text-right')}>Приход</th><th className={cn(th, 'text-right')}>Платено / Остава</th><th className={cn(th, 'text-right')}>Разходи</th>
                      <th className={cn(th, 'text-right')}>Чист приход</th><th className={cn(th, 'text-right')}>Процент</th><th className={cn(th, 'text-right')}>Твой дял</th><th className={cn(th, 'text-right')}>На собственика</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.properties.map(p => row(p.propertyId, p.name, p, p))}
                    {row('total', 'Общо', data.totals, undefined, true)}
                  </tbody>
                </table>
              </div>
              <div className="space-y-2 md:hidden">
                {data.properties.map(p => card(p.propertyId, p.name, p, p))}
                {card('total', 'Общо', data.totals, undefined, true)}
              </div>
            </>
          )}

          <Card size="sm">
            <CardHeader><CardTitle>Разходи по категория</CardTitle></CardHeader>
            <CardContent>
              {shares.length === 0 ? <p className="text-sm text-muted-foreground">Няма разходи за периода.</p> : (
                <ul className="space-y-3">
                  {shares.map(s => (
                    <li key={s.category} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span>{s.label} <span className="text-xs text-muted-foreground">{s.pct.toFixed(1).replace('.', ',')}%</span></span>
                        <Money value={s.amount} />
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${clampPct(s.pct)}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <p className="text-sm text-muted-foreground">Очаквани от задържани: <Money value={data.totals.expectedRevenue} /></p>
        </>
      )}
    </div>
  )
}
