import { parseSeasonRatesBody } from './season-rates-body'

const A = '123e4567-e89b-42d3-a456-426614174000'
const B = '123e4567-e89b-42d3-a456-426614174001'

describe('parseSeasonRatesBody', () => {
  it('приема редове; уикендът е по избор', () => {
    expect(parseSeasonRatesBody({ rates: [{ seasonId: A, nightlyRate: 90, weekendRate: 110 }, { seasonId: B, nightlyRate: 70 }] }))
      .toEqual({ ok: true, value: [{ seasonId: A, nightlyRate: 90, weekendRate: 110 }, { seasonId: B, nightlyRate: 70, weekendRate: null }] })
  })
  it('празен списък е валиден (изчиства всичко)', () => {
    expect(parseSeasonRatesBody({ rates: [] })).toEqual({ ok: true, value: [] })
  })
  it('отхвърля лош id, лоша сума, дубликат, над 100, не-обект', () => {
    expect(parseSeasonRatesBody({ rates: [{ seasonId: 'x', nightlyRate: 1 }] }).ok).toBe(false)
    expect(parseSeasonRatesBody({ rates: [{ seasonId: A, nightlyRate: -1 }] }).ok).toBe(false)
    expect(parseSeasonRatesBody({ rates: [{ seasonId: A, nightlyRate: 1.234 }] }).ok).toBe(false)
    expect(parseSeasonRatesBody({ rates: [{ seasonId: A, nightlyRate: 1 }, { seasonId: A, nightlyRate: 2 }] }).ok).toBe(false)
    expect(parseSeasonRatesBody({ rates: Array.from({ length: 101 }, () => ({ seasonId: A, nightlyRate: 1 })) }).ok).toBe(false)
    expect(parseSeasonRatesBody(null).ok).toBe(false)
    expect(parseSeasonRatesBody({}).ok).toBe(false)
  })
})
