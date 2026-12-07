import { parseReservationBody } from './reservation-body'

const base = {
  propertyId: 'p1', checkIn: '2027-06-10', checkOut: '2027-06-14',
  guestName: 'Иван', guestPhone: '0888123456', adults: 2,
}

describe('parseReservationBody', () => {
  it('приема валидно тяло и задава mode=hold по подразбиране', () => {
    const r = parseReservationBody(base)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.mode).toBe('hold')
      expect(r.value.children).toBe(0)
      expect(r.value.cot).toBe(false)
    }
  })

  it('приема mode=confirmed', () => {
    const r = parseReservationBody({ ...base, mode: 'confirmed' })
    expect(r.ok && r.value.mode).toBe('confirmed')
  })

  it('отхвърля не-обект', () => {
    expect(parseReservationBody(null).ok).toBe(false)
    expect(parseReservationBody('x').ok).toBe(false)
  })

  it('отхвърля напускане преди или в деня на пристигане', () => {
    expect(parseReservationBody({ ...base, checkOut: '2027-06-10' }).ok).toBe(false)
    expect(parseReservationBody({ ...base, checkOut: '2027-06-09' }).ok).toBe(false)
  })

  it('отхвърля престой над 365 нощувки, приема точно 365', () => {
    expect(parseReservationBody({ ...base, checkIn: '2027-01-01', checkOut: '2028-01-02' }).ok).toBe(false)
    expect(parseReservationBody({ ...base, checkIn: '2027-01-01', checkOut: '2028-01-01' }).ok).toBe(true)
  })

  it('отхвърля несъществуващи календарни дати', () => {
    expect(parseReservationBody({ ...base, checkIn: '2027-02-30', checkOut: '2027-03-05' }).ok).toBe(false)
    expect(parseReservationBody({ ...base, checkOut: '2027-13-01' }).ok).toBe(false)
  })

  it('отхвърля грешен формат на дата', () => {
    expect(parseReservationBody({ ...base, checkIn: '10.06.2027' }).ok).toBe(false)
  })

  it('отхвърля възрастни извън 1-30 и липсващо име', () => {
    expect(parseReservationBody({ ...base, adults: 0 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, adults: 31 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, guestName: '  ' }).ok).toBe(false)
  })

  it('отхвърля непознат mode', () => {
    expect(parseReservationBody({ ...base, mode: 'paid' }).ok).toBe(false)
  })
})
