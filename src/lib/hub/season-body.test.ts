import { overlapsExisting, parseSeasonBody, parseSeasonEdit, seasonEditError } from './season-body'

describe('parseSeasonBody', () => {
  it('приема валиден сезон и тримва името', () => {
    expect(parseSeasonBody({ name: ' Висок ', startDate: '2027-07-01', endDate: '2027-08-31' }))
      .toEqual({ ok: true, value: { name: 'Висок', startDate: '2027-07-01', endDate: '2027-08-31' } })
  })
  it('един ден е валиден', () => {
    expect(parseSeasonBody({ name: 'X', startDate: '2027-07-01', endDate: '2027-07-01' }).ok).toBe(true)
  })
  it('отхвърля празно или дълго име', () => {
    expect(parseSeasonBody({ name: '  ', startDate: '2027-07-01', endDate: '2027-07-02' }).ok).toBe(false)
    expect(parseSeasonBody({ name: 'x'.repeat(61), startDate: '2027-07-01', endDate: '2027-07-02' }).ok).toBe(false)
    expect(parseSeasonBody({ name: 'x'.repeat(60), startDate: '2027-07-01', endDate: '2027-07-02' }).ok).toBe(true)
  })
  it('отхвърля нереални дати и обратен ред', () => {
    expect(parseSeasonBody({ name: 'X', startDate: '2027-02-30', endDate: '2027-03-01' }).ok).toBe(false)
    expect(parseSeasonBody({ name: 'X', startDate: '2027-7-1', endDate: '2027-07-02' }).ok).toBe(false)
    expect(parseSeasonBody({ name: 'X', startDate: '2027-07-02', endDate: '2027-07-01' }).ok).toBe(false)
    expect(parseSeasonBody(null).ok).toBe(false)
  })
})

describe('overlapsExisting', () => {
  const ex = [{ id: 'a', startDate: '2027-06-01', endDate: '2027-06-30' }]
  it('граничен общ ден е припокриване', () => {
    expect(overlapsExisting({ startDate: '2027-06-30', endDate: '2027-07-10' }, ex)?.id).toBe('a')
    expect(overlapsExisting({ startDate: '2027-05-20', endDate: '2027-06-01' }, ex)?.id).toBe('a')
  })
  it('вътре и обхващащ', () => {
    expect(overlapsExisting({ startDate: '2027-06-10', endDate: '2027-06-11' }, ex)).not.toBeNull()
    expect(overlapsExisting({ startDate: '2027-05-01', endDate: '2027-08-01' }, ex)).not.toBeNull()
  })
  it('съседни дни не са припокриване', () => {
    expect(overlapsExisting({ startDate: '2027-07-01', endDate: '2027-07-10' }, ex)).toBeNull()
    expect(overlapsExisting({ startDate: '2027-05-01', endDate: '2027-05-31' }, ex)).toBeNull()
    expect(overlapsExisting({ startDate: '2027-07-01', endDate: '2027-07-10' }, [])).toBeNull()
  })
})

describe('промяна на сезон', () => {
  const idA = '8f14e45f-ceea-467a-9575-1a3b6c0b6d11'
  const seasons = [
    { id: 's1', name: 'Нисък', startDate: '2027-06-01', endDate: '2027-06-16', extra: [{ id: idA, startDate: '2027-09-14', endDate: '2027-09-30' }] },
    { id: 's2', name: 'Среден', startDate: '2027-06-17', endDate: '2027-07-08' },
  ]
  it('приема промяна на годината', () => {
    const p = parseSeasonEdit({ name: 'Нисък', startDate: '2027-06-01', endDate: '2027-06-16', periods: [{ id: idA, startDate: '2027-09-14', endDate: '2027-09-30' }] })
    expect(p.ok).toBe(true)
    if (p.ok) expect(seasonEditError(p.value, 's1', seasons)).toBeNull()
  })
  it('отказва край преди начало', () => {
    expect(parseSeasonEdit({ name: 'Н', startDate: '2027-06-10', endDate: '2027-06-01' }).ok).toBe(false)
  })
  it('отказва застъпване с друг сезон', () => {
    const p = parseSeasonEdit({ name: 'Нисък', startDate: '2027-06-01', endDate: '2027-06-20' })
    expect(p.ok && seasonEditError(p.value, 's1', seasons)).toContain('Среден')
  })
  it('отказва чужд период и застъпване между периодите', () => {
    const own = parseSeasonEdit({ name: 'Нисък', startDate: '2027-09-01', endDate: '2027-09-20', periods: [{ id: idA, startDate: '2027-09-14', endDate: '2027-09-30' }] })
    expect(own.ok && seasonEditError(own.value, 's1', seasons)).toContain('помежду си')
    const foreign = parseSeasonEdit({ name: 'Нисък', startDate: '2027-06-01', endDate: '2027-06-16', periods: [{ id: '9f14e45f-ceea-467a-9575-1a3b6c0b6d11', startDate: '2027-09-14', endDate: '2027-09-30' }] })
    expect(foreign.ok && seasonEditError(foreign.value, 's1', seasons)).toBe('Периодът не е намерен')
  })
})
