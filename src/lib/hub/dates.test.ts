import { addDays, nightsBetween, overlaps, eachDay, mondayOf, todayInSofia } from './dates'

describe('dates', () => {
  it('addDays crosses month and year', () => {
    expect(addDays('2026-07-30', 3)).toBe('2026-08-02')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('nightsBetween', () => {
    expect(nightsBetween('2026-07-10', '2026-07-15')).toBe(5)
  })
  it('overlaps: checkout day is free for the next check-in', () => {
    expect(overlaps({ start: '2026-07-10', end: '2026-07-15' }, { start: '2026-07-15', end: '2026-07-18' })).toBe(false)
    expect(overlaps({ start: '2026-07-10', end: '2026-07-15' }, { start: '2026-07-14', end: '2026-07-18' })).toBe(true)
  })
  it('eachDay is end-exclusive', () => {
    expect(eachDay('2026-07-10', '2026-07-13')).toEqual(['2026-07-10', '2026-07-11', '2026-07-12'])
  })
  it('mondayOf returns the Monday of that week', () => {
    expect(mondayOf('2026-12-09')).toBe('2026-12-07') // сряда
    expect(mondayOf('2026-12-07')).toBe('2026-12-07')
    expect(mondayOf('2026-12-13')).toBe('2026-12-07') // неделя
  })
  it('todayInSofia returns YYYY-MM-DD', () => {
    expect(todayInSofia(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02') // 01:30 в София
  })
})
