import { parseICalFeed } from '../ical'
import { addDays } from './dates'

export interface ExternalEvent { uid: string; start: string; end: string }

/**
 * Парсва външен календар. Хвърля, ако отговорът не е iCalendar документ
 * (напр. HTML страница за вход), за да не се приеме като „празен календар".
 */
export function parseExternalFeed(ics: string): ExternalEvent[] {
  if (!ics.includes('BEGIN:VCALENDAR')) throw new Error('Отговорът не е iCalendar документ')
  return parseICalFeed(ics)
    .filter(e => e.status.toUpperCase() !== 'CANCELLED')
    .map(e => ({
      uid: e.uid,
      start: e.dtstart,
      end: e.dtend > e.dtstart ? e.dtend : addDays(e.dtstart, 1),
    }))
}
