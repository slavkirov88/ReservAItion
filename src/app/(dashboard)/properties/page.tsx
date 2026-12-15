'use client'
import { timeInSofia } from '@/lib/hub/dates'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { AvailabilitySearch } from '@/components/properties/AvailabilitySearch'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AttentionItem, TodayRow } from '@/lib/hub/today'

type Data = { today: string; propertyCount: number; attention: AttentionItem[]; arrivals: TodayRow[]; departures: TodayRow[]; cleaning: TodayRow[] }

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

function Attention({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) return <EmptyState title="Всичко е наред" hint="Няма задържания, липсващи суми или проблеми със синхронизацията." />
  return (
    <ul className="space-y-2">
      {items.map(it => (
        <li key={it.id} className="flex flex-col gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <StatusBadge status={it.status} className="mt-0.5" />
            <p className="min-w-0 text-sm">{it.text}</p>
          </div>
          <Link href={it.href} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0 self-start sm:self-auto')}>{it.actionLabel}</Link>
        </li>
      ))}
    </ul>
  )
}

function DayList({ title, rows, empty, showTime }: { title: string; rows: TodayRow[]; empty: string; showTime?: boolean }) {
  return (
    <Card size="sm">
      <CardHeader><CardTitle>{title} <span className="font-normal text-muted-foreground">({rows.length})</span></CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : (
          <ul className="divide-y">
            {rows.map(r => (
              <li key={r.id} className="flex items-start justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-medium">{r.propertyName}</p>
                  <p className="text-muted-foreground">{showTime && r.time ? `${r.time} · ` : ''}{r.who}{r.note ? ` · ${r.note}` : ''}</p>
                </div>
                {!showTime && <StatusBadge status={r.status} className="shrink-0" />}
                {r.cleanedAt && <span className="shrink-0 rounded-md bg-green-600/20 px-2 py-0.5 text-xs font-medium text-green-400">Изчистено {timeInSofia(r.cleanedAt)}</span>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Зареждане">
      <Skeleton className="h-8 w-48" />
      <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-32 w-full" />)}</div>
    </div>
  )
}

export default function TodayPage() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch('/api/hub/today')
      .then(async r => {
        if (cancelled) return
        if (r.ok) { setData(await r.json()); setError('') } else setError(await errorOf(r))
      })
      .catch(() => { if (!cancelled) setError('Неуспешно зареждане на данните за днес') })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="space-y-6">
      <PropertiesNav />
      <PageHeader title="Днес" description={data ? dmy(data.today) : undefined} />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Свободни имоти</h2>
        <AvailabilitySearch />
      </section>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      {!data && !error && <LoadingState />}
      {data && data.propertyCount === 0 && (
        <EmptyState title="Още няма имоти" hint="Добави първия си имот, за да виждаш пристигания и почиствания." action={{ label: 'Имоти и линкове', href: '/properties/setup' }} />
      )}
      {data && data.propertyCount > 0 && (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Какво иска вниманието ти</h2>
            <Attention items={data.attention} />
          </section>
          <div className="grid gap-4 md:grid-cols-3">
            <DayList title="Пристигат днес" rows={data.arrivals} empty="Няма пристигания днес." />
            <DayList title="Заминават днес" rows={data.departures} empty="Няма заминавания днес." />
            <DayList title="Чистене днес" rows={data.cleaning} empty="Няма чистене днес." showTime />
          </div>
        </>
      )}
    </div>
  )
}
