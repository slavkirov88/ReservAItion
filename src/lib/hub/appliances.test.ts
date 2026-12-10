import { applianceFor, applianceFromRow, parseApplianceBody } from './appliances'

describe('parseApplianceBody', () => {
  it('име задължително, инструкция по избор', () => {
    expect(parseApplianceBody({ name: ' Климатик ' })).toEqual({ ok: true, value: { name: 'Климатик', instructions: '' } })
    expect(parseApplianceBody({ name: '' })).toEqual({ ok: false, error: 'Напиши име на уреда' })
    expect(parseApplianceBody({ name: 'x', instructions: 'а'.repeat(3001) })).toEqual({ ok: false, error: 'Инструкцията е твърде дълга' })
  })
  it('английският е по избор и се пази', () => {
    expect(parseApplianceBody({ name: 'Бойлер', nameEn: 'Water heater' })).toMatchObject({ ok: true, value: { nameEn: 'Water heater' } })
  })
})

describe('applianceFor', () => {
  const a = applianceFromRow({ id: '1', name: 'Бойлер', instructions: 'Ключът е в коридора', name_en: 'Water heater', instructions_en: '', position: 2 })
  it('ред от базата', () => {
    expect(a).toEqual({ id: '1', name: 'Бойлер', instructions: 'Ключът е в коридора', nameEn: 'Water heater', instructionsEn: '', position: 2 })
  })
  it('английски с падане към българския по поле', () => {
    expect(applianceFor(a, 'en')).toEqual({ name: 'Water heater', instructions: 'Ключът е в коридора' })
    expect(applianceFor(a, 'bg')).toEqual({ name: 'Бойлер', instructions: 'Ключът е в коридора' })
  })
})
