'use client'
import { use, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Phone } from 'lucide-react'
import { Money } from '@/components/properties/ui/Money'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { Skeleton } from '@/components/ui/skeleton'
import { ReservationActions } from '@/components/properties/reservations/ReservationActions'
import { EstiPanel } from '@/components/properties/reservations/EstiPanel'
import { MidstayPanel } from '@/components/properties/reservations/MidstayPanel'
import { errorOf, type ActionContext, type HubProperty } from '@/components/properties/reservations/shared'
import { dmy } from '@/components/properties/setup/shared'
import { todayInSofia } from '@/lib/hub/dates'
import type { PricingSeason } from '@/lib/hub/pricing'
import type { ListRow } from '@/lib/hub/reservation-list'

const fmtExpiry = new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Една резервация, отворена от бутона в Телеграм: потвърждаване, промени и отказ от телефона. */
export default function ReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [row, setRow] = useState<ListRow | null>(null)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [properties, setProperties] = useState<HubProperty[]>([])
  const [seasons, setSeasons] = useState<PricingSeason[]>([])
  const [today, setToday] = useState(() => todayInSofia())
  const [version, setVersion] = useState(0)

  useEffect(() => {
    fetch('/api/hub/properties').then(r => (r.ok ? r.json() : null)).then(d => setProperties((d?.properties ?? []) as HubProperty[])).catch(() => {})
    fetch('/api/hub/seasons').then(r => (r.ok ? r.json() : null)).then(d => {
      setSeasons(((d?.seasons ?? []) as { id: string; name: string; startDate: string; endDate: string }[]).map(s => ({ id: s.id, name: s.name, start: s.startDate, end: s.endDate })))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    let stale = false
    fetch(`/api/hub/reservations/${id}`)
      .then(async r => {
        if (stale) return
        if (!r.ok) { setError(await errorOf(r)); setRow(null); return }
        const d = await r.json()
        setError(''); setRow(d.reservation ?? null); if (d.today) setToday(d.today)
      })
      .catch(() => { if (!stale) setError('Неуспешно зареждане на резервацията') })
      .finally(() => { if (!stale) setLoaded(true) })
    return () => { stale = true }
  }, [id, version])

  const reload = useCallback(() => setVersion(v => v + 1), [])
  const ctx: ActionContext = useMemo(() => ({ properties, seasons, today }), [properties, seasons, today])

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href={`/properties/reservations?focus=${id}`} className="text-sm text-muted-foreground hover:text-foreground">← Всички резервации</Link>

      {!loaded && <Skeleton className="h-56 w-full" />}
      {loaded && error && <p role="alert" className="rounded-xl border p-4 text-sm text-red-400">{error}</p>}

      {row && (
        <section className="space-y-4 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{row.guestName || 'Гост'}</h1>
            <StatusBadge status={row.status} />
          </div>
          <div className="space-y-1 text-sm">
            <div className="text-muted-foreground">{row.propertyName}{row.city ? `, ${row.city}` : ''}</div>
            <div className="text-base">{dmy(row.checkIn)} до {dmy(row.checkOut)} · {row.nights} {row.nights === 1 ? 'нощувка' : 'нощувки'}</div>
            {row.status === 'hold' && row.holdExpiresAt && <div className="text-amber-500">Задържането изтича {fmtExpiry.format(new Date(row.holdExpiresAt))}</div>}
            {row.hasPet && <div className="text-muted-foreground">С домашен любимец</div>}
          </div>
          {row.guestId && <Link href={`/properties/guests/${row.guestId}`} className="inline-block text-sm text-primary underline">Досие на госта</Link>}
          {row.guestPhone && (
            <a href={`tel:${row.guestPhone.replace(/[^\d+]/g, '')}`} className="inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm hover:bg-muted">
              <Phone className="h-4 w-4" /> {row.guestPhone}
            </a>
          )}
          <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3 text-center text-sm">
            <div><dt className="text-xs text-muted-foreground">Общо</dt><dd>{row.total == null ? <span className="text-amber-500">няма сума</span> : <Money value={row.total} />}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Платено</dt><dd><Money value={row.paid} /></dd></div>
            <div><dt className="text-xs text-muted-foreground">Остава</dt><dd>{row.status === 'cancelled' ? <span className="text-muted-foreground">-</span> : <Money value={row.remaining} className={row.remaining != null && row.remaining > 0 ? 'text-amber-500' : undefined} />}</dd></div>
          </dl>
          {row.status === 'cancelled'
            ? <p className="text-sm text-muted-foreground">Резервацията е отказана.</p>
            : (
              <div className="space-y-1">
                <ReservationActions row={row} ctx={ctx} onChanged={reload} />
                <p className="text-xs text-muted-foreground">Промени дати, премести или откажи от менюто с трите точки.</p>
              </div>
            )}
        </section>
      )}

      {row && row.status !== 'cancelled' && <EstiPanel kind="reservation" id={row.id} />}
      {row && row.status === 'confirmed' && <MidstayPanel id={row.id} />}
    </div>
  )
}
