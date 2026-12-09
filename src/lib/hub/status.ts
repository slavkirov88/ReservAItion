/** Един източник за цвят и етикет на статус в хъба. Чист модул, без React. */
export type StatusKey = 'direct' | 'confirmed' | 'hold' | 'booking' | 'airbnb' | 'closed' | 'blocked' | 'manual' | 'problem' | 'cancelled' | 'expired'

const GREEN = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
const AMBER = 'bg-amber-500/15 text-amber-300 border-amber-500/30'
const BLUE = 'bg-blue-500/15 text-blue-300 border-blue-500/30'
const ROSE = 'bg-rose-500/15 text-rose-300 border-rose-500/30'
const GRAY = 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30'
const RED = 'bg-red-500/15 text-red-300 border-red-500/30'

export const STATUS_CLASS: Record<StatusKey, string> = {
  direct: GREEN, confirmed: GREEN, hold: AMBER, booking: BLUE, airbnb: ROSE,
  closed: GRAY, blocked: GRAY, manual: GRAY, problem: RED, cancelled: GRAY, expired: GRAY,
}

export const STATUS_LABEL: Record<StatusKey, string> = {
  direct: 'Директна', confirmed: 'Потвърдена', hold: 'Задържана', booking: 'Booking', airbnb: 'Airbnb',
  closed: 'Затворено', blocked: 'Блокирано', manual: 'Затворено', problem: 'Проблем', cancelled: 'Отказана', expired: 'Изтекла',
}

export function isStatusKey(s: string): s is StatusKey {
  return Object.prototype.hasOwnProperty.call(STATUS_CLASS, s)
}

/** Непознат статус пада на сиво, за да не се чупи екранът. */
export function statusClass(s: string): string {
  return isStatusKey(s) ? STATUS_CLASS[s] : GRAY
}
export function statusLabel(s: string): string {
  return isStatusKey(s) ? STATUS_LABEL[s] : s
}

/** Сума в евро с запетая: 1234.5 -> "1234,50 €". Отрицателните са с минус. */
export function formatEur(n: number): string {
  const abs = Math.abs(n).toFixed(2).replace('.', ',')
  return `${n < 0 && Math.abs(n) >= 0.005 ? '-' : ''}${abs} €`
}
