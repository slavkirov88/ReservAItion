import { money, moneyNullable, moneyOptional } from './money'

describe('money', () => {
  it('приема валидни суми', () => {
    for (const v of [0, 1, 12.5, 12.34, 0.1, 19.99, 1_000_000]) expect(money.safeParse(v).success).toBe(true)
  })
  it('отхвърля отрицателни, над тавана, повече от 2 знака и не-числа', () => {
    for (const v of [-1, -0.01, 1_000_000.01, 12.345, 0.001, NaN, Infinity, '12', null, undefined]) {
      expect(money.safeParse(v).success).toBe(false)
    }
  })
  it('вариантите optional и nullable', () => {
    expect(moneyOptional.safeParse(undefined).success).toBe(true)
    expect(moneyOptional.safeParse(null).success).toBe(false)
    expect(moneyNullable.safeParse(null).success).toBe(true)
    expect(moneyNullable.safeParse(undefined).success).toBe(true)
    expect(moneyNullable.safeParse(12.345).success).toBe(false)
  })
})
