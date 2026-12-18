import { nightsBetween } from './dates'
import { greeting } from './first-name'

export const HOLD_HOURS = 48
const H = 3_600_000

export function holdExpiresAt(now: Date): string {
  return new Date(now.getTime() + HOLD_HOURS * H).toISOString()
}
export function isExpired(expiresAt: string, now: Date): boolean {
  return Date.parse(expiresAt) <= now.getTime()
}
/** Връща кой етап да се изпрати (1 = остават 24 ч, 2 = остават 2 ч) или null. */
export function reminderToSend(expiresAt: string, now: Date, stage: number): 1 | 2 | null {
  const left = Date.parse(expiresAt) - now.getTime()
  if (left <= 0) return null
  if (left <= 2 * H && stage < 2) return 2
  if (left <= 24 * H && stage < 1) return 1
  return null
}

function sofia(iso: string): string {
  return new Intl.DateTimeFormat('bg-BG', {
    timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

export function depositMessage(p: {
  guestName: string; property: string; checkIn: string; checkOut: string
  amount: number | null; iban: string; bankName: string; company: string; expiresAt: string
}): string {
  const nights = nightsBetween(p.checkIn, p.checkOut)
  const nightsText = nights === 1 ? '1 нощувка' : `${nights} нощувки`
  const amount = p.amount != null ? `${p.amount} €` : 'уговореното капаро'
  return [
    greeting(p.guestName),
    `Запазих ${p.property} за ${p.checkIn} до ${p.checkOut} (${nightsText}).`,
    `За потвърждение е нужно капаро ${amount} до ${sofia(p.expiresAt)} часа.`,
    `Банкова сметка: ${p.iban}${p.bankName ? ` (${p.bankName})` : ''}, получател ${p.company}. Основание: ${p.checkIn}.`,
    `След този срок датите се освобождават.`,
  ].join('\n')
}
