import { allRanges, seasonPeriods, toPricingSeasons } from './season-periods'
import { suggestTotal } from './pricing'

const low = { id: 's1', name: 'Нисък', startDate: '2027-06-01', endDate: '2027-06-16', extra: [{ id: 'p1', startDate: '2027-09-14', endDate: '2027-09-30' }] }

describe('сезон с няколко периода', () => {
  it('връща първия период и допълнителните', () => {
    expect(seasonPeriods(low)).toEqual([{ startDate: '2027-06-01', endDate: '2027-06-16' }, { startDate: '2027-09-14', endDate: '2027-09-30' }])
    expect(seasonPeriods({ ...low, extra: undefined })).toHaveLength(1)
  })
  it('прави по един запис за цените на период, със същия id', () => {
    expect(toPricingSeasons(low).map(x => [x.id, x.start, x.end])).toEqual([['s1', '2027-06-01', '2027-06-16'], ['s1', '2027-09-14', '2027-09-30']])
  })
  it('allRanges носи името за съобщението при застъпване', () => {
    expect(allRanges([low]).map(r => r.name)).toEqual(['Нисък', 'Нисък'])
  })
  it('цената по сезон важи и в двата периода', () => {
    const base = { nightlyRate: 100, weekendRate: null, cleaningFee: null, seasons: toPricingSeasons(low), seasonRates: { s1: { nightlyRate: 75, weekendRate: null } } }
    expect(suggestTotal({ ...base, checkIn: '2027-06-07', checkOut: '2027-06-09' })?.total).toBe(150)
    expect(suggestTotal({ ...base, checkIn: '2027-09-20', checkOut: '2027-09-22' })?.total).toBe(150)
    expect(suggestTotal({ ...base, checkIn: '2027-08-01', checkOut: '2027-08-03' })?.total).toBe(200)
  })
})
