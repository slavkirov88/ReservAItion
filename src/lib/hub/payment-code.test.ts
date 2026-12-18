import { joinCodes, paymentCodeOf, splitDeposit } from './payment-code'

describe('paymentCodeOf', () => {
  it('uses the own code first', () => expect(paymentCodeOf('Студио 222', ' А7 ')).toBe('А7'))
  it('takes the last number from the name', () => {
    expect(paymentCodeOf('Студио 222')).toBe('222')
    expect(paymentCodeOf('Апартамент 11, ет. 3')).toBe('3')
  })
  it('falls back to the name without digits', () => expect(paymentCodeOf('  Градина  ')).toBe('Градина'))
})

describe('joinCodes', () => {
  it('joins in Bulgarian', () => {
    expect(joinCodes(['222'])).toBe('222')
    expect(joinCodes(['222', '224'])).toBe('222 и 224')
    expect(joinCodes(['222', '224', '226'])).toBe('222, 224 и 226')
  })
  it('drops empty and repeated codes', () => {
    expect(joinCodes(['222', '', '222', '224'])).toBe('222 и 224')
    expect(joinCodes([])).toBe('')
  })
})

describe('splitDeposit', () => {
  it('splits in proportion to totals and sums exactly', () => {
    const parts = splitDeposit(100, [300, 100])
    expect(parts).toEqual([75, 25])
    const odd = splitDeposit(100, [100, 100, 100])
    expect(Math.round(odd.reduce((a, b) => a + b, 0) * 100)).toBe(10000)
  })
  it('splits equally when a total is missing', () => expect(splitDeposit(60, [null, 200])).toEqual([30, 30]))
  it('handles empty', () => expect(splitDeposit(50, [])).toEqual([]))
})
