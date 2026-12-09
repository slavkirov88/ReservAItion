'use client'
import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { buttonVariants, Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { bookingSyncHint, type BookingSyncKind } from '@/lib/hub/booking-sync'
import { formatBg } from '@/lib/hub/date-range'
import { cn } from '@/lib/utils'

const STEPS = [
  'Отвори Booking → Calendar → Calendar connection на този имот.',
  'Натисни „Refresh connection“.',
  'Готово. Промяната се прилага веднага.',
]

/** Напомняне как да ускориш Booking: iCal се дърпа бавно, а „Refresh connection“ прилага промяната веднага. */
export function BookingRefreshCard({ kind, propertyName, checkIn, checkOut, at, onDone, className }: {
  kind: BookingSyncKind; propertyName: string; checkIn: string; checkOut: string; at: Date | string
  onDone?: () => void; className?: string
}) {
  const [hidden, setHidden] = useState(false)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])
  if (hidden) return null
  const hint = bookingSyncHint({ kind, at, now })
  const what = kind === 'created' ? 'Заети дати' : 'Освободени дати'
  return (
    <Card size="sm" className={cn('w-full max-w-xl', className)}>
      <CardHeader><CardTitle>Ускори в Booking</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm"><span className="font-medium">{propertyName}</span>
          <span className="text-muted-foreground"> · {what}: {formatBg(checkIn)} до {formatBg(checkOut)}</span></p>
        <p className="text-sm text-muted-foreground">{hint.label}{hint.pending ? ` (остават ~${hint.minutesLeft} мин)` : ''}</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {STEPS.map(s => <li key={s}>{s}</li>)}
        </ol>
        <div className="flex flex-wrap gap-2">
          <a href="https://admin.booking.com" target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Отвори Booking <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <Button size="sm" onClick={() => { setHidden(true); onDone?.() }}>Готово</Button>
        </div>
      </CardContent>
    </Card>
  )
}
