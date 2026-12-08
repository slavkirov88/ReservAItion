import { parseSplitExpenseBody, splitEqualCents, splitNote } from './expense-split'

const id = (n: number) => `123e4567-e89b-42d3-a456-42661417400${n}`
const base = { propertyIds: [id(0), id(1)], date: '2027-06-10', category: 'cleaning', totalAmount: 100 }

describe('splitEqualCents', () => {
  it('равни части', () => expect(splitEqualCents(9000, 3)).toEqual([3000, 3000, 3000]))
  it('остатъкът отива по 1 цент на първите', () => {
    expect(splitEqualCents(10000, 3)).toEqual([3334, 3333, 3333])
    expect(splitEqualCents(5, 3)).toEqual([2, 2, 1])
    expect(splitEqualCents(2, 5)).toEqual([1, 1, 0, 0, 0])
  })
  it('сборът е точен', () => {
    for (const [t, n] of [[12345, 7], [1, 50], [99999999, 13]]) expect(splitEqualCents(t, n).reduce((a, b) => a + b, 0)).toBe(t)
  })
  it('невалидни входове дават []', () => {
    expect(splitEqualCents(100, 0)).toEqual([])
    expect(splitEqualCents(0, 3)).toEqual([])
    expect(splitEqualCents(-5, 3)).toEqual([])
    expect(splitEqualCents(10.5, 3)).toEqual([])
  })
})

describe('parseSplitExpenseBody', () => {
  it('валидно тяло', () => {
    const r = parseSplitExpenseBody(base)
    expect(r.ok && r.value.note).toBe('')
  })
  it('отхвърля повторения, лош uuid, празен и над 50 списък', () => {
    expect(parseSplitExpenseBody({ ...base, propertyIds: [id(0), id(0)] }).ok).toBe(false)
    expect(parseSplitExpenseBody({ ...base, propertyIds: ['x'] }).ok).toBe(false)
    expect(parseSplitExpenseBody({ ...base, propertyIds: [] }).ok).toBe(false)
    const many = Array.from({ length: 51 }, (_, i) => `123e4567-e89b-42d3-a456-${String(i).padStart(12, '0')}`)
    expect(parseSplitExpenseBody({ ...base, propertyIds: many }).ok).toBe(false)
  })
  it('отхвърля сума 0, 3 знака, дата и категория', () => {
    expect(parseSplitExpenseBody({ ...base, totalAmount: 0 }).ok).toBe(false)
    expect(parseSplitExpenseBody({ ...base, totalAmount: 1.234 }).ok).toBe(false)
    expect(parseSplitExpenseBody({ ...base, date: '2027-02-30' }).ok).toBe(false)
    expect(parseSplitExpenseBody({ ...base, category: 'beer' }).ok).toBe(false)
  })
})

describe('splitNote', () => {
  it('форматира бележката', () => {
    expect(splitNote('Чистачка', 10000, 3)).toBe('Чистачка · разпределено от общо 100,00 € между 3 имота')
    expect(splitNote('', 10050, 2)).toBe('разпределено от общо 100,50 € между 2 имота')
  })
  it('реже до 500 знака', () => expect(splitNote('x'.repeat(500), 100, 2).length).toBe(500))
})
