'use client'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ReservationActions } from '@/components/properties/reservations/ReservationActions'
import { EstiPanel } from '@/components/properties/reservations/EstiPanel'
import { MidstayPanel } from '@/components/properties/reservations/MidstayPanel'
import { errorOf, type ActionContext } from '@/components/properties/reservations/shared'
import { Money } from '@/components/properties/ui/Money'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { formatBg } from '@/lib/hub/date-range'
import type { ListRow } from '@/lib/hub/reservation-list'
import type { OccupancyItem } from '@/lib/hub/types'

export type CalendarSelection = { propertyId: string; propertyName: string; item: OccupancyItem }

function ExternalForm({ item, onSaved }: { item: OccupancyItem; onSaved: () => void }) {
  const [cot, setCot] = useState(false)
  const [busy, setBusy] = useState(false)

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const f = new FormData(e.currentTarget)
    // Сумите се пращат само ако са попълнени, за да не изтрием вече въведена сума.
    const amounts: { totalAmount?: number; paidAmount?: number } = {}
    if (f.get('total')) amounts.totalAmount = Number(f.get('total'))
    if (f.get('paid')) amounts.paidAmount = Number(f.get('paid'))
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/external-blocks/${item.refId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...amounts,
          adults: Number(f.get('adults')), children: Number(f.get('children') || 0), cot,
          extraTowels: Number(f.get('towels') || 0), extraSheets: Number(f.get('sheets') || 0), note: String(f.get('note') || ''),
        }),
      })
      if (r.ok) { toast.success('Запазено'); onSaved() } else toast.error(await errorOf(r))
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  return (
    <form onSubmit={save} className="grid grid-cols-2 gap-3">
      <p className="col-span-2 text-sm text-muted-foreground">Добави гостите, за да знае чистачката какво да приготви.</p>
      <div className="space-y-1.5"><Label htmlFor="cs-adults">Възрастни</Label><Input id="cs-adults" name="adults" type="number" inputMode="numeric" min={1} max={30} required /></div>
      <div className="space-y-1.5"><Label htmlFor="cs-children">Деца</Label><Input id="cs-children" name="children" type="number" inputMode="numeric" min={0} defaultValue={0} /></div>
      <div className="space-y-1.5"><Label htmlFor="cs-towels">Допълнителни кърпи</Label><Input id="cs-towels" name="towels" type="number" inputMode="numeric" min={0} defaultValue={0} /></div>
      <div className="space-y-1.5"><Label htmlFor="cs-sheets">Допълнителни чаршафи</Label><Input id="cs-sheets" name="sheets" type="number" inputMode="numeric" min={0} defaultValue={0} /></div>
      <div className="col-span-2 flex items-center gap-3"><Switch id="cs-cot" checked={cot} onCheckedChange={setCot} /><Label htmlFor="cs-cot">Кошара</Label></div>
      <div className="space-y-1.5"><Label htmlFor="cs-total">Обща сума (€)</Label><Input id="cs-total" name="total" type="number" inputMode="decimal" min={0} step="0.01" placeholder="въведи сума" /></div>
      <div className="space-y-1.5"><Label htmlFor="cs-paid">Платено (€)</Label><Input id="cs-paid" name="paid" type="number" inputMode="decimal" min={0} step="0.01" placeholder="въведи сума" /></div>
      <div className="col-span-2 space-y-1.5"><Label htmlFor="cs-note">Бележка</Label><Input id="cs-note" name="note" maxLength={500} /></div>
      <Button type="submit" disabled={busy} className="col-span-2">{busy ? 'Запазвам...' : 'Запази гостите'}</Button>
    </form>
  )
}

function DirectDetails({ sel, ctx, onChanged }: { sel: CalendarSelection; ctx: ActionContext; onChanged: () => void }) {
  const [row, setRow] = useState<ListRow | null | undefined>(undefined)
  const { item, propertyId } = sel

  useEffect(() => {
    let stale = false
    setRow(undefined)
    const period = item.end < ctx.today ? 'past' : 'upcoming'
    fetch(`/api/hub/reservations/list?status=all&period=${period}&propertyId=${propertyId}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!stale) setRow(((d?.reservations ?? []) as ListRow[]).find(x => x.id === item.refId) ?? null) })
      .catch(() => { if (!stale) setRow(null) })
    return () => { stale = true }
  }, [item.refId, item.end, propertyId, ctx.today])

  if (row === undefined) return <div className="space-y-2" aria-busy="true"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-16 w-full" /></div>
  if (row === null) return <p className="text-sm text-muted-foreground">Подробностите не се заредиха. Отвори резервацията от „Резервации“.</p>
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-lg font-medium">{row.guestName}</p>
        {row.guestPhone && <a href={`tel:${row.guestPhone}`} className="text-sm text-muted-foreground underline-offset-2 hover:underline">{row.guestPhone}</a>}
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-lg border p-3 text-sm">
        <div><dt className="text-xs text-muted-foreground">Обща сума</dt><dd><Money value={row.total} /></dd></div>
        <div><dt className="text-xs text-muted-foreground">Платено</dt><dd><Money value={row.paid} /></dd></div>
        <div><dt className="text-xs text-muted-foreground">Остава</dt><dd><Money value={row.remaining} className="font-medium" /></dd></div>
      </dl>
      <EstiPanel kind="reservation" id={row.id} />
      <MidstayPanel id={row.id} />
      <ReservationActions row={row} ctx={ctx} onChanged={onChanged} />
    </div>
  )
}

export function CalendarSheet({ sel, ctx, onClose, onChanged }: {
  sel: CalendarSelection | null; ctx: ActionContext; onClose: () => void; onChanged: () => void
}) {
  const item = sel?.item
  const external = item?.source === 'booking' || item?.source === 'airbnb'
  const direct = item?.source === 'direct' || item?.source === 'hold'
  return (
    <Sheet open={sel !== null} onOpenChange={o => { if (!o) onClose() }}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        {sel && item && (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">{sel.propertyName} <StatusBadge status={item.source} /></SheetTitle>
              <SheetDescription>{formatBg(item.start)} до {formatBg(item.end)}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-4">
              {direct && <DirectDetails key={item.refId} sel={sel} ctx={ctx} onChanged={() => { onChanged(); onClose() }} />}
              {external && (
                <div className="space-y-4">
                  <EstiPanel key={`esti-${item.refId}`} kind="block" id={item.refId} />
                  <ExternalForm key={item.refId} item={item} onSaved={() => { onChanged(); onClose() }} />
                </div>
              )}
              {!direct && !external && <p className="text-sm text-muted-foreground">Ръчно затворена дата.</p>}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
