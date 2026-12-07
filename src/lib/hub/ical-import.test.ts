import { readFileSync } from 'fs'
import { join } from 'path'
import { parseExternalFeed } from './ical-import'

const fx = (n: string) => readFileSync(join(__dirname, '__fixtures__', n), 'utf8')

describe('parseExternalFeed', () => {
  it('parses an Airbnb feed (Reserved + Not available)', () => {
    const ev = parseExternalFeed(fx('airbnb.ics'))
    expect(ev).toEqual([
      { uid: '1418fb94e984-8e1c5a7c0c5c@airbnb.com', start: '2026-07-10', end: '2026-07-15' },
      { uid: '6fd2b1a8c9e0-77aa@airbnb.com', start: '2026-07-18', end: '2026-07-20' },
    ])
  })
  it('skips CANCELLED events (Booking)', () => {
    const ev = parseExternalFeed(fx('booking.ics'))
    expect(ev.map(e => e.uid)).toEqual(['bk-20260801-1@booking.com'])
  })
  it('turns a zero-length event into one night', () => {
    const ics = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20260901\nDTEND;VALUE=DATE:20260901\nEND:VEVENT\nEND:VCALENDAR'
    expect(parseExternalFeed(ics)[0]).toMatchObject({ start: '2026-09-01', end: '2026-09-02' })
  })
  it('throws on a non-calendar body (e.g. an HTML login page)', () => {
    expect(() => parseExternalFeed('<html><body>Login</body></html>')).toThrow(/iCalendar/)
  })
  it('returns [] for a valid calendar with no events', () => {
    expect(parseExternalFeed('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR')).toEqual([])
  })
})
