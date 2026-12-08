import { overlapsExisting, parseSeasonBody } from './season-body'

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
