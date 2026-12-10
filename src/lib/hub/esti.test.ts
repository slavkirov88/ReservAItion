import { contentFromDb } from './guest-page-content'
import { buildGuestView, type GuestViewInput } from './guest-page-view'
import { countryName, parseEstiSubmission, personFromRow, personToRow } from './esti-guest'
import { estiStatus } from './esti-status'
import { buildEstiFile, buildXlsx, crc32, dmyTime, estiCells, ESTI_HEADERS, pickTime } from './esti-export'

const bgGuest = { firstName: ' Иван ', lastName: 'Петров', birthDate: '1985-03-02', sex: 'M', citizenship: 'BG' }
const deGuest = { firstName: 'Anna', lastName: 'Müller', birthDate: '1990-11-30', sex: 'F', citizenship: 'de', docType: 'passport', docNumber: 'c01x 00t47' }

describe('parseEstiSubmission', () => {
  it('приема българин с 4 полета и чужденец с документ', () => {
    const r = parseEstiSubmission({ persons: [bgGuest, deGuest] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.persons[0]).toEqual({ firstName: 'Иван', lastName: 'Петров', birthDate: '1985-03-02', sex: 'M', citizenship: 'BG', docType: null, docNumber: null })
    expect(r.persons[1]).toMatchObject({ citizenship: 'DE', docType: 'passport', docNumber: 'C01X00T47' })
  })
  it('българинът няма документ, дори да е подаден', () => {
    const r = parseEstiSubmission({ persons: [{ ...bgGuest, docType: 'passport', docNumber: '123' }] })
    expect(r.ok && r.persons[0].docNumber).toBeNull()
  })
  it('чужденец без документ: грешка на правилното поле', () => {
    const r = parseEstiSubmission({ persons: [bgGuest, { ...deGuest, docNumber: '' }] })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors).toContainEqual({ person: 1, field: 'docNumber', code: 'required' })
  })
  it('азбука: чужденец на латиница, българин на кирилица', () => {
    const a = parseEstiSubmission({ persons: [{ ...deGuest, firstName: 'Анна' }] })
    expect(!a.ok && a.errors[0]).toEqual({ person: 0, field: 'firstName', code: 'latin' })
    const b = parseEstiSubmission({ persons: [{ ...bgGuest, lastName: 'Petrov' }] })
    expect(!b.ok && b.errors[0]).toEqual({ person: 0, field: 'lastName', code: 'cyrillic' })
  })
  it('невалидни дата, държава, пол и брой', () => {
    const r = parseEstiSubmission({ persons: [{ ...bgGuest, birthDate: '2001-02-30', citizenship: 'ZZ', sex: '' }] })
    expect(r.ok).toBe(false)
    if (r.ok) return
    const codes = r.errors.map((e) => `${e.field}:${e.code}`)
    expect(codes).toEqual(expect.arrayContaining(['birthDate:bad_date', 'citizenship:bad_country', 'sex:required']))
    expect(parseEstiSubmission({ persons: [] })).toEqual({ ok: false, errors: [{ person: null, field: null, code: 'no_persons' }] })
    expect(parseEstiSubmission({ persons: Array(21).fill(bgGuest) }).ok).toBe(false)
    expect(parseEstiSubmission({ persons: [{ ...bgGuest, birthDate: '2999-01-01' }] }).ok).toBe(false)
  })
  it('ред в базата и обратно', () => {
    const r = parseEstiSubmission({ persons: [deGuest] })
    if (!r.ok) throw new Error('bad')
    expect(personFromRow(personToRow(r.persons[0], 0))).toEqual(r.persons[0])
  })
  it('имена на държави', () => {
    expect(countryName('DE', 'bg')).toBe('Германия')
    expect(countryName('DE', 'en')).toBe('Germany')
  })
})

describe('estiStatus', () => {
  const s = { enabled: true, expected: 3, count: 0, exportedCount: 0, submittedAt: null, unlockedAt: null }
  it('изключено, липсва, отключено', () => {
    expect(estiStatus({ ...s, enabled: false })).toEqual({ kind: 'off' })
    expect(estiStatus(s)).toMatchObject({ kind: 'missing', label: 'ЕСТИ липсва' })
    expect(estiStatus({ ...s, unlockedAt: 'x' })).toMatchObject({ kind: 'unlocked' })
  })
  it('по-малко гости от резервацията е предупреждение', () => {
    expect(estiStatus({ ...s, count: 2, submittedAt: 'x' })).toMatchObject({ kind: 'partial', label: 'ЕСТИ 2/3', warn: 'Регистрирани 2 от 3 гости' })
  })
  it('готово и подадено', () => {
    expect(estiStatus({ ...s, count: 3, submittedAt: 'x' })).toMatchObject({ kind: 'done', label: 'ЕСТИ ✓', exported: false })
    expect(estiStatus({ ...s, count: 3, exportedCount: 3, submittedAt: 'x' })).toMatchObject({ label: 'ЕСТИ ✓ подадено', exported: true })
    expect(estiStatus({ ...s, expected: null, count: 1, submittedAt: 'x' })).toMatchObject({ kind: 'done' })
  })
})

describe('buildGuestView с ЕСТИ', () => {
  const base: GuestViewInput = {
    status: 'confirmed', checkIn: '2027-07-10', checkOut: '2027-07-14', guestName: 'Иван', propertyName: 'Ап. 5', place: null,
    total: null, paid: null, holdExpiresAt: null, content: contentFromDb({ entrance: 'Код 4821', wifiPassword: 'pw1' }),
    contentEn: contentFromDb({}), lang: 'bg', today: '2027-07-09',
  }
  it('в прозореца, без регистрация: кодът не излиза', () => {
    const v = buildGuestView({ ...base, esti: { required: true, cleared: false } })
    if (v.state !== 'ok') throw new Error('inactive')
    expect(v.accessState).toBe('register')
    expect(v.access).toBeNull()
    expect(v.registration).toEqual({ required: true, cleared: false })
    expect(JSON.stringify(v)).not.toContain('4821')
    expect(JSON.stringify(v)).not.toContain('pw1')
  })
  it('след регистрацията кодът се показва', () => {
    const v = buildGuestView({ ...base, esti: { required: true, cleared: true } })
    if (v.state !== 'ok') throw new Error('inactive')
    expect(v.accessState).toBe('shown')
    expect(v.access?.entrance).toBe('Код 4821')
  })
  it('формата се показва рано, а без ЕСТИ нищо не се променя', () => {
    const early = buildGuestView({ ...base, today: '2027-07-01', esti: { required: true, cleared: false } })
    expect(early.state === 'ok' && early.accessState).toBe('later')
    expect(early.state === 'ok' && early.registration).toEqual({ required: true, cleared: false })
    const off = buildGuestView(base)
    expect(off.state === 'ok' && off.accessState).toBe('shown')
    expect(off.state === 'ok' && off.registration).toBeNull()
  })
  it('задържана резервация няма форма', () => {
    const v = buildGuestView({ ...base, status: 'hold', esti: { required: true, cleared: false } })
    expect(v.state === 'ok' && v.registration).toBeNull()
  })
})

describe('esti-export', () => {
  it('час от свободен текст', () => {
    expect(pickTime('след 15:00 ч.', '14:00')).toBe('15:00')
    expect(pickTime('до 9.30', '11:00')).toBe('09:30')
    expect(pickTime('', '11:00')).toBe('11:00')
    expect(dmyTime('2027-07-10', '14:00')).toBe('10.07.2027 14:00')
  })
  it('колони в реда на шаблона', () => {
    const cells = estiCells({
      person: { firstName: 'Anna', lastName: 'Müller', birthDate: '1990-11-30', sex: 'F', citizenship: 'DE', docType: 'passport', docNumber: 'C01X' },
      checkIn: '2027-07-10', checkOut: '2027-07-14', checkInTime: '15:00', checkOutTime: '11:00', floor: '2', room: '5',
    })
    expect(cells).toHaveLength(ESTI_HEADERS.length)
    expect(cells).toEqual(['10.07.2027 15:00', '14.07.2027 11:00', 'Германия', '', 'Anna', '', 'Müller', '2', '5', 'Паспорт', 'C01X'])
  })
  it('crc32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('xlsx е валиден zip с листа и съдържанието', () => {
    const bytes = buildXlsx([['А & <б>', ''], ['x', 'y']])
    const view = new DataView(bytes.buffer)
    expect(view.getUint32(0, true)).toBe(0x04034b50)
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50)
    expect(view.getUint16(bytes.length - 22 + 10, true)).toBe(5)
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('<sheet name="Records"')
    expect(text).toContain('А &amp; &lt;б&gt;')
    expect(text).toContain('<c r="B2" t="inlineStr">')
    expect(text).not.toContain('<c r="B1"')
    const file = new TextDecoder().decode(buildEstiFile([]))
    expect(file).toContain('Номер на документ')
  })
})
