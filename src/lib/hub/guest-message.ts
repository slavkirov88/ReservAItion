import { nightsBetween } from './dates'
import { greeting } from './first-name'
import { formatEur } from './status'

export interface GuestMessageInput {
  guestName: string
  propertyName: string
  city: string | null
  checkIn: string
  checkOut: string
  total: number | null
  paid: number | null
  /** Поискано капаро, което още не е платено (по избор). */
  deposit?: number | null
  status: string
}

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

/** Кратко съобщение до госта за потвърждение на резервацията, готово за поставяне във Viber/WhatsApp. */
export function buildGuestMessage(i: GuestMessageInput): string {
  const nights = nightsBetween(i.checkIn, i.checkOut)
  const nightsText = nights === 1 ? '1 нощувка' : `${nights} нощувки`
  const lines = [
    greeting(i.guestName),
    i.status === 'hold' ? 'Задържах датите за вас.' : 'С удоволствие потвърждавам резервацията ви.',
    '',
    `Имот: ${i.propertyName}${i.city ? `, ${i.city}` : ''}`,
    `Настаняване: ${dmy(i.checkIn)}`,
    `Напускане: ${dmy(i.checkOut)} (${nightsText})`,
  ]
  if (i.total != null) {
    const paid = i.paid ?? 0
    const left = Math.round((i.total - paid) * 100) / 100
    lines.push(`Обща сума: ${formatEur(i.total)}`)
    lines.push(`Платено: ${formatEur(paid)}`)
    if (left > 0 && paid === 0 && i.deposit != null && i.deposit > 0 && i.deposit < i.total) {
      lines.push(`Капаро за плащане: ${formatEur(i.deposit)}`)
      lines.push(`Остава след капаро: ${formatEur(Math.round((i.total - i.deposit) * 100) / 100)}`)
    } else {
      lines.push(left > 0 ? `Остава за плащане: ${formatEur(left)}` : 'Сумата е платена изцяло.')
    }
  }
  lines.push('', 'Ако имате въпроси, пишете ми.')
  return lines.join('\n')
}

/** Добавя в края на съобщението личния линк на госта (празен линк не променя нищо). */
export function appendGuestLink(text: string, link: string | null | undefined): string {
  if (!link) return text
  return `${text}

Всичко за престоя ви (плащане, инструкции, въпроси): ${link}`
}

export interface GroupGuestMessageInput {
  guestName: string
  items: { propertyName: string; checkIn: string; checkOut: string; total: number | null }[]
}

/** Потвърждение за няколко апартамента наведнъж (когато плащането е уредено или не се иска капаро). */
export function buildGroupGuestMessage(i: GroupGuestMessageInput): string {
  const lines = [greeting(i.guestName), `С удоволствие потвърждавам резервацията ви за ${i.items.length} апартамента:`, '']
  for (const it of i.items) {
    const n = nightsBetween(it.checkIn, it.checkOut)
    lines.push(`• ${it.propertyName}: ${dmy(it.checkIn)} - ${dmy(it.checkOut)} (${n === 1 ? '1 нощувка' : `${n} нощувки`})${it.total != null ? `, ${formatEur(it.total)}` : ''}`)
  }
  if (i.items.every(it => it.total != null)) {
    lines.push('', `Обща сума: ${formatEur(Math.round(i.items.reduce((a, it) => a + (it.total ?? 0), 0) * 100) / 100)}`)
  }
  lines.push('', 'Ако имате въпроси, пишете ми.')
  return lines.join('\n')
}
