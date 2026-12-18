import { depositMessage, groupDepositMessage } from './holds'

const exp = '2026-12-20T10:00:00.000Z'
const acc = { iban: 'BG00TEST00000000000000', bankName: 'Банка', company: 'СЛАМАР ЕООД', expiresAt: exp }

describe('payment reference', () => {
  it('single message uses the apartment code, not the check-in date', () => {
    const m = depositMessage({ guestName: 'Иван Петров', property: 'Студио 222', checkIn: '2027-07-10', checkOut: '2027-07-14', amount: 100, code: '222', ...acc })
    expect(m).toContain('Основание: 222.')
    expect(m).not.toContain('Основание: 2027')
    expect(m).toContain('Здравейте, Иван!')
  })
  it('falls back to the check-in date without a code', () => {
    const m = depositMessage({ guestName: 'Иван', property: 'X', checkIn: '2027-07-10', checkOut: '2027-07-14', amount: 100, ...acc })
    expect(m).toContain('Основание: 2027-07-10.')
  })
})

describe('groupDepositMessage', () => {
  const items = [
    { property: 'Студио 222', code: '222', checkIn: '2027-07-10', checkOut: '2027-07-14', total: 400 },
    { property: 'Студио 224', code: '224', checkIn: '2027-07-10', checkOut: '2027-07-14', total: 320 },
  ]
  it('lists both apartments, the total, the shared deposit and one combined code', () => {
    const m = groupDepositMessage({ guestName: 'Мария Иванова', items, deposit: 216, ...acc })
    for (const s of ['Здравейте, Мария!', 'Студио 222', 'Студио 224', 'Обща сума: 720 €', 'общо капаро 216 €', 'BG00TEST00000000000000', 'Основание: 222 и 224.']) expect(m).toContain(s)
    expect(m).not.toContain('Иванова')
  })
  it('omits the total when a price is missing', () => {
    const m = groupDepositMessage({ guestName: 'Мария', items: [items[0], { ...items[1], total: null }], deposit: null, ...acc })
    expect(m).not.toContain('Обща сума')
    expect(m).toContain('уговореното капаро')
  })
})
