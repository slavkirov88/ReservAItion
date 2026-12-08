'use client'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Money } from '@/components/properties/ui/Money'
import { quoteForStay } from '@/lib/hub/reservation-quote'
import type { ListRow } from '@/lib/hub/reservation-list'
import { errorOf, type ActionContext } from './shared'

export function MoveDialog({ row, ctx, open, onOpenChange, onDone }: {
  row: ListRow; ctx: ActionContext; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void
}) {
  const [freeIds, setFreeIds] = useState<string[] | null>(null)
  const [target, setTarget] = useState('')
  const [recalc, setRecalc] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setTarget(''); setRecalc(false); setError(''); setFreeIds(null)
    let stale = false
    fetch(`/api/hub/availability?from=${row.checkIn}&to=${row.checkOut}`)
      .then(async r => {
        if (stale) return
        if (!r.ok) { setError(await errorOf(r)); setFreeIds([]); return }
        const d = await r.json()
        setFreeIds(((d.free ?? []) as { propertyId: string }[]).map(f => f.propertyId))
      })
      .catch(() => { if (!stale) { setError('Грешка при връзката'); setFreeIds([]) } })
    return () => { stale = true }
  }, [open, row.checkIn, row.checkOut])

  const options = useMemo(() => ctx.properties.filter(p =>
    p.id !== row.propertyId && (freeIds ?? []).includes(p.id) && !(row.hasPet && p.petsAllowed !== true)), [ctx.properties, freeIds, row.propertyId, row.hasPet])
  const targetProp = options.find(p => p.id === target)
  const suggested = targetProp ? quoteForStay(targetProp, ctx.seasons, { checkIn: row.checkIn, checkOut: row.checkOut, hasPet: row.hasPet, discount: row.discount }).total : null
  const diff = suggested != null && row.total != null ? Math.round((suggested - row.total) * 100) / 100 : null

  async function save() {
    if (!target || busy) return
    const body: Record<string, unknown> = { propertyId: target }
    if (recalc && suggested != null) body.totalAmount = suggested
    setBusy(true); setError('')
    try {
      const r = await fetch(`/api/hub/reservations/${row.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) { setError(await errorOf(r)); return }
      toast.success('Резервацията е преместена')
      onOpenChange(false); onDone()
    } catch { setError('Грешка при връзката') } finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Премести в друг имот</DialogTitle>
          <DialogDescription>{row.guestName}, същите дати: {row.checkIn.slice(8)}.{row.checkIn.slice(5, 7)} до {row.checkOut.slice(8)}.{row.checkOut.slice(5, 7)}. Показани са само свободните имоти.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          {freeIds == null && <p className="text-muted-foreground">Търся свободни имоти...</p>}
          {freeIds != null && options.length === 0 && !error && <p className="text-amber-500">Няма свободен имот за тези дати.</p>}
          {options.length > 0 && (
            <label className="block">Нов имот
              <select value={target} onChange={e => setTarget(e.target.value)} className="w-full rounded border bg-background p-2">
                <option value="" disabled>избери</option>
                {options.map(p => <option key={p.id} value={p.id}>{p.name}{p.city ? `, ${p.city}` : ''}</option>)}
              </select>
            </label>
          )}
          {targetProp && suggested != null && (
            <p className="text-muted-foreground">Сума по цените на имота: <Money value={suggested} />
              {diff != null && diff !== 0 && <> ({diff > 0 ? '+' : ''}{diff.toFixed(2).replace('.', ',')} € спрямо текущата)</>}</p>
          )}
          {targetProp && suggested == null && <p className="text-amber-500">Няма цена за този имот за тези дати.</p>}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={recalc} disabled={suggested == null} onChange={e => setRecalc(e.target.checked)} />
            Преизчисли сумата
          </label>
          <p className="text-xs text-muted-foreground">Ако не преизчислиш, сумата остава каквато е.</p>
          {error && <p role="alert" className="text-red-400">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отказ</Button>
          <Button onClick={save} disabled={busy || !target}>{busy ? 'Местя...' : 'Премести'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
