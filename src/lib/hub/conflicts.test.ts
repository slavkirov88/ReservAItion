import { findConflicts, conflictMessage } from './conflicts'
import type { OccupancyItem } from './types'

const mk = (source: OccupancyItem['source'], refId: string, start: string, end: string, label = 'x'): OccupancyItem =>
  ({ source, refId, start, end, label })

describe('findConflicts', () => {
  it('finds a Booking block overlapping a direct reservation', () => {
    const c = findConflicts([mk('direct', 'r1', '2026-07-10', '2026-07-14', 'Иван'), mk('booking', 'e1', '2026-07-12', '2026-07-15')])
    expect(c).toHaveLength(1)
    expect(c[0].key).toBe('booking:e1|direct:r1')
  })
  it('back-to-back stays are not conflicts', () => {
    expect(findConflicts([mk('direct', 'r1', '2026-07-10', '2026-07-14'), mk('airbnb', 'e1', '2026-07-14', '2026-07-16')])).toEqual([])
  })
  it('Booking vs Airbnb overlap is a conflict', () => {
    expect(findConflicts([mk('booking', 'a', '2026-08-01', '2026-08-05'), mk('airbnb', 'b', '2026-08-03', '2026-08-06')])).toHaveLength(1)
  })
  it('two manual blocks overlapping are fine', () => {
    expect(findConflicts([mk('manual', 'a', '2026-08-01', '2026-08-05'), mk('manual', 'b', '2026-08-03', '2026-08-06')])).toEqual([])
  })
  it('a manual block over a reservation is a conflict', () => {
    expect(findConflicts([mk('manual', 'a', '2026-08-01', '2026-08-05'), mk('direct', 'b', '2026-08-03', '2026-08-06')])).toHaveLength(1)
  })
})

describe('conflictMessage', () => {
  it('names the property, dates and both sources', () => {
    const [c] = findConflicts([mk('direct', 'r1', '2026-07-10', '2026-07-14', 'Иван'), mk('booking', 'e1', '2026-07-12', '2026-07-15')])
    const m = conflictMessage('Студио 1', c)
    expect(m).toContain('Студио 1')
    expect(m).toContain('Booking')
    expect(m).toContain('Иван')
    expect(m).toContain('2026-07-12')
  })
})
