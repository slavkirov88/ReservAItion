import { parseLinksBody } from './links-body'

describe('parseLinksBody', () => {
  it('приема валидни линкове от Booking и Airbnb', () => {
    const r = parseLinksBody({
      booking: 'https://ical.booking.com/v1/export?t=abc',
      airbnb: ' https://www.airbnb.com/calendar/ical/1.ics?s=x ',
    })
    expect(r).toEqual({
      ok: true,
      value: {
        booking: 'https://ical.booking.com/v1/export?t=abc',
        airbnb: 'https://www.airbnb.com/calendar/ical/1.ics?s=x',
      },
    })
  })

  it('празен низ значи изтриване и се запазва', () => {
    expect(parseLinksBody({ booking: '' })).toEqual({ ok: true, value: { booking: '' } })
  })

  it('липсващ канал остава недокоснат', () => {
    const r = parseLinksBody({ airbnb: '' })
    expect(r.ok && 'booking' in r.value).toBe(false)
  })

  it.each([
    'http://ical.booking.com/x',
    'https://evil.com/x.ics',
    'https://169.254.169.254/latest',
    'https://127.0.0.1/x',
    'https://user:pw@ical.booking.com/x',
    'не е адрес',
  ])('отказва %s с името на канала', (url) => {
    const r = parseLinksBody({ booking: url })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/^booking: /)
  })

  it('отказва грешна форма на тялото', () => {
    expect(parseLinksBody({ booking: 5 }).ok).toBe(false)
    expect(parseLinksBody(null).ok).toBe(false)
  })

  it('един лош линк отхвърля всичко', () => {
    const r = parseLinksBody({ booking: 'https://ical.booking.com/x', airbnb: 'https://evil.com/x' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/^airbnb: /)
  })
})
