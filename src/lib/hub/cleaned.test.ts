import { buildCleaningSchedule } from './cleaning'
import { timeInSofia } from './dates'
import { buildTodayLists } from './today'

const stay = { id: 's1', propertyId: 'p1', start: '2027-06-01', end: '2027-06-05', source: 'direct' as const, label: 'Гост', prep: null as never, cleanedAt: '2027-06-05T10:40:00.000Z' }

describe('изчистено', () => {
  it('часът е по София', () => {
    expect(timeInSofia('2027-06-05T10:40:00.000Z')).toBe('13:40')
    expect(timeInSofia(null)).toBe('')
    expect(timeInSofia('не е дата')).toBe('')
  })
  it('смяната носи кога е изчистена, останалите работи не', () => {
    const jobs = buildCleaningSchedule([stay], [], '2027-06-05', '2027-06-06')
    expect(jobs[0]).toMatchObject({ kind: 'turnover', stayId: 's1', cleanedAt: '2027-06-05T10:40:00.000Z' })
    expect(buildCleaningSchedule([{ ...stay, cleanedAt: null }], [], '2027-06-05', '2027-06-06')[0].cleanedAt).toBeNull()
  })
  it('списъкът "Днес" показва изчистено', () => {
    const jobs = buildCleaningSchedule([stay], [], '2027-06-05', '2027-06-06')
    const lists = buildTodayLists({ today: '2027-06-05', stays: [], jobs, propertyNames: { p1: 'Студио 1' } })
    expect(lists.cleaning[0].cleanedAt).toBe('2027-06-05T10:40:00.000Z')
  })
})
