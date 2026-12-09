/** Подсказка за бавното опресняване на Booking: iCal се дърпа до ~60 мин, а "Refresh connection" го прилага веднага. */
export type BookingSyncKind = 'created' | 'cancelled'
export interface BookingSyncHint { pending: boolean; minutesLeft: number; label: string }

const MIN = 60_000
const hhmm = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)

export function bookingSyncHint(p: {
  kind: BookingSyncKind; at: Date | string; now: Date; windowMinutes?: number
}): BookingSyncHint {
  const windowMinutes = p.windowMinutes ?? 60
  const atMs = (p.at instanceof Date ? p.at : new Date(p.at)).getTime()
  const done = p.kind === 'created'
    ? 'Booking вече трябва да е видял промяната. Ако още показва стари дати, натисни Refresh connection.'
    : 'Booking вече трябва да е освободил датите. Ако още ги показва като заети, натисни Refresh connection.'
  if (!Number.isFinite(atMs) || !Number.isFinite(p.now.getTime())) {
    return { pending: false, minutesLeft: 0, label: done }
  }
  const elapsed = Math.max(0, p.now.getTime() - atMs)
  const total = windowMinutes * MIN
  if (elapsed >= total) return { pending: false, minutesLeft: 0, label: done }
  const minutesLeft = Math.ceil((total - elapsed) / MIN)
  const until = `Booking ще го види най-късно до ~${hhmm(new Date(atMs + total))}.`
  const lead = p.kind === 'created'
    ? 'Booking още може да продава тези дати. Натисни Refresh connection.'
    : 'Booking още може да показва тези дати като заети. Натисни Refresh connection, за да ги освободиш веднага.'
  return { pending: true, minutesLeft, label: `${lead} ${until}` }
}
