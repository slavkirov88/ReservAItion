import { parseGuestInfoBody, parseCleaningTaskBody, parseLinkBody, parseBlockPatchBody } from './hub-bodies'

describe('parseGuestInfoBody', () => {
  it('приема валидно тяло и задава подразбиращи се стойности', () => {
    const r = parseGuestInfoBody({ adults: 2 })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toEqual({ adults: 2, children: 0, cot: false, extraTowels: 0, extraSheets: 0, note: '' })
  })
  it('отхвърля липсващи възрастни, не-обект и твърде дълга бележка', () => {
    expect(parseGuestInfoBody({}).ok).toBe(false)
    expect(parseGuestInfoBody(null).ok).toBe(false)
    expect(parseGuestInfoBody({ adults: 0 }).ok).toBe(false)
    expect(parseGuestInfoBody({ adults: 2, note: 'x'.repeat(501) }).ok).toBe(false)
    expect(parseGuestInfoBody({ adults: 2, note: 'x'.repeat(500) }).ok).toBe(true)
  })
})

describe('parseCleaningTaskBody', () => {
  const PID = '123e4567-e89b-42d3-a456-426614174000'
  const base = { propertyId: PID, date: '2027-06-10' }
  it('приема валидно тяло', () => {
    const r = parseCleaningTaskBody({ ...base, time: '09:30' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value.note).toBe('')
  })
  it('приема липсващо и null време', () => {
    expect(parseCleaningTaskBody(base).ok).toBe(true)
    expect(parseCleaningTaskBody({ ...base, time: null }).ok).toBe(true)
  })
  it('отхвърля несъществуваща дата', () => {
    expect(parseCleaningTaskBody({ ...base, date: '2027-02-30' }).ok).toBe(false)
    expect(parseCleaningTaskBody({ ...base, date: '2027-13-01' }).ok).toBe(false)
    expect(parseCleaningTaskBody({ ...base, date: '10.06.2027' }).ok).toBe(false)
  })
  it('отхвърля невалидно време', () => {
    expect(parseCleaningTaskBody({ ...base, time: '24:00' }).ok).toBe(false)
    expect(parseCleaningTaskBody({ ...base, time: '12:60' }).ok).toBe(false)
    expect(parseCleaningTaskBody({ ...base, time: '9:30' }).ok).toBe(false)
    expect(parseCleaningTaskBody({ ...base, time: '23:59' }).ok).toBe(true)
  })
  it('отхвърля propertyId, който не е UUID, и не пази reservationId', () => {
    expect(parseCleaningTaskBody({ ...base, propertyId: 'p1' }).ok).toBe(false)
    const r = parseCleaningTaskBody({ ...base, reservationId: 'x' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).not.toHaveProperty('reservationId')
  })
  it('отхвърля дълга бележка и липсващ имот', () => {
    expect(parseCleaningTaskBody({ ...base, note: 'x'.repeat(501) }).ok).toBe(false)
    expect(parseCleaningTaskBody({ date: '2027-06-10' }).ok).toBe(false)
  })
})

describe('parseLinkBody', () => {
  it('приема валидно тяло с подразбиращи се стойности', () => {
    const r = parseLinkBody({ kind: 'cleaner' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toMatchObject({ kind: 'cleaner', label: '', propertyIds: [] })
  })
  it('отхвърля непознат kind', () => {
    expect(parseLinkBody({ kind: 'guest' }).ok).toBe(false)
    expect(parseLinkBody({}).ok).toBe(false)
  })
  it('ограничава дължини и брой имоти', () => {
    expect(parseLinkBody({ kind: 'owner', label: 'x'.repeat(101) }).ok).toBe(false)
    expect(parseLinkBody({ kind: 'owner', groupLabel: 'x'.repeat(101) }).ok).toBe(false)
    expect(parseLinkBody({ kind: 'owner', label: 'x'.repeat(100) }).ok).toBe(true)
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
    expect(parseLinkBody({ kind: 'owner', propertyIds: ids(200) }).ok).toBe(true)
    expect(parseLinkBody({ kind: 'owner', propertyIds: ids(201) }).ok).toBe(false)
    expect(parseLinkBody({ kind: 'owner', propertyIds: ['p1'] }).ok).toBe(false)
  })
})

describe('parseBlockPatchBody', () => {
  it('само гости: както досега, без суми', () => {
    const r = parseBlockPatchBody({ adults: 2 })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.guestInfo).toEqual({ adults: 2, children: 0, cot: false, extraTowels: 0, extraSheets: 0, note: '' })
      expect('totalAmount' in r.value).toBe(false)
      expect('paidAmount' in r.value).toBe(false)
    }
  })
  it('само суми: без guestInfo; null изчиства', () => {
    const r = parseBlockPatchBody({ totalAmount: 250, paidAmount: null })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.guestInfo).toBeUndefined()
      expect(r.value.totalAmount).toBe(250)
      expect(r.value.paidAmount).toBeNull()
    }
  })
  it('гости и суми заедно', () => {
    const r = parseBlockPatchBody({ adults: 3, totalAmount: 100, paidAmount: 40 })
    expect(r.ok && r.value.guestInfo?.adults).toBe(3)
  })
  it('отхвърля празно, гост-полета без adults, лоши суми и платено над общо', () => {
    expect(parseBlockPatchBody({}).ok).toBe(false)
    expect(parseBlockPatchBody(null).ok).toBe(false)
    expect(parseBlockPatchBody({ note: 'x' }).ok).toBe(false)
    expect(parseBlockPatchBody({ totalAmount: -5 }).ok).toBe(false)
    expect(parseBlockPatchBody({ totalAmount: 1.234 }).ok).toBe(false)
    expect(parseBlockPatchBody({ totalAmount: 10, paidAmount: 11 }).ok).toBe(false)
    expect(parseBlockPatchBody({ adults: 0, totalAmount: 5 }).ok).toBe(false)
  })
})
