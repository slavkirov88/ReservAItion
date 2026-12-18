import { cardFromRow, parsePropertyCardBody, toDbColumns } from './property-card-body'

describe('parsePropertyCardBody', () => {
  it('град, сграда, капацитет: тримват се, празно е null, граници', () => {
    expect(parsePropertyCardBody({ city: '  Приморско ', building: ' Хотел X ', capacityGuests: 4 }))
      .toEqual({ ok: true, value: { city: 'Приморско', building: 'Хотел X', capacityGuests: 4 } })
    expect(parsePropertyCardBody({ city: '', building: '  ', capacityGuests: null }))
      .toEqual({ ok: true, value: { city: null, building: null, capacityGuests: null } })
    expect(parsePropertyCardBody({ city: 'x'.repeat(101) }).ok).toBe(false)
    expect(parsePropertyCardBody({ building: 'x'.repeat(201) }).ok).toBe(false)
    expect(parsePropertyCardBody({ capacityGuests: 0 }).ok).toBe(false)
    expect(parsePropertyCardBody({ capacityGuests: 101 }).ok).toBe(false)
    expect(parsePropertyCardBody({ capacityGuests: 2.5 }).ok).toBe(false)
    expect(toDbColumns({ city: 'Созопол', capacityGuests: 3 })).toEqual({ city: 'Созопол', capacity_guests: 3 })
    expect(cardFromRow({ city: 'Градина', building: null, capacity_guests: 5 })).toMatchObject({ city: 'Градина', building: null, capacityGuests: 5 })
  })
  it('подадените полета се връщат, липсващите не', () => {
    const r = parsePropertyCardBody({ nightlyRate: 80 })
    expect(r).toEqual({ ok: true, value: { nightlyRate: 80 } })
  })
  it('null изчиства, празен низ става null и се тримва', () => {
    const r = parsePropertyCardBody({ nightlyRate: null, ownerName: '  ', propertyNotes: '', minStay: null })
    expect(r).toEqual({ ok: true, value: { nightlyRate: null, ownerName: null, propertyNotes: null, minStay: null } })
    const t = parsePropertyCardBody({ ownerName: '  Иван  ' })
    expect(t.ok && t.value.ownerName).toBe('Иван')
  })
  it('граници', () => {
    expect(parsePropertyCardBody({ ownerName: 'x'.repeat(201) }).ok).toBe(false)
    expect(parsePropertyCardBody({ propertyNotes: 'x'.repeat(5001) }).ok).toBe(false)
    expect(parsePropertyCardBody({ nightlyRate: -1 }).ok).toBe(false)
    expect(parsePropertyCardBody({ cleaningFee: 10.123 }).ok).toBe(false)
    expect(parsePropertyCardBody({ minStay: 0 }).ok).toBe(false)
    expect(parsePropertyCardBody({ minStay: 1.5 }).ok).toBe(false)
    expect(parsePropertyCardBody({ managementFeePct: 100.01 }).ok).toBe(false)
    expect(parsePropertyCardBody({ managementFeePct: -1 }).ok).toBe(false)
    expect(parsePropertyCardBody({ managementFeePct: 12.345 }).ok).toBe(false)
    expect(parsePropertyCardBody({ managementFeePct: 12.5 }).ok).toBe(true)
    expect(parsePropertyCardBody({ managementFeePct: 0 }).ok).toBe(true)
  })
  it('празно тяло и не-обект са грешка', () => {
    expect(parsePropertyCardBody({}).ok).toBe(false)
    expect(parsePropertyCardBody(null).ok).toBe(false)
    expect(parsePropertyCardBody({ foo: 1 }).ok).toBe(false)
  })
})

describe('полета за домашни любимци', () => {
  it('приема, мапва и връща по подразбиране', () => {
    const r = parsePropertyCardBody({ petsAllowed: true, petFee: 20, petFeeMode: 'night' })
    expect(r).toEqual({ ok: true, value: { petsAllowed: true, petFee: 20, petFeeMode: 'night' } })
    expect(toDbColumns({ petsAllowed: false, petFee: null, petFeeMode: 'stay' })).toEqual({ pets_allowed: false, pet_fee: null, pet_fee_mode: 'stay' })
    expect(parsePropertyCardBody({ petFee: null })).toEqual({ ok: true, value: { petFee: null } })
    expect(parsePropertyCardBody({ petFeeMode: 'week' }).ok).toBe(false)
    expect(parsePropertyCardBody({ petFee: -1 }).ok).toBe(false)
    expect(parsePropertyCardBody({ petsAllowed: 'yes' }).ok).toBe(false)
    expect(cardFromRow({ pets_allowed: true, pet_fee: '15.50', pet_fee_mode: 'night' })).toMatchObject({ petsAllowed: true, petFee: 15.5, petFeeMode: 'night' })
    expect(cardFromRow({})).toMatchObject({ petsAllowed: false, petFee: null, petFeeMode: 'stay' })
  })
})

describe('toDbColumns / cardFromRow', () => {
  it('мапва към колоните, само подадените', () => {
    expect(toDbColumns({ ownerName: 'A', managementFeePct: null })).toEqual({ owner_name: 'A', management_fee_pct: null })
  })
  it('приема и изчиства комисионна на Booking', () => {
    expect(parsePropertyCardBody({ bookingCommissionPct: 15 })).toEqual({ ok: true, value: { bookingCommissionPct: 15 } })
    expect(toDbColumns({ bookingCommissionPct: null })).toEqual({ booking_commission_pct: null })
    expect(parsePropertyCardBody({ bookingCommissionPct: 101 }).ok).toBe(false)
  })
  it('превръща числа от низове и пази null', () => {
    expect(cardFromRow({ owner_name: null, nightly_rate: '80.00', weekend_rate: null, cleaning_fee: '30', min_stay: 2, management_fee_pct: '20.50', booking_commission_pct: '15', property_notes: 'wifi' }))
      .toEqual({ ownerName: null, ownerId: null, nightlyRate: 80, weekendRate: null, cleaningFee: 30, minStay: 2, managementFeePct: 20.5, bookingCommissionPct: 15, propertyNotes: 'wifi', city: null, building: null, capacityGuests: null, petsAllowed: false, petFee: null, petFeeMode: 'stay', estiEnabled: false, estiFloor: null, estiRoom: null, estiUin: null, depositAccount: 'main', paymentCode: null })
  })
})

describe('ЕСТИ полета на имота', () => {
  it('приема превключвателя и стая, празно става null', () => {
    expect(parsePropertyCardBody({ estiEnabled: true, estiRoom: ' 5 ', estiFloor: '' })).toEqual({ ok: true, value: { estiEnabled: true, estiRoom: '5', estiFloor: null } })
    expect(toDbColumns({ estiEnabled: true, estiRoom: '5' })).toEqual({ esti_enabled: true, esti_room: '5' })
    expect(parsePropertyCardBody({ estiRoom: '12345678901' }).ok).toBe(false)
  })
})

describe('ownerId', () => {
  it('accepts a uuid or null and maps to owner_id', () => {
    const id = '123e4567-e89b-42d3-a456-426614174000'
    const ok = parsePropertyCardBody({ ownerId: id })
    expect(ok.ok).toBe(true)
    if (ok.ok) expect(toDbColumns(ok.value)).toEqual({ owner_id: id })
    const cleared = parsePropertyCardBody({ ownerId: null })
    expect(cleared.ok).toBe(true)
    if (cleared.ok) expect(toDbColumns(cleared.value)).toEqual({ owner_id: null })
    expect(parsePropertyCardBody({ ownerId: 'nope' }).ok).toBe(false)
  })
})
