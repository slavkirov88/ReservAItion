import {
  addMonths, monthGrid, monthRange, occupiedNights, canArrive, canStay, nextPick, firstBlockedAfter, daysInMonth,
} from './date-range'

const T = '2027-01-10'
const none = new Set<string>()

describe('months', () => {
  it('addMonths crosses year borders', () => {
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths(2027, 1, -1)).toEqual({ year: 2026, month: 12 })
    expect(addMonths(2027, 3, -14)).toEqual({ year: 2026, month: 1 })
    expect(addMonths(2027, 3, 0)).toEqual({ year: 2027, month: 3 })
  })
  it('monthRange', () => {
    expect(monthRange(2027, 2)).toEqual({ from: '2027-02-01', to: '2027-03-01', days: 28 })
    expect(monthRange(2028, 2)).toEqual({ from: '2028-02-01', to: '2028-03-01', days: 29 })
    expect(monthRange(2026, 12)).toEqual({ from: '2026-12-01', to: '2027-01-01', days: 31 })
    expect(daysInMonth(2027, 4)).toBe(30)
  })
  it('monthGrid is Monday-first and covers the month', () => {
    const g = monthGrid(2027, 2) // 1 февруари 2027 е понеделник
    expect(g.weeks).toHaveLength(4)
    expect(g.weeks[0][0]).toEqual({ date: '2027-02-01', inMonth: true })
    expect(g.weeks.flat().every(d => d.inMonth)).toBe(true)
  })
  it('monthGrid marks adjacent days', () => {
    const g = monthGrid(2026, 12) // 1 декември 2026 е вторник
    expect(g.weeks[0][0]).toEqual({ date: '2026-11-30', inMonth: false })
    expect(g.weeks[0][1]).toEqual({ date: '2026-12-01', inMonth: true })
    expect(g.weeks.every(w => w.length === 7)).toBe(true)
    expect(g.weeks.flat().filter(d => d.inMonth)).toHaveLength(31)
    expect(g.weeks[g.weeks.length - 1][6].inMonth).toBe(false) // 3 януари
  })
  it('monthGrid: Sunday start gives 6 weeks', () => {
    const g = monthGrid(2026, 3) // 1 март 2026 е неделя
    expect(g.weeks).toHaveLength(6)
    expect(g.weeks[0][0].date).toBe('2026-02-23')
    expect(g.weeks[0][6]).toEqual({ date: '2026-03-01', inMonth: true })
  })
  it('monthGrid: leap February', () => {
    const g = monthGrid(2028, 2)
    expect(g.weeks.flat().filter(d => d.inMonth)).toHaveLength(29)
    expect(g.weeks.flat().some(d => d.date === '2028-02-29' && d.inMonth)).toBe(true)
  })
})

describe('occupancy', () => {
  const occ = occupiedNights([{ start: '2027-01-12', end: '2027-01-15' }, { start: '2027-01-20', end: '2027-01-21' }])
  it('occupiedNights: start inclusive, end exclusive, across month border', () => {
    expect([...occ].sort()).toEqual(['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-20'])
    expect([...occupiedNights([{ start: '2027-01-30', end: '2027-02-02' }])]).toEqual(['2027-01-30', '2027-01-31', '2027-02-01'])
    expect(occupiedNights([]).size).toBe(0)
  })
  it('canArrive', () => {
    expect(canArrive('2027-01-09', none, T)).toBe(false)
    expect(canArrive('2027-01-10', none, T)).toBe(true)
    expect(canArrive('2027-01-12', occ, T)).toBe(false)
    expect(canArrive('2027-01-15', occ, T)).toBe(true) // ден на напускане на предишна резервация
  })
  it('canStay allows back-to-back', () => {
    expect(canStay('2027-01-10', '2027-01-12', occ)).toBe(true) // напуска в деня, в който започва следващата
    expect(canStay('2027-01-10', '2027-01-13', occ)).toBe(false)
    expect(canStay('2027-01-15', '2027-01-20', occ)).toBe(true)
    expect(canStay('2027-01-15', '2027-01-21', occ)).toBe(false)
    expect(canStay('2027-01-15', '2027-01-15', occ)).toBe(false)
    expect(canStay('2027-01-16', '2027-01-15', occ)).toBe(false)
  })
  it('firstBlockedAfter', () => {
    expect(firstBlockedAfter('2027-01-10', occ)).toBe('2027-01-12')
    expect(firstBlockedAfter('2027-01-15', occ)).toBe('2027-01-20')
    expect(firstBlockedAfter('2027-01-21', occ)).toBeNull()
    expect(firstBlockedAfter('2027-01-10', none)).toBeNull()
  })
})

describe('nextPick', () => {
  const occ = occupiedNights([{ start: '2027-01-20', end: '2027-01-23' }])
  const empty = { arrival: null, departure: null }
  it('first click sets arrival if valid', () => {
    expect(nextPick(empty, '2027-01-12', occ, T)).toEqual({ arrival: '2027-01-12', departure: null })
    expect(nextPick(empty, '2027-01-05', occ, T)).toEqual(empty) // минало
    expect(nextPick(empty, '2027-01-21', occ, T)).toEqual(empty) // заето
  })
  it('second click sets departure', () => {
    const s = { arrival: '2027-01-12', departure: null }
    expect(nextPick(s, '2027-01-15', occ, T)).toEqual({ arrival: '2027-01-12', departure: '2027-01-15' })
    expect(nextPick(s, '2027-01-20', occ, T)).toEqual({ arrival: '2027-01-12', departure: '2027-01-20' }) // back-to-back
  })
  it('click before arrival restarts', () => {
    expect(nextPick({ arrival: '2027-01-15', departure: null }, '2027-01-12', occ, T)).toEqual({ arrival: '2027-01-12', departure: null })
  })
  it('click on the same day restarts with it', () => {
    expect(nextPick({ arrival: '2027-01-15', departure: null }, '2027-01-15', occ, T)).toEqual({ arrival: '2027-01-15', departure: null })
  })
  it('click spanning occupied nights restarts there if valid or is ignored', () => {
    const s = { arrival: '2027-01-15', departure: null }
    expect(nextPick(s, '2027-01-25', occ, T)).toEqual({ arrival: '2027-01-25', departure: null })
    expect(nextPick(s, '2027-01-21', occ, T)).toEqual(s)
  })
  it('both set: new click restarts', () => {
    const s = { arrival: '2027-01-12', departure: '2027-01-15' }
    expect(nextPick(s, '2027-01-17', occ, T)).toEqual({ arrival: '2027-01-17', departure: null })
    expect(nextPick(s, '2027-01-21', occ, T)).toEqual(s)
  })
})
