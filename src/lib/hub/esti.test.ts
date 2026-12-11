import { contentFromDb } from './guest-page-content'
import { buildGuestView, type GuestViewInput } from './guest-page-view'
import { countryName, egnInfo, parseEstiSubmission, personFromRow, personToRow } from './esti-guest'
import { estiStatus } from './esti-status'
import { buildEstiFile, crc32, estiCells, estiCountry, estiNights, excelSerial, unzipFiles, type EstiExportRow } from './esti-export'

const bgGuest = { firstName: ' Иван ', lastName: 'Петров', birthDate: '1985-03-02', sex: 'M', citizenship: 'BG', egn: '8503021226' }
const deGuest = { firstName: 'Anna', lastName: 'Müller', birthDate: '1990-11-30', sex: 'F', citizenship: 'de', docType: 'passport', docNumber: 'c01x 00t47' }

describe('parseEstiSubmission', () => {
  it('приема българин с ЕГН и чужденец с документ', () => {
    const r = parseEstiSubmission({ persons: [bgGuest, deGuest] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.persons[0]).toEqual({ firstName: 'Иван', lastName: 'Петров', birthDate: '1985-03-02', sex: 'M', citizenship: 'BG', egn: '8503021226', docType: null, docNumber: null })
    expect(r.persons[1]).toMatchObject({ citizenship: 'DE', egn: null, docType: 'passport', docNumber: 'C01X00T47' })
  })
  it('ЕГН: задължително, контролна цифра, съвпадение с датата и пола', () => {
    const codeOf = (g: object) => { const r = parseEstiSubmission({ persons: [g] }); return r.ok ? null : r.errors.find(e => e.field === 'egn')?.code }
    expect(codeOf({ ...bgGuest, egn: '' })).toBe('required')
    expect(codeOf({ ...bgGuest, egn: '8503021227' })).toBe('bad_egn')
    expect(codeOf({ ...bgGuest, egn: '8503021231' })).toBe('egn_mismatch') // жена
    expect(codeOf({ ...bgGuest, birthDate: '1985-03-03' })).toBe('egn_mismatch')
    expect(codeOf(bgGuest)).toBeNull()
  })
  it('egnInfo: века и пола', () => {
    expect(egnInfo('8503021226')).toEqual({ birthDate: '1985-03-02', sex: 'M' })
    expect(egnInfo('8503021231')).toEqual({ birthDate: '1985-03-02', sex: 'F' })
    expect(egnInfo('0545123453')).toEqual({ birthDate: '2005-05-12', sex: 'F' })
    expect(egnInfo('9962310013')).toBeNull() // месец 22 не съществува
    expect(egnInfo('85030212')).toBeNull()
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
  it('изтрити данни след 30 дни', () => {
    expect(estiStatus({ ...s, count: 0, submittedAt: 'x', purgedAt: 'y' })).toEqual({ kind: 'purged', label: 'ЕСТИ: данните са изтрити', warn: null, exported: true })
    expect(estiStatus({ ...s, enabled: false, purgedAt: 'y' })).toEqual({ kind: 'off' })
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
  const row: EstiExportRow = {
    regNo: 7,
    person: { firstName: 'Anna', lastName: 'Müller', birthDate: '1990-11-30', sex: 'F', citizenship: 'DE', egn: null, docType: 'passport', docNumber: 'C01X' },
    checkIn: '2027-07-10', checkOut: '2027-07-14', floor: '2', room: '5А', pricePerNight: 33.333,
  }
  const text = (b: Uint8Array) => Object.fromEntries(unzipFiles(b).map(f => [f.name, new TextDecoder().decode(f.data)]))

  it('дата като число на Excel и нощувки', () => {
    expect(excelSerial('1900-03-01')).toBe(61)
    expect(excelSerial('2027-01-03')).toBe(46390)
    expect(estiNights('2027-07-10', '2027-07-14')).toBe(4)
    expect(estiNights('2027-07-10', '2027-07-10')).toBe(1)
  })
  it('държавите са с имената на ЕСТИ', () => {
    expect(estiCountry('BG')).toBe('България')
    expect(estiCountry('US')).toBe('САЩ')
    expect(estiCountry('MK')).toBe('Северна Македония')
  })
  it('клетките на реда в колоните на образеца v4.0', () => {
    const cells = estiCells(row)
    expect(cells.map(c => c.col).join('')).toBe('ABEGHIJKLMNOQTUV')
    expect(cells).toContainEqual({ col: 'A', style: 19, num: 7 })
    expect(cells).toContainEqual({ col: 'H', style: 42, num: excelSerial('1990-11-30') })
    expect(cells).toContainEqual({ col: 'I', style: 21, text: 'Жена' })
    expect(cells).toContainEqual({ col: 'L', style: 21, text: 'Германия' })
    expect(cells).toContainEqual({ col: 'U', style: 22, num: 33.33 })
    const bg = estiCells({ ...row, floor: 'партер', person: { ...row.person, citizenship: 'BG', egn: '8503021226', docType: null, docNumber: null } })
    expect(bg).toContainEqual({ col: 'D', style: 20, text: '8503021226' })
    expect(bg.map(c => c.col)).not.toContain('J')
    expect(bg.map(c => c.col)).not.toContain('M')
  })
  it('crc32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('файлът е образецът с УИН и гостите', () => {
    const bytes = buildEstiFile('ПИ-0ДУ-А1Ч-А0', [row, { ...row, regNo: 8, person: { ...row.person, firstName: 'A & <b>' } }])
    expect(new DataView(bytes.buffer).getUint32(0, true)).toBe(0x04034b50)
    const parts = text(bytes)
    expect(parts['xl/workbook.xml']).toContain('<sheet name="Регистър"')
    const sst = parts['xl/sharedStrings.xml']
    const strings = [...sst.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => m[1].replace(/<[^>]+>/g, ''))
    const sid = (t: string) => strings.indexOf(t)
    expect(sid('ПИ-0ДУ-А1Ч-А0')).toBeGreaterThan(0)
    expect(sst).toContain('A &amp; &lt;b&gt;')
    expect(parts['xl/worksheets/sheet1.xml']).toContain(`<c r="A6" s="25" t="s"><v>${sid('ПИ-0ДУ-А1Ч-А0')}</v></c>`)
    const reg = parts['xl/worksheets/sheet2.xml']
    expect(reg).toContain(`<c r="A2" s="19"><v>7</v></c><c r="B2" s="42"><v>${excelSerial('2027-07-10')}</v></c>`)
    expect(reg).toContain(`<c r="A3" s="19"><v>8</v></c>`)
    expect(reg).toMatch(/<c r="S2" s="24"><f>IF\(.*?<\/f><v>4<\/v><\/c><c r="T2" s="21" t="s">/)
    expect(reg).toMatch(/<c r="S3" s="24"><f t="shared" ref="S3:S66" si="0">.*?<\/f><v>4<\/v><\/c>/)
    expect(reg).toContain('<c r="S4" s="24" t="str"><f t="shared" si="0"/><v/></c>') // празните редове са както в образеца
    const count = sst.match(/uniqueCount="(\d+)"/)?.[1]
    expect(Number(count)).toBe(strings.length)
  })
  it('без УИН няма файл', () => {
    expect(() => buildEstiFile(' ', [row])).toThrow('УИН')
  })
})
