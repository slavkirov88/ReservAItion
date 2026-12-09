'use client'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { Skeleton } from '@/components/ui/skeleton'
import { ReservationActions } from '@/components/properties/reservations/ReservationActions'
import { errorOf, type ActionContext, type HubProperty } from '@/components/properties/reservations/shared'
import { dmy } from '@/components/properties/setup/shared'
import { todayInSofia } from '@/lib/hub/dates'
import type { PricingSeason } from '@/lib/hub/pricing'
import type { ListRow } from '@/lib/hub/reservation-list'
import { cn } from '@/lib/utils'

const STATUS = [['all', 'Всички'], ['hold', 'Задържани'], ['confirmed', 'Потвърдени'], ['cancelled', 'Отказани']] as const
const PERIOD = [['upcoming', 'Предстоящи'], ['past', 'Минали'], ['all', 'Всички']] as const
const field = 'h-9 rounded-md border bg-background px-2 text-sm'

function Content() {
  const focus = useSearchParams().get('focus')
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [propertyId, setPropertyId] = useState('')
  const [period, setPeriod] = useState('upcoming')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [rows, setRows] = useState<ListRow[] | null>(null)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(200)
  const [properties, setProperties] = useState<HubProperty[]>([])
  const [seasons, setSeasons] = useState<PricingSeason[]>([])
  const [today, setToday] = useState(() => todayInSofia())
  const [version, setVersion] = useState(0)
  const scrolled = useRef<string | null>(null)

  useEffect(() => {
    fetch('/api/hub/properties').then(r => (r.ok ? r.json() : null)).then(d => setProperties((d?.properties ?? []) as HubProperty[])).catch(() => {})
    fetch('/api/hub/seasons').then(r => (r.ok ? r.json() : null)).then(d => {
      setSeasons(((d?.seasons ?? []) as { id: string; name: string; startDate: string; endDate: string }[]).map(s => ({ id: s.id, name: s.name, start: s.startDate, end: s.endDate })))
    }).catch(() => {})
  }, [])

  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 300); return () => clearTimeout(t) }, [q])

  useEffect(() => {
    let stale = false
    const sp = new URLSearchParams({ status, period, order })
    if (propertyId) sp.set('propertyId', propertyId)
    if (search) sp.set('q', search)
    fetch(`/api/hub/reservations/list?${sp}`)
      .then(async r => {
        if (stale) return
        if (!r.ok) { setError(await errorOf(r)); setRows([]); return }
        const d = await r.json()
        setError(''); setRows(d.reservations ?? []); setLimit(d.limit ?? 200); if (d.today) setToday(d.today)
      })
      .catch(() => { if (!stale) { setError('Неуспешно зареждане на резервациите'); setRows([]) } })
    return () => { stale = true }
  }, [status, period, order, propertyId, search, version])

  useEffect(() => {
    if (!focus || !rows || scrolled.current === focus) return
    const el = document.getElementById(`res-${focus}`)
    if (el) { scrolled.current = focus; el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  }, [focus, rows])

  const reload = useCallback(() => setVersion(v => v + 1), [])
  const ctx: ActionContext = useMemo(() => ({ properties, seasons, today }), [properties, seasons, today])
  const loading = rows === null

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader title="Резервации" description="Директни резервации: задържани, потвърдени и отказани." />
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Гост или телефон" aria-label="Търсене по гост или телефон" className={cn(field, 'w-full sm:w-56')} />
        <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Статус" className={field}>
          {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={propertyId} onChange={e => setPropertyId(e.target.value)} aria-label="Имот" className={field}>
          <option value="">Всички имоти</option>
          {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={period} onChange={e => { setPeriod(e.target.value); setOrder(e.target.value === 'past' ? 'desc' : 'asc') }} aria-label="Период" className={field}>
          {PERIOD.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" onClick={() => setOrder(o => (o === 'asc' ? 'desc' : 'asc'))} className={cn(field, 'hover:bg-muted')} aria-label="Сортиране по настаняване">
          Настаняване {order === 'asc' ? '↑' : '↓'}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {loading && (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      )}
      {!loading && rows.length === 0 && !error && (
        <EmptyState title="Няма резервации по тези филтри" hint="Промени филтрите или добави нова резервация." action={{ label: 'Нова резервация', href: '/properties/new' }} />
      )}
      {!loading && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map(r => (
            <li key={r.id} id={`res-${r.id}`}
              className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border p-3 text-sm', r.status === 'cancelled' && 'opacity-60', focus === r.id && 'ring-2 ring-primary')}>
              <div className="min-w-0 flex-1 basis-56 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.guestName}</span>
                  <StatusBadge status={r.status} />
                </div>
                <div className="text-muted-foreground">{r.propertyName}{r.guestPhone ? ` · ${r.guestPhone}` : ''}</div>
                <div>{dmy(r.checkIn)} до {dmy(r.checkOut)} · {r.nights} {r.nights === 1 ? 'нощувка' : 'нощувки'}</div>
              </div>
              <dl className="grid grid-cols-3 gap-x-4 text-right">
                <div><dt className="text-xs text-muted-foreground">Общо</dt><dd>{r.total == null ? <span className="text-amber-500">няма сума</span> : <Money value={r.total} />}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Платено</dt><dd><Money value={r.paid} /></dd></div>
                <div><dt className="text-xs text-muted-foreground">Остава</dt><dd>{r.status === 'cancelled' ? <span className="text-muted-foreground">-</span> : <Money value={r.remaining} className={r.remaining != null && r.remaining > 0 ? 'text-amber-500' : undefined} />}</dd></div>
              </dl>
              <ReservationActions row={r} ctx={ctx} onChanged={reload} />
            </li>
          ))}
        </ul>
      )}
      {!loading && rows.length >= limit && <p className="text-xs text-muted-foreground">Показани са първите {limit}. Стесни филтрите, за да видиш останалите.</p>}
    </div>
  )
}

export default function ReservationsPage() {
  return <Suspense><Content /></Suspense>
}
