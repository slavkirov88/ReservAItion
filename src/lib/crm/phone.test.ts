import { normalizePhone } from './phone'

describe('normalizePhone', () => {
  it.each([
    ['0888 123 456', '359888123456'],
    ['+359 888 123 456', '359888123456'],
    ['00359888123456', '359888123456'],
    ['359888123456', '359888123456'],
    ['888123456', '359888123456'],
    ['+49 1521 4931187', '4915214931187'],
  ])('%s -> %s', (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected)
  })

  it('returns null for empty or too short', () => {
    expect(normalizePhone('')).toBeNull()
    expect(normalizePhone(null)).toBeNull()
    expect(normalizePhone(undefined)).toBeNull()
    expect(normalizePhone('12345')).toBeNull()
  })
})
