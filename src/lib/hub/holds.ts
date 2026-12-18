import { nightsBetween, todayInSofia } from './dates'
import { greeting } from './first-name'
import { joinCodes } from './payment-code'

export const HOLD_HOURS = 48
const H = 3_600_000

export function holdExpiresAt(now: Date): string {
  return new Date(now.getTime() + HOLD_HOURS * H).toISOString()
}
/** Краят на деня (23:59 по София) като ISO, за „задържано до дата“. */
export function endOfDaySofia(day: string): string {
  const winter = new Date(`${day}T23:59:00+02:00`)
  return todayInSofia(winter) === day ? winter.toISOString() : new Date(`${day}T23:59:00+03:00`).toISOString()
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
  /** Код за плащане (номер на апартамента). Без него основанието е датата на настаняване. */
  code?: string | null
}): string {
  const nights = nightsBetween(p.checkIn, p.checkOut)
  const nightsText = nights === 1 ? '1 нощувка' : `${nights} нощувки`
  const amount = p.amount != null ? `${p.amount} €` : 'уговореното капаро'
  return [
    greeting(p.guestName),
    `Запазих ${p.property} за ${p.checkIn} до ${p.checkOut} (${nightsText}).`,
    `За потвърждение е нужно капаро ${amount} до ${sofia(p.expiresAt)} часа.`,
    `Банкова сметка: ${p.iban}${p.bankName ? ` (${p.bankName})` : ''}, получател ${p.company}. Основание: ${p.code?.trim() || p.checkIn}.`,
    `След този срок датите се освобождават.`,
  ].join('\n')
}

export interface GroupMessageItem { property: string; code: string; checkIn: string; checkOut: string; total: number | null }

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

/** Съобщение за няколко апартамента наведнъж: общо, общо капаро, една банкова сметка, един код. */
export function groupDepositMessage(p: {
  guestName: string; items: GroupMessageItem[]; deposit: number | null
  iban: string; bankName: string; company: string; expiresAt: string
}): string {
  const total = p.items.every(i => i.total != null) ? Math.round(p.items.reduce((a, i) => a + (i.total ?? 0), 0) * 100) / 100 : null
  const lines = [
    greeting(p.guestName),
    `Запазих ${p.items.length} апартамента за вас:`,
    ...p.items.map(i => {
      const n = nightsBetween(i.checkIn, i.checkOut)
      return `• ${i.property}: ${dmy(i.checkIn)} - ${dmy(i.checkOut)} (${n === 1 ? '1 нощувка' : `${n} нощувки`})${i.total != null ? `, ${i.total} €` : ''}`
    }),
  ]
  if (total != null) lines.push(`Обща сума: ${total} €`)
  lines.push(`За потвърждение е нужно общо капаро ${p.deposit != null ? `${p.deposit} €` : 'уговореното капаро'} до ${sofia(p.expiresAt)} часа.`)
  lines.push(`Банкова сметка: ${p.iban}${p.bankName ? ` (${p.bankName})` : ''}, получател ${p.company}. Основание: ${joinCodes(p.items.map(i => i.code))}.`)
  lines.push('След този срок датите се освобождават.')
  return lines.join('\n')
}
