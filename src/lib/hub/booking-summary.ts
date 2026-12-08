import type { PriceLine } from './pricing'

/** Остава за плащане; null без обща сума, никога под нула. */
export function remainingAmount(total: number | null, paid: number | null): number | null {
  if (total == null) return null
  return Math.max(0, Math.round((total - (paid ?? 0)) * 100) / 100)
}

export function missingRatesHint(nights: number): string {
  if (nights <= 0) return ''
  return `Няма цена за ${nights} ${nights === 1 ? 'нощ' : 'нощи'}. Въведи сумата ръчно.`
}

export function summaryLines(lines: PriceLine[]): { label: string; amount: number; negative: boolean }[] {
  return lines.map(l => ({ label: l.label, amount: l.amount, negative: l.amount < 0 }))
}

export interface NewReservationFields {
  propertyId: string; checkIn: string; checkOut: string; guestName: string; guestPhone: string; adults: number
}

/** Грешки по полета (празен обект = валидно). Сървърът остава крайният арбитър. */
export function validateNewReservation(f: NewReservationFields): Record<string, string> {
  const e: Record<string, string> = {}
  if (!f.propertyId) e.propertyId = 'Избери имот'
  if (!f.checkIn || !f.checkOut) e.dates = 'Избери дати за настаняване и напускане'
  if (!f.guestName.trim()) e.guestName = 'Въведи име'
  if (f.guestPhone.trim().length < 5) e.guestPhone = 'Въведи телефон (поне 5 знака)'
  if (!Number.isFinite(f.adults) || f.adults < 1) e.adults = 'Поне 1 възрастен'
  return e
}
