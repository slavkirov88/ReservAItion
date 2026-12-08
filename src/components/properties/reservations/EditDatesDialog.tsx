'use client'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DateRangePicker } from '@/components/properties/DateRangePicker'
import { Money } from '@/components/properties/ui/Money'
import { occupiedNights } from '@/lib/hub/date-range'
import { quoteForStay } from '@/lib/hub/reservation-quote'
import type { ListRow } from '@/lib/hub/reservation-list'
import type { OccupancyItem } from '@/lib/hub/types'
import { errorOf, type ActionContext } from './shared'

export function EditDatesDialog({ row, ctx, open, onOpenChange, onDone }: {
  row: ListRow; ctx: ActionContext; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void
}) {
  const [checkIn, setCheckIn] = useState(row.checkIn)
  const [checkOut, setCheckOut] = useState(row.checkOut)
  const [recalc, setRecalc] = useState(false)
  const [total, setTotal] = useState(row.total != null ? row.total.toFixed(2) : '')
  const [occupied, setOccupied] = useState<Set<string>>(() => new Set())
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pickerToday = row.checkIn < ctx.today ? row.checkIn : ctx.today

  useEffect(() => {
    if (!open) return
    setCheckIn(row.checkIn); setCheckOut(row.checkOut); setRecalc(false)
    setTotal(row.total != null ? row.total.toFixed(2) : ''); setError('')
    let stale = false
    setLoading(true)
    fetch(`/api/hub/calendar?from=${pickerToday}&days=120`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (stale) return
        // Собствените нощи на резервацията се броят за свободни
        const items = ((d?.items?.[row.propertyId] ?? []) as OccupancyItem[]).filter(i => !((i.source === 'direct' || i.source === 'hold') && i.refId === row.id))
        setOccupied(occupiedNights(items))
      })
      .catch(() => { if (!stale) setOccupied(new Set()) })
      .finally(() => { if (!stale) setLoading(false) })
    return () => { stale = true }
  }, [open, row, pickerToday])

  const prop = ctx.properties.find(p => p.id === row.propertyId)
  const quote = useMemo(() => {
    if (!prop || !checkIn || !checkOut) return null
    return quoteForStay(prop, ctx.seasons, { checkIn, checkOut, hasPet: row.hasPet, discount: row.discount })
  }, [prop, ctx.seasons, checkIn, checkOut, row.hasPet, row.discount])
  const suggested = quote?.total ?? null
  const diff = suggested != null && row.total != null ? Math.round((suggested - row.total) * 100) / 100 : null
  const datesChanged = checkIn !== row.checkIn || checkOut !== row.checkOut
  const manualTotal = total.trim() === '' ? null : Number(total.replace(',', '.'))
  const totalChanged = !recalc && manualTotal != null && Number.isFinite(manualTotal) && manualTotal !== row.total

  async function save() {
    if (!checkIn || !checkOut || busy) return
    const body: Record<string, unknown> = { checkIn, checkOut }
    if (recalc && suggested != null) body.totalAmount = suggested
    else if (totalChanged) body.totalAmount = manualTotal
    setBusy(true); setError('')
    try {
      const r = await fetch(`/api/hub/reservations/${row.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) { setError(await errorOf(r)); return }
      toast.success('Резервацията е променена')
      onOpenChange(false); onDone()
    } catch { setError('Грешка при връзката') } finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Промени дати</DialogTitle>
          <DialogDescription>{row.guestName}, {row.propertyName}. Нощите на тази резервация се броят за свободни.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <DateRangePicker arrival={checkIn} departure={checkOut} occupied={occupied} today={pickerToday} loading={loading}
            onChange={(a, d) => { setCheckIn(a); setCheckOut(d) }} />
        </div>
        <div className="space-y-2 text-sm">
          {suggested != null && (
            <p className="text-muted-foreground">
              Сума по цените на имота: <Money value={suggested} />
              {diff != null && diff !== 0 && <> ({diff > 0 ? '+' : ''}{diff.toFixed(2).replace('.', ',')} € спрямо текущата)</>}
            </p>
          )}
          {quote && suggested == null && quote.missingNights != null && <p className="text-amber-500">Няма цена за {quote.missingNights} {quote.missingNights === 1 ? 'нощ' : 'нощи'}, въведи сумата ръчно.</p>}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={recalc} disabled={suggested == null} onChange={e => setRecalc(e.target.checked)} />
            Преизчисли сумата
          </label>
          <label className="block">Обща сума (€)
            <input type="number" min={0} step="0.01" disabled={recalc} value={recalc && suggested != null ? suggested.toFixed(2) : total}
              onChange={e => setTotal(e.target.value)} className="w-full rounded border bg-background p-1" />
          </label>
          <p className="text-xs text-muted-foreground">Ако не преизчислиш, сумата остава каквато е.</p>
          {error && <p role="alert" className="text-red-400">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отказ</Button>
          <Button onClick={save} disabled={busy || !checkIn || !checkOut || (!datesChanged && !totalChanged && !recalc)}>{busy ? 'Записвам...' : 'Запази'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
