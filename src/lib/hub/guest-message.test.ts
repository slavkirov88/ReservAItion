import { buildGroupGuestMessage, buildGuestMessage } from './guest-message'

const base = {
  guestName: 'Иван Петров', propertyName: 'Студио 1', city: 'Созопол',
  checkIn: '2026-12-20', checkOut: '2026-12-22', total: 200, paid: 50, status: 'confirmed',
}

describe('buildGuestMessage', () => {
  it('includes property, city, dates, nights, total, paid and remaining', () => {
    const m = buildGuestMessage(base)
    expect(m).toContain('Здравейте, Иван!')
    expect(m).not.toContain('Петров')
    expect(m).toContain('Студио 1, Созопол')
    expect(m).toContain('20.12.2026')
    expect(m).toContain('22.12.2026')
    expect(m).toContain('2 нощувки')
    expect(m).toContain('200,00 €')
    expect(m).toContain('50,00 €')
    expect(m).toContain('150,00 €')
  })
  it('shows deposit and remaining after deposit when nothing is paid yet', () => {
    const m = buildGuestMessage({ ...base, paid: 0, deposit: 60 })
    expect(m).toContain('Капаро за плащане: 60,00 €')
    expect(m).toContain('Остава след капаро: 140,00 €')
    expect(m).not.toContain('Остава за плащане')
  })
  it('says paid in full when nothing remains', () => {
    const m = buildGuestMessage({ ...base, paid: 200 })
    expect(m).toContain('платена изцяло')
    expect(m).not.toContain('Остава')
  })
  it('uses singular for one night and omits city when missing', () => {
    const m = buildGuestMessage({ ...base, checkOut: '2026-12-21', city: null })
    expect(m).toContain('1 нощувка')
    expect(m).toContain('Студио 1\n')
  })
  it('omits money lines when total is unknown', () => {
    const m = buildGuestMessage({ ...base, total: null, paid: null })
    expect(m).not.toContain('€')
  })
  it('wording differs for a hold', () => {
    expect(buildGuestMessage({ ...base, status: 'hold' })).toContain('Задържах')
    expect(buildGuestMessage(base)).toContain('потвърждавам')
  })
  it('has no placeholders', () => {
    expect(buildGuestMessage(base)).not.toMatch(/[{}\[\]]|undefined|null/)
  })
})

describe('buildGroupGuestMessage', () => {
  it('lists every apartment with the combined total', () => {
    const m = buildGroupGuestMessage({
      guestName: 'Мария Иванова',
      items: [
        { propertyName: 'Студио 222', checkIn: '2027-07-10', checkOut: '2027-07-14', total: 400 },
        { propertyName: 'Студио 224', checkIn: '2027-07-10', checkOut: '2027-07-14', total: 320 },
      ],
    })
    for (const s of ['Здравейте, Мария!', 'Студио 222', 'Студио 224', '4 нощувки', '720,00 €']) expect(m).toContain(s)
    expect(m).not.toContain('Иванова')
  })
})
