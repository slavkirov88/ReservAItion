'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Money } from '@/components/properties/ui/Money'
import type { ListRow } from '@/lib/hub/reservation-list'
import { errorOf } from './shared'

const round = (n: number) => Math.round(n * 100) / 100

/** Частично плащане: сумата се добавя към вече платеното. */
export function AddPaymentDialog({ row, open, onOpenChange, onDone }: {
  row: ListRow; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void
}) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const add = Number(amount.replace(',', '.'))
  const valid = amount.trim() !== '' && Number.isFinite(add) && add > 0
  const newPaid = valid ? round(row.paid + add) : row.paid
  const left = row.total != null ? round(row.total - newPaid) : null
  const depositCovered = row.status === 'hold' && row.depositAmount != null && row.depositAmount > 0 && newPaid >= row.depositAmount

  async function save() {
    if (!valid || busy) return
    setBusy(true); setError('')
    try {
      const r = await fetch(`/api/hub/reservations/${row.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paidAmount: newPaid }) })
      if (!r.ok) { setError(await errorOf(r)); return }
      toast.success('Плащането е добавено')
      onOpenChange(false); onDone()
    } catch { setError('Грешка при връзката') } finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Добави плащане</DialogTitle>
          <DialogDescription>{row.guestName}, {row.propertyName}. Платено досега: <Money value={row.paid} />{row.depositAmount != null && <>, капаро: <Money value={row.depositAmount} /></>}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <label className="block">Получена сума (€)
            <input type="number" min={0} step="0.01" autoFocus value={amount} onChange={e => setAmount(e.target.value)} className="w-full rounded border bg-background p-1" />
          </label>
          {valid && <p className="text-muted-foreground">Ще бъде платено <Money value={newPaid} />{left != null && <>, остава <Money value={Math.max(0, left)} /></>}.</p>}
          {valid && row.total != null && left != null && left < 0 && <p className="text-red-400">Това е повече от общата сума.</p>}
          {depositCovered && <p className="text-emerald-400">Капарото е покрито. Натисни „Платено“, за да потвърдиш резервацията.</p>}
          {error && <p role="alert" className="text-red-400">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отказ</Button>
          <Button onClick={save} disabled={busy || !valid || (left != null && left < 0)}>{busy ? 'Записвам...' : 'Добави'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
