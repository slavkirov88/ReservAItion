import { depositAccountKey, pickDepositAccount } from './bank-account'

const t = {
  business_name: 'Студиото До Морето',
  bank_iban: 'BG11MAIN', bank_name: 'Банка А', company_name: 'Управление ЕООД',
  alt_bank_iban: 'BG22ALT', alt_bank_name: 'Банка Б', alt_company_name: 'Лична ЕООД',
}

describe('pickDepositAccount', () => {
  it('main by default, alt when the property says so', () => {
    expect(pickDepositAccount(t, 'main')).toEqual({ iban: 'BG11MAIN', bankName: 'Банка А', company: 'Управление ЕООД' })
    expect(pickDepositAccount(t, 'alt')).toEqual({ iban: 'BG22ALT', bankName: 'Банка Б', company: 'Лична ЕООД' })
  })
  it('never falls back to the other IBAN', () => {
    const r = pickDepositAccount({ ...t, alt_bank_iban: ' ' }, 'alt')
    expect(r.iban).toContain('добави втората сметка')
    expect(pickDepositAccount({ ...t, bank_iban: null }, 'main').iban).toContain('добави IBAN')
  })
  it('recipient falls back to the main company, then the business name', () => {
    expect(pickDepositAccount({ ...t, alt_company_name: null }, 'alt').company).toBe('Управление ЕООД')
    expect(pickDepositAccount({ ...t, company_name: null }, 'main').company).toBe('Студиото До Морето')
  })
})

describe('depositAccountKey', () => {
  it('only alt is alt', () => {
    expect(depositAccountKey('alt')).toBe('alt')
    expect(depositAccountKey('main')).toBe('main')
    expect(depositAccountKey(null)).toBe('main')
    expect(depositAccountKey('x')).toBe('main')
  })
})
