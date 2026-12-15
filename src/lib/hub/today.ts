/** Чиста логика за страница "Днес": какво иска вниманието и списъците за деня. */
import { addDays } from './dates'
import { formatEur, type StatusKey } from './status'

export const ATTENTION_WINDOW_DAYS = 7
export const STALE_SYNC_HOURS = 6
export const BOOKING_PENDING_MINUTES = 60
const H = 3_600_000

export interface ResInput {
  id: string
  propertyName: string
  guestName: string
  status: string
  checkIn: string
  checkOut: string | null
  totalAmount: number | null
  paidAmount: number | null
  holdExpiresAt: string | null
  createdAt?: string | null
}
export interface LinkInput {
  propertyName: string
  channel: 'booking' | 'airbnb'
  lastOkAt: string | null
  failCount: number
  lastError: string | null
}
export interface AlertInput { id: string; propertyName: string | null; createdAt: string }

export type AttentionKind = 'hold_expired' | 'hold_expiring' | 'missing_total' | 'unpaid_arriving' | 'alert' | 'sync' | 'booking_pending'
export interface AttentionItem {
  id: string
  kind: AttentionKind
  status: StatusKey
  text: string
  actionLabel: string
  href: string
}

const PRIORITY: Record<AttentionKind, number> = {
  hold_expired: 0, alert: 1, sync: 2, hold_expiring: 3, unpaid_arriving: 4, missing_total: 5, booking_pending: 6,
}
const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
/** Връзка към списъка с резервации, с подчертан ред. */
export const reservationHref = (id: string) => `/properties/reservations?focus=${encodeURIComponent(id)}`
const CHANNEL = { booking: 'Booking', airbnb: 'Airbnb' } as const

function hoursText(ms: number): string {
  const h = Math.floor(ms / H)
  const m = Math.floor((ms % H) / 60_000)
  return h > 0 ? `${h} ч ${m} мин` : `${m} мин`
}

/** Ключът на предупреждението е `conflict:<propertyId>:<key>`. */
export function alertPropertyId(key: string): string | null {
  const m = /^conflict:([^:]+):/.exec(key)
  return m ? m[1] : null
}

export function buildAttention(p: {
  now: Date; today: string; reservations: ResInput[]; links: LinkInput[]; alerts: AlertInput[]
}): AttentionItem[] {
  const items: AttentionItem[] = []
  const horizon = addDays(p.today, ATTENTION_WINDOW_DAYS)

  for (const r of p.reservations) {
    const who = `${r.guestName}, ${r.propertyName}`
    if (r.status === 'hold' && r.holdExpiresAt) {
      const left = Date.parse(r.holdExpiresAt) - p.now.getTime()
      if (left <= 0) {
        items.push({ id: `hold_expired:${r.id}`, kind: 'hold_expired', status: 'problem', text: `Задържането е изтекло: ${who}. Освободи датите или го потвърди.`, actionLabel: 'Към задържаните', href: '/properties/holds' })
      } else if (left <= 24 * H) {
        items.push({ id: `hold_expiring:${r.id}`, kind: 'hold_expiring', status: 'hold', text: `Задържането изтича след ${hoursText(left)}: ${who}.`, actionLabel: 'Към резервацията', href: reservationHref(r.id) })
      }
    }
    if ((r.status === 'confirmed' || r.status === 'hold') && r.createdAt) {
      const age = p.now.getTime() - Date.parse(r.createdAt)
      if (Number.isFinite(age) && age < BOOKING_PENDING_MINUTES * 60_000) {
        items.push({ id: `booking_pending:${r.id}`, kind: 'booking_pending', status: 'booking', text: `Чака Booking: ${who} (${dm(r.checkIn)}). В Booking Extranet натисни Refresh connection, за да спре продажбата на тези дати веднага.`, actionLabel: 'Към резервацията', href: reservationHref(r.id) })
      }
    }
    const stillActive = (r.checkOut ?? r.checkIn) >= p.today
    if (r.totalAmount == null && stillActive) {
      items.push({ id: `missing_total:${r.id}`, kind: 'missing_total', status: 'problem', text: `Няма въведена обща сума: ${who} (${dm(r.checkIn)}).`, actionLabel: 'Въведи сума', href: reservationHref(r.id) })
    }
    if (r.status === 'confirmed' && r.totalAmount != null && r.checkIn >= p.today && r.checkIn <= horizon) {
      const left = r.totalAmount - (r.paidAmount ?? 0)
      if (left > 0.005) {
        items.push({ id: `unpaid_arriving:${r.id}`, kind: 'unpaid_arriving', status: 'hold', text: `Остава за плащане ${formatEur(left)}: ${who}, пристига ${dm(r.checkIn)}.`, actionLabel: 'Виж резервацията', href: reservationHref(r.id) })
      }
    }
  }

  for (const a of p.alerts) {
    items.push({ id: `alert:${a.id}`, kind: 'alert', status: 'problem', text: `Двойна резервация${a.propertyName ? ` в ${a.propertyName}` : ''}. Провери датите.`, actionLabel: 'Виж календара', href: '/properties/calendar' })
  }

  for (const l of p.links) {
    const ch = CHANNEL[l.channel]
    let text: string | null = null
    if (l.failCount > 0) text = `Синхронизацията с ${ch} не работи: ${l.propertyName}.`
    else if (!l.lastOkAt) text = `Още няма успешна синхронизация с ${ch}: ${l.propertyName}.`
    else if (p.now.getTime() - Date.parse(l.lastOkAt) > STALE_SYNC_HOURS * H) text = `Синхронизацията с ${ch} е стара (над ${STALE_SYNC_HOURS} ч): ${l.propertyName}.`
    if (text) items.push({ id: `sync:${l.propertyName}:${l.channel}`, kind: 'sync', status: 'problem', text, actionLabel: 'Провери линка', href: '/properties/setup' })
  }

  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => PRIORITY[a.it.kind] - PRIORITY[b.it.kind] || a.i - b.i)
    .map(x => x.it)
}

export interface TodayStay {
  id: string; propertyId: string; source: 'direct' | 'booking' | 'airbnb'; label: string; start: string; end: string
}
export interface TodayJob {
  date: string; propertyId: string; kind: 'turnover' | 'midstay' | 'extra'; time: string | null; note: string; sameDayArrival: boolean; cleanedAt?: string | null
}
export interface TodayRow {
  id: string; propertyName: string; who: string; status: StatusKey; note: string; time: string | null; cleanedAt?: string | null
}

const whoOf = (s: TodayStay) => (s.source === 'direct' ? s.label : CHANNEL[s.source])
const JOB_LABEL = { turnover: 'Почистване след гост', midstay: 'Междинно почистване', extra: 'Допълнително почистване' } as const

export function buildTodayLists(p: {
  today: string; stays: TodayStay[]; jobs: TodayJob[]; propertyNames: Record<string, string>
}): { arrivals: TodayRow[]; departures: TodayRow[]; cleaning: TodayRow[] } {
  const name = (id: string) => p.propertyNames[id] ?? 'Имот'
  const byName = (a: TodayRow, b: TodayRow) => a.propertyName.localeCompare(b.propertyName, 'bg')
  const row = (s: TodayStay): TodayRow => ({ id: s.id, propertyName: name(s.propertyId), who: whoOf(s), status: s.source, note: '', time: null })
  const arrivals = p.stays.filter(s => s.start === p.today).map(row).sort(byName)
  const departures = p.stays.filter(s => s.end === p.today).map(row).sort(byName)
  const cleaning = p.jobs.filter(j => j.date === p.today).map((j, i): TodayRow => ({
    id: `job:${i}:${j.propertyId}`, propertyName: name(j.propertyId), who: JOB_LABEL[j.kind], status: 'confirmed',
    note: [j.sameDayArrival ? 'Същия ден има пристигане' : '', j.note].filter(Boolean).join('. '), time: j.time, cleanedAt: j.cleanedAt ?? null,
  })).sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || byName(a, b))
  return { arrivals, departures, cleaning }
}
