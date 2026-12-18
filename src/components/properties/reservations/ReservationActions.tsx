'use client'
import { useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { BookingRefreshCard } from '@/components/properties/BookingRefreshCard'
import { ConfirmDialog } from '@/components/properties/setup/ConfirmDialog'
import { copyText, fetchGuestLink } from '@/components/properties/setup/shared'
import { appendGuestLink, buildGuestMessage } from '@/lib/hub/guest-message'
import type { ListRow } from '@/lib/hub/reservation-list'
import { AddPaymentDialog } from './AddPaymentDialog'
import { EditReservationDialog } from './EditReservationDialog'
import { EditDatesDialog } from './EditDatesDialog'
import { MoveDialog } from './MoveDialog'
import { errorOf, type ActionContext } from './shared'

export function ReservationActions({ row, ctx, onChanged }: { row: ListRow; ctx: ActionContext; onChanged: () => void }) {
  const [cancelOpen, setCancelOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [fullOpen, setFullOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const active = row.status === 'hold' || row.status === 'confirmed'
  const isHold = row.status === 'hold'

  async function post(action: 'paid' | 'cancel', ok: string) {
    if (busy) return
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/reservations/${row.id}/${action}`, { method: 'POST' })
      if (r.ok) {
        toast.success(ok)
        if (action === 'cancel') {
          // Тостът живее извън реда, който изчезва от списъка след отказа
          toast.custom(id => (
            <BookingRefreshCard kind="cancelled" propertyName={row.propertyName} checkIn={row.checkIn} checkOut={row.checkOut} at={new Date()} onDone={() => toast.dismiss(id)} />
          ), { duration: Infinity })
        }
      } else toast.error(await errorOf(r))
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false); onChanged() }
  }

  /** Част от група: общо съобщение и общ линк за всички апартаменти (един платец). */
  async function groupCopy(): Promise<{ message: string; link: string } | null> {
    if (!row.groupId) return null
    try {
      const r = await fetch(`/api/hub/reservations/${row.id}/group-message`)
      if (!r.ok) return null
      const d = await r.json() as { group?: boolean; message?: string; link?: string }
      return d.group && d.message && d.link ? { message: d.message, link: d.link } : null
    } catch { return null }
  }

  async function copy() {
    const g = await groupCopy()
    if (g) {
      if (await copyText(appendGuestLink(g.message, g.link))) toast.success('Общото съобщение за групата е копирано'); else toast.error('Не успях да копирам')
      return
    }
    const text = buildGuestMessage({
      guestName: row.guestName, propertyName: row.propertyName, city: row.city,
      checkIn: row.checkIn, checkOut: row.checkOut, total: row.total, paid: row.paid, deposit: row.status === 'hold' ? row.depositAmount : null, status: row.status,
    })
    const link = await fetchGuestLink(row.id)
    if (await copyText(appendGuestLink(text, link))) toast.success(link ? 'Съобщението с линк за госта е копирано' : 'Съобщението е копирано (без линк за госта)'); else toast.error('Не успях да копирам')
  }

  async function copyLink() {
    const g = await groupCopy()
    if (g) {
      if (await copyText(g.link)) toast.success('Общият линк за групата е копиран'); else toast.error('Не успях да копирам')
      return
    }
    const link = await fetchGuestLink(row.id)
    if (link && await copyText(link)) toast.success('Линкът за госта е копиран'); else toast.error('Не успях да създам линк')
  }

  if (!active) return null
  return (
    <div className="flex items-center gap-1">
      {isHold
        ? <Button size="sm" disabled={busy} onClick={() => post('paid', 'Отбелязано като платено')}>Платено</Button>
        : <Button size="sm" variant="outline" onClick={copy}>Копирай съобщение за госта</Button>}
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Още действия" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
          <MoreHorizontal className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isHold && <DropdownMenuItem onClick={() => post('paid', 'Отбелязано като платено')}>Платено</DropdownMenuItem>}
          <DropdownMenuItem onClick={copy}>Копирай съобщение за госта</DropdownMenuItem>
          <DropdownMenuItem onClick={copyLink}>Копирай само линка</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPayOpen(true)}>Добави плащане</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setFullOpen(true)}>Редактирай</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setEditOpen(true)}>Промени дати</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setMoveOpen(true)}>Премести в друг имот</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-red-400 focus:text-red-400" onClick={() => setCancelOpen(true)}>Откажи</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog open={cancelOpen} onOpenChange={setCancelOpen} title="Да откажа ли резервацията?"
        description={`${row.guestName}, ${row.propertyName}. Датите се освобождават и отпадат от календарите на Booking и Airbnb.`}
        confirmLabel="Откажи резервацията" onConfirm={() => post('cancel', 'Резервацията е отказана')} />
      {editOpen && <EditDatesDialog row={row} ctx={ctx} open={editOpen} onOpenChange={setEditOpen} onDone={onChanged} />}
      {payOpen && <AddPaymentDialog row={row} open={payOpen} onOpenChange={setPayOpen} onDone={onChanged} />}
      {fullOpen && <EditReservationDialog row={row} open={fullOpen} onOpenChange={setFullOpen} onDone={onChanged} />}
      {moveOpen && <MoveDialog row={row} ctx={ctx} open={moveOpen} onOpenChange={setMoveOpen} onDone={onChanged} />}
    </div>
  )
}
