import { cardFromRow, parsePropertyCardBody, toDbColumns } from './property-card-body'

describe('parsePropertyCardBody', () => {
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

describe('toDbColumns / cardFromRow', () => {
  it('мапва към колоните, само подадените', () => {
    expect(toDbColumns({ ownerName: 'A', managementFeePct: null })).toEqual({ owner_name: 'A', management_fee_pct: null })
  })
  it('превръща числа от низове и пази null', () => {
    expect(cardFromRow({ owner_name: null, nightly_rate: '80.00', weekend_rate: null, cleaning_fee: '30', min_stay: 2, management_fee_pct: '20.50', property_notes: 'wifi' }))
      .toEqual({ ownerName: null, nightlyRate: 80, weekendRate: null, cleaningFee: 30, minStay: 2, managementFeePct: 20.5, propertyNotes: 'wifi' })
  })
})
