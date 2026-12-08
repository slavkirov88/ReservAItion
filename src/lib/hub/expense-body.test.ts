import { parseExpenseBody } from './expense-body'

const base = { propertyId: '123e4567-e89b-42d3-a456-426614174000', date: '2027-06-10', category: 'cleaning', amount: 25.5 }

describe('parseExpenseBody', () => {
  it('приема валидно тяло, note по подразбиране ""', () => {
    const r = parseExpenseBody(base)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toEqual({ ...base, note: '' })
  })
  it('отхвърля лош uuid, нереална дата и формат на дата', () => {
    expect(parseExpenseBody({ ...base, propertyId: 'x' }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, date: '2027-02-30' }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, date: '10.06.2027' }).ok).toBe(false)
  })
  it('отхвърля непозната категория', () => {
    expect(parseExpenseBody({ ...base, category: 'beer' }).ok).toBe(false)
  })
  it('сума: над 0, най-много 2 знака, до тавана', () => {
    expect(parseExpenseBody({ ...base, amount: 0 }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, amount: -3 }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, amount: 1.234 }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, amount: 1_000_001 }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, amount: '5' }).ok).toBe(false)
    expect(parseExpenseBody({ ...base, amount: 0.01 }).ok).toBe(true)
  })
  it('бележка до 500 знака', () => {
    expect(parseExpenseBody({ ...base, note: 'x'.repeat(500) }).ok).toBe(true)
    expect(parseExpenseBody({ ...base, note: 'x'.repeat(501) }).ok).toBe(false)
  })
  it('отхвърля не-обект', () => {
    expect(parseExpenseBody(null).ok).toBe(false)
  })
})
