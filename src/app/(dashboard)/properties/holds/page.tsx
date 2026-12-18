'use client'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { ConfirmDialog } from '@/components/properties/setup/ConfirmDialog'
import { copyText, fetchGuestLink } from '@/components/properties/setup/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { appendGuestLink, buildGuestMessage } from '@/lib/hub/guest-message'
import { holdCountdown, type CountdownTone } from '@/lib/hub/hold-countdown'
import { remainingAmount } from '@/lib/hub/booking-summary'
import { nightsBetween } from '@/lib/hub/dates'
import { formatBg } from '@/lib/hub/date-range'
import { cn } from '@/lib/utils'

type Hold = {
  id: string
  guest_name: string
  guest_phone: string
  check_in_date: string
  check_out_date: string | null
  hold_expires_at: string
  deposit_amount: number | null
  total_amount?: number | string | null
  paid_amount?: number | string | null
  propertyName: string
}

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const TONE: Record<CountdownTone, string> = {
  ok: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
  urgent: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  expired: 'bg-red-500/15 text-red-300 border-red-500/30',
}

const day = (s: string | null) => String(s ?? '').slice(0, 10)
const numOrNull = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export default function HoldsPage() {
  const [holds, setHolds] = useState<Hold[] | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [version, setVersion] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [releasing, setReleasing] = useState<Hold | null>(null)

  useEffect(() => {
    let cancelled = false
    function load() {
      fetch('/api/hub/holds')
        .then(async r => {
          if (cancelled) return
          if (r.ok) { setHolds((await r.json()).holds ?? []); setNow(Date.now()); setError('') } else { setError(await errorOf(r)); setHolds(h => h ?? []) }
        })
        .catch(() => { if (!cancelled) { setError('Неуспешно зареждане на задържаните'); setHolds(h => h ?? []) } })
    }
    load()
    const t = setInterval(load, 60_000)
    return () => { cancelled = true; clearInterval(t) }
  }, [version])

  async function act(id: string, action: 'paid' | 'release') {
    if (busyId) return
    setBusyId(id)
    try {
      const r = await fetch(`/api/hub/reservations/${id}/${action}`, { method: 'POST' })
      if (r.ok) toast.success(action === 'paid' ? 'Отбелязано като платено' : 'Датите са освободени'); else toast.error(await errorOf(r))
    } catch {
      toast.error('Грешка при връзката')
    } finally {
      setBusyId(null)
      setVersion(v => v + 1)
    }
  }

  async function copy(h: Hold) {
    const text = buildGuestMessage({
      guestName: h.guest_name, propertyName: h.propertyName, city: null,
      checkIn: day(h.check_in_date), checkOut: day(h.check_out_date) || day(h.check_in_date),
      total: numOrNull(h.total_amount), paid: numOrNull(h.paid_amount) ?? 0, deposit: numOrNull(h.deposit_amount), status: 'hold',
    })
    const link = await fetchGuestLink(h.id)
    if (await copyText(appendGuestLink(text, link))) toast.success(link ? 'Съобщението с линк за госта е копирано' : 'Съобщението е копирано (без линк за госта)'); else toast.error('Не успях да копирам')
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader title="Задържани" description="Резервации, които чакат капаро. След изтичане на срока датите се освобождават." />
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {holds === null && (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map(i => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
      )}
      {holds !== null && holds.length === 0 && !error && (
        <EmptyState title="Няма задържани резервации" hint="Нова резервация в режим „Запитване“ се появява тук за 48 часа." action={{ label: 'Нова резервация', href: '/properties/new' }} />
      )}
      {holds?.map(h => {
        const cd = holdCountdown(h.hold_expires_at, new Date(now))
        const total = numOrNull(h.total_amount)
        const paid = numOrNull(h.paid_amount) ?? 0
        const checkIn = day(h.check_in_date)
        const checkOut = day(h.check_out_date) || checkIn
        const nights = checkOut > checkIn ? nightsBetween(checkIn, checkOut) : 0
        return (
          <Card key={h.id} size="sm">
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{h.guest_name} <span className="font-normal text-muted-foreground">· {h.guest_phone}</span></p>
                  <p className="text-sm text-muted-foreground">{h.propertyName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status="hold" />
                  <Badge variant="outline" className={cn(TONE[cd.tone])}>{cd.label}</Badge>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                <span>{formatBg(checkIn)} до {formatBg(checkOut)}{nights > 0 ? ` · ${nights} ${nights === 1 ? 'нощ' : 'нощи'}` : ''}</span>
                {h.deposit_amount != null && <span className="text-muted-foreground">Капаро <Money value={Number(h.deposit_amount)} /></span>}
                {total != null && (
                  <span className="text-muted-foreground">Сума <Money value={total} className="text-foreground" /> · платено <Money value={paid} /> · остава <Money value={remainingAmount(total, paid)} className="text-foreground" /></span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busyId === h.id} onClick={() => act(h.id, 'paid')}>Платено</Button>
                <Button size="sm" variant="outline" onClick={() => copy(h)}>Копирай съобщение за госта</Button>
                <Button size="sm" variant="outline" disabled={busyId === h.id} onClick={() => setReleasing(h)}>Освободи</Button>
              </div>
            </CardContent>
          </Card>
        )
      })}
      <ConfirmDialog open={releasing !== null} onOpenChange={o => { if (!o) setReleasing(null) }}
        title="Да освободя ли датите?"
        description={releasing ? `${releasing.guest_name}, ${releasing.propertyName}. Резервацията ще бъде освободена.` : ''}
        confirmLabel="Освободи" onConfirm={() => { if (releasing) act(releasing.id, 'release') }} />
    </div>
  )
}
