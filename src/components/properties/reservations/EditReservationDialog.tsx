'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { ListRow } from '@/lib/hub/reservation-list'
import { errorOf } from './shared'

const money = (v: number | null) => (v == null ? '' : String(v))
const toNum = (s: string): number | null => {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

/** Редакция на всичко по резервацията освен датите и имота (те имат свои диалози). */
export function EditReservationDialog({ row, open, onOpenChange, onDone }: {
  row: ListRow; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void
}) {
  const [name, setName] = useState(row.guestName)
  const [phone, setPhone] = useState(row.guestPhone)
  const [adults, setAdults] = useState(String(row.adults))
  const [children, setChildren] = useState(String(row.children))
  const [total, setTotal] = useState(money(row.total))
  const [paid, setPaid] = useState(money(row.paid))
  const [deposit, setDeposit] = useState(money(row.groupId ? row.groupDeposit : row.depositAmount))
  const [discount, setDiscount] = useState(money(row.discount))
  const [cot, setCot] = useState(row.cot)
  const [pet, setPet] = useState(row.hasPet)
  const [towels, setTowels] = useState(String(row.extraTowels))
  const [sheets, setSheets] = useState(String(row.extraSheets))
  const [note, setNote] = useState(row.cleanerNote)
  const [holdUntil, setHoldUntil] = useState(row.holdExpiresAt ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' }).format(new Date(row.holdExpiresAt)) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (busy) return
    const t = toNum(total), p = toNum(paid), d = toNum(deposit), disc = toNum(discount)
    const a = Number(adults), c = Number(children), tw = Number(towels), sh = Number(sheets)
    if ([t, p, d, disc].some(v => v != null && Number.isNaN(v))) { setError('Невалидна сума'); return }
    if (![a, c, tw, sh].every(Number.isInteger)) { setError('Броевете трябва да са цели числа'); return }
    if (!name.trim()) { setError('Въведи име на госта'); return }
    const body: Record<string, unknown> = {
      guestName: name.trim(), guestPhone: phone.trim(), adults: a, children: c, cot, hasPet: pet,
      extraTowels: tw, extraSheets: sh, cleanerNote: note, depositAmount: d, discountAmount: disc, paidAmount: p ?? 0,
    }
    if (t != null) body.totalAmount = t
    if (row.status === 'hold' && holdUntil) body.holdUntil = holdUntil
    setBusy(true); setError('')
    try {
      const r = await fetch(`/api/hub/reservations/${row.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) { setError(await errorOf(r)); return }
      toast.success('Резервацията е записана')
      onOpenChange(false); onDone()
    } catch { setError('Грешка при връзката') } finally { setBusy(false) }
  }

  const input = 'w-full rounded border bg-background p-1'
  const field = (label: string, el: React.ReactNode) => <label className="block">{label}{el}</label>
  const num = (v: string, set: (s: string) => void, step = '1') =>
    <input type="number" min={0} step={step} value={v} onChange={e => set(e.target.value)} className={input} />

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Редактирай резервацията</DialogTitle>
          <DialogDescription>{row.propertyName}, {row.checkIn} до {row.checkOut}. Датите и имотът се сменят от „Промени дати“ и „Премести“.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3 text-sm">
          {row.status === 'hold' && <div className="col-span-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2">{field('Задържано до (срок за плащане)', <input type="date" value={holdUntil} onChange={e => setHoldUntil(e.target.value)} className={input} />)}</div>}
          {field('Име на госта', <input value={name} onChange={e => setName(e.target.value)} className={input} />)}
          {field('Телефон', <input value={phone} onChange={e => setPhone(e.target.value)} className={input} />)}
          {field('Възрастни', num(adults, setAdults))}
          {field('Деца', num(children, setChildren))}
          {field('Обща сума (€)', num(total, setTotal, '0.01'))}
          {field('Намаление (€)', num(discount, setDiscount, '0.01'))}
          {field(row.groupId ? 'Капаро за цялата група (€)' : 'Капаро (€)', num(deposit, setDeposit, '0.01'))}
          {field('Платено (€)', num(paid, setPaid, '0.01'))}
          {field('Допълнителни кърпи', num(towels, setTowels))}
          {field('Допълнително бельо', num(sheets, setSheets))}
          <label className="flex items-center gap-2"><input type="checkbox" checked={cot} onChange={e => setCot(e.target.checked)} /> Бебешка кошара</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={pet} onChange={e => setPet(e.target.checked)} /> Домашен любимец</label>
          <div className="col-span-2">{field('Бележка за чистачката', <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} className={input} />)}</div>
        </div>
        <p className="text-xs text-muted-foreground">Промяна на сумата тук не преизчислява цената сама. Ако резервацията е част от група, капарото се сменя за цялата група.</p>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отказ</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Записвам...' : 'Запази'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
