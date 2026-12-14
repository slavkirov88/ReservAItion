import { cleanMessage, parseInquiry } from './inquiry'

describe('cleanMessage', () => {
  it('drops the form signature', () => {
    expect(cleanMessage('2 възрастни и 2 деца\n\n---\n\nThis email was sent from the booking form on your website.\n]')).toBe('2 възрастни и 2 деца')
    expect(cleanMessage('---\n\nThis email was sent from the booking form on your website.\n]')).toBe('')
  })
})

describe('parseInquiry', () => {
  it('requires a phone or an email', () => {
    expect(parseInquiry({ name: 'Иван' }).ok).toBe(false)
  })
  it('flags random-letter spam', () => {
    const r = parseInquiry({ name: 'BhTtescNkaHXNcqMlpEAY', phone: '6745926782', email: 'a@b.fr' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.spam).toBe(true)
  })
  it('keeps a star-name inquiry with an email only', () => {
    const r = parseInquiry({ name: '*', email: 'A@B.bg', message: 'Търсим 2 студиа' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toMatchObject({ name: '', email: 'a@b.bg' })
  })
  it('drops bad dates but keeps the inquiry', () => {
    const r = parseInquiry({ name: 'Иван', phone: '0888123456', checkIn: '2026-07-10', checkOut: '2026-06-16' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toMatchObject({ checkIn: null, checkOut: null })
  })
  it('keeps good dates', () => {
    const r = parseInquiry({ name: 'Иван', phone: '0888123456', checkIn: '2027-07-01', checkOut: '2027-07-06', guests: '4' })
    if (r.ok) expect(r.value).toMatchObject({ checkIn: '2027-07-01', checkOut: '2027-07-06', guests: 4 })
  })
})
