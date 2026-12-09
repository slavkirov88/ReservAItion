import { STATUS_CLASS, STATUS_LABEL, formatEur, statusClass, statusLabel, type StatusKey } from './status'

describe('status map', () => {
  it('has class and label for every key', () => {
    for (const k of Object.keys(STATUS_CLASS) as StatusKey[]) {
      expect(STATUS_LABEL[k]).toBeTruthy()
    }
    expect(Object.keys(STATUS_LABEL).sort()).toEqual(Object.keys(STATUS_CLASS).sort())
  })
  it('maps colors as specified', () => {
    expect(statusClass('direct')).toContain('emerald')
    expect(statusClass('confirmed')).toContain('emerald')
    expect(statusClass('hold')).toContain('amber')
    expect(statusClass('booking')).toContain('blue')
    expect(statusClass('airbnb')).toContain('rose')
    expect(statusClass('closed')).toContain('zinc')
    expect(statusClass('blocked')).toContain('zinc')
    expect(statusClass('problem')).toContain('red')
  })
  it('labels cancelled and expired in Bulgarian', () => {
    expect(statusLabel('cancelled')).toBe('Отказана')
    expect(statusLabel('expired')).toBe('Изтекла')
  })
  it('falls back to gray for unknown', () => {
    expect(statusClass('nope')).toContain('zinc')
    expect(statusLabel('nope')).toBe('nope')
    expect(statusLabel('hold')).toBe('Задържана')
  })
})

describe('formatEur', () => {
  it('formats with comma and euro', () => {
    expect(formatEur(1234.5)).toBe('1234,50 €')
    expect(formatEur(0)).toBe('0,00 €')
  })
  it('formats negatives with minus', () => {
    expect(formatEur(-20)).toBe('-20,00 €')
    expect(formatEur(-0.001)).toBe('0,00 €')
  })
})
