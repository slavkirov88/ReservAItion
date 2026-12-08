import { parseReservationBody } from './reservation-body'

const base = {
  propertyId: '123e4567-e89b-42d3-a456-426614174000', checkIn: '2027-06-10', checkOut: '2027-06-14',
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

  it('hasPet е false по подразбиране; приема hasPet и discountAmount', () => {
    const d = parseReservationBody(base)
    expect(d.ok && d.value.hasPet).toBe(false)
    expect(d.ok && d.value.discountAmount).toBeUndefined()
    const r = parseReservationBody({ ...base, hasPet: true, discountAmount: 30 })
    expect(r.ok && r.value.hasPet).toBe(true)
    expect(r.ok && r.value.discountAmount).toBe(30)
    expect(parseReservationBody({ ...base, discountAmount: null }).ok).toBe(true)
    expect(parseReservationBody({ ...base, discountAmount: -5 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, discountAmount: 1.234 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, hasPet: 'yes' }).ok).toBe(false)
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

describe('parseReservationBody: минали дати и id', () => {
  const today = '2027-06-10'
  const past = { ...base, checkIn: '2027-06-01', checkOut: '2027-06-05' }
  it('отхвърля задържане за минала дата', () => {
    const r = parseReservationBody({ ...past, mode: 'hold' }, today)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toBe('Задържане за минала дата не е позволено')
  })
  it('приема потвърдена резервация в миналото', () => {
    expect(parseReservationBody({ ...past, mode: 'confirmed' }, today).ok).toBe(true)
  })
  it('приема задържане с пристигане днес', () => {
    expect(parseReservationBody({ ...base, mode: 'hold' }, today).ok).toBe(true)
  })
  it('отхвърля propertyId, който не е UUID', () => {
    expect(parseReservationBody({ ...base, propertyId: 'p1' }, today).ok).toBe(false)
  })
})

describe('parseReservationBody: суми', () => {
  it('приема totalAmount и paidAmount, null и липса', () => {
    const r = parseReservationBody({ ...base, totalAmount: 300, paidAmount: 100.5 })
    expect(r.ok && r.value.totalAmount).toBe(300)
    expect(r.ok && r.value.paidAmount).toBe(100.5)
    expect(parseReservationBody({ ...base, totalAmount: null, paidAmount: null }).ok).toBe(true)
    const none = parseReservationBody(base)
    expect(none.ok && none.value.totalAmount).toBeUndefined()
  })
  it('отхвърля невалидни суми', () => {
    expect(parseReservationBody({ ...base, totalAmount: -1 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, totalAmount: 12.345 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, paidAmount: 2_000_000 }).ok).toBe(false)
  })
  it('отхвърля платено над общата сума, но не когато липсва една от двете', () => {
    expect(parseReservationBody({ ...base, totalAmount: 100, paidAmount: 100.01 }).ok).toBe(false)
    expect(parseReservationBody({ ...base, totalAmount: 100, paidAmount: 100 }).ok).toBe(true)
    expect(parseReservationBody({ ...base, paidAmount: 100 }).ok).toBe(true)
  })
})
