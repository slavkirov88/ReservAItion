import { buildYearPicture } from './owner-finance'
import type { FinanceInput } from './finance'

const input: FinanceInput = {
  from: '2027-01-01', to: '2028-01-01',
  properties: [{ id: 'p1', name: 'Студио 1', feePct: 40 }, { id: 'p2', name: 'Студио 2', feePct: 20 }],
  reservations: [
    { propertyId: 'p1', status: 'confirmed', checkIn: '2027-03-10', checkOut: '2027-03-13', totalAmount: 300, paidAmount: 300 },
    { propertyId: 'p2', status: 'confirmed', checkIn: '2027-07-30', checkOut: '2027-08-03', totalAmount: 400, paidAmount: 0 },
  ],
  blocks: [],
  expenses: [{ propertyId: 'p1', date: '2027-03-15', category: 'cleaning', amount: 50 }],
}

describe('buildYearPicture', () => {
  const y = buildYearPicture(input, 2027)
  it('дава 12 месеца', () => expect(y.months.map(m => m.month)).toEqual(Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}`)))
  it('март: приход, разход, чисто и деловете', () => {
    expect(y.months[2]).toMatchObject({ nights: 3, revenue: 300, expenses: 50, net: 250, manager: 100, owner: 150 })
  })
  it('сумата за престой, започнал в юли, е в юли, а нощите се делят', () => {
    expect(y.months[6]).toMatchObject({ revenue: 400, nights: 2, manager: 80, owner: 320 })
    expect(y.months[7]).toMatchObject({ revenue: 0, nights: 2 })
  })
  it('месеци без нищо са нули', () => expect(y.months[0]).toMatchObject({ nights: 0, revenue: 0, owner: 0, manager: 0 }))
  it('годината е сбор от месеците и има ред по имот', () => {
    expect(y.total).toMatchObject({ revenue: 700, expenses: 50, net: 650, manager: 180, owner: 470 })
    expect(y.properties.map(p => p.name)).toEqual(['Студио 1', 'Студио 2'])
    expect(y.months.reduce((s, m) => s + m.owner, 0)).toBe(470)
  })
})
