import { EMPTY_CONTENT, contentFromDb, parseGuestContent } from './guest-page-content'
import { buildGuestView, chooseLang, type GuestViewInput } from './guest-page-view'
import { isGuestToken, newGuestToken } from './guest-token'
import { translateContent } from './guest-translate'

const bg = contentFromDb({
  checkInTime: 'след 15:00', entrance: 'Код 4821', wifiName: 'Net', wifiPassword: 'pw1', parking: 'Пред входа', rules: 'Без шум след 22:00',
  phone: '+359 888 000 000', faq: [{ q: 'Има ли климатик?', a: 'Да.' }],
})
const en = contentFromDb({ entrance: 'Code 4821', rules: 'No noise after 10pm', faq: [{ q: 'Is there AC?', a: 'Yes.' }] })

const base: GuestViewInput = {
  status: 'confirmed', checkIn: '2027-07-10', checkOut: '2027-07-14', guestName: 'Иван Петров', propertyName: 'Апартамент 5', place: 'Созопол',
  total: 400, paid: 150, holdExpiresAt: null, content: bg, contentEn: en, lang: 'bg', today: '2027-07-01',
}

describe('parseGuestContent', () => {
  it('приема празно и подрязва', () => {
    const r = parseGuestContent({ rules: '  тихо  ', faq: [{ q: ' a ', a: ' b ' }, { q: '', a: '' }] })
    expect(r.ok && r.value.rules).toBe('тихо')
    expect(r.ok && r.value.faq).toEqual([{ q: 'a', a: 'b' }])
    expect(parseGuestContent({}).ok).toBe(true)
  })
  it('отказва прекалено дълъг текст и повече от 20 въпроса', () => {
    expect(parseGuestContent({ rules: 'x'.repeat(3001) }).ok).toBe(false)
    expect(parseGuestContent({ faq: Array.from({ length: 21 }, () => ({ q: 'a', a: 'b' })) }).ok).toBe(false)
  })
  it('contentFromDb прави невалидното празно', () => {
    expect(contentFromDb({ rules: 5 })).toEqual(EMPTY_CONTENT)
    expect(contentFromDb(null)).toEqual(EMPTY_CONTENT)
  })
})

describe('guest token', () => {
  it('е 32 знака и различен всеки път', () => {
    const a = newGuestToken(); const b = newGuestToken()
    expect(a).toHaveLength(32)
    expect(a).not.toBe(b)
    expect(isGuestToken(a)).toBe(true)
  })
  it('отхвърля къси и странни стойности', () => {
    expect(isGuestToken('abc')).toBe(false)
    expect(isGuestToken('../'.repeat(20))).toBe(false)
    expect(isGuestToken(undefined)).toBe(false)
  })
})

describe('buildGuestView', () => {
  it('потвърдена, но рано: без код, Wi-Fi и паркинг', () => {
    const v = buildGuestView(base)
    expect(v.state).toBe('ok')
    if (v.state !== 'ok') return
    expect(v.accessState).toBe('later')
    expect(v.access).toBeNull()
    expect(JSON.stringify(v)).not.toContain('4821')
    expect(JSON.stringify(v)).not.toContain('pw1')
    expect(v.info?.rules).toBe('Без шум след 22:00')
    expect(v.firstName).toBe('Иван')
    expect(v.money).toEqual({ total: 400, paid: 150, left: 250 })
    expect(v.nights).toBe(4)
  })
  it('1 ден преди пристигане кодът се показва, а на ден 9 юли още не', () => {
    const early = buildGuestView({ ...base, today: '2027-07-08' })
    const edge = buildGuestView({ ...base, today: '2027-07-09' })
    expect(early.state === 'ok' && early.accessState).toBe('later')
    expect(edge.state === 'ok' && edge.access?.entrance).toBe('Код 4821')
    expect(edge.state === 'ok' && edge.access?.wifiPassword).toBe('pw1')
  })
  it('в деня на напускане още се вижда, после е неактивна', () => {
    expect(buildGuestView({ ...base, today: '2027-07-14' }).state).toBe('ok')
    expect(buildGuestView({ ...base, today: '2027-07-15' }).state).toBe('inactive')
  })
  it('задържана: без инструкции и без достъп, с краен срок', () => {
    const v = buildGuestView({ ...base, status: 'hold', holdExpiresAt: '2027-07-02T10:00:00Z', today: '2027-07-09' })
    expect(v.state === 'ok' && v.info).toBeNull()
    expect(v.state === 'ok' && v.access).toBeNull()
    expect(v.state === 'ok' && v.accessState).toBe('none')
    expect(v.state === 'ok' && v.holdUntil).toBe('2027-07-02T10:00:00Z')
  })
  it('отказана или изтекла е неактивна', () => {
    expect(buildGuestView({ ...base, status: 'cancelled' }).state).toBe('inactive')
    expect(buildGuestView({ ...base, status: 'expired' }).state).toBe('inactive')
  })
  it('английски: превод където има, иначе българско; Wi-Fi остава същото', () => {
    const v = buildGuestView({ ...base, lang: 'en', today: '2027-07-10' })
    if (v.state !== 'ok') throw new Error('expected ok')
    expect(v.info?.rules).toBe('No noise after 10pm')
    expect(v.info?.checkInTime).toBe('след 15:00')
    expect(v.info?.faq).toEqual([{ q: 'Is there AC?', a: 'Yes.' }])
    expect(v.access?.entrance).toBe('Code 4821')
    expect(v.access?.wifiName).toBe('Net')
  })
  it('въпросите падат към българските, ако броят не съвпада', () => {
    const v = buildGuestView({ ...base, lang: 'en', contentEn: contentFromDb({ faq: [] }) })
    expect(v.state === 'ok' && v.info?.faq).toEqual([{ q: 'Има ли климатик?', a: 'Да.' }])
  })
  it('остава за плащане не става отрицателно; без обща сума няма суми', () => {
    const over = buildGuestView({ ...base, paid: 500 })
    expect(over.state === 'ok' && over.money?.left).toBe(0)
    expect((buildGuestView({ ...base, total: null }) as { money: unknown }).money).toBeNull()
  })
})

describe('chooseLang', () => {
  it('параметърът е с предимство', () => { expect(chooseLang('en', 'bg-BG')).toBe('en') })
  it('по браузъра', () => {
    expect(chooseLang(undefined, 'bg-BG,bg;q=0.9')).toBe('bg')
    expect(chooseLang(undefined, 'de-DE,de')).toBe('en')
    expect(chooseLang(undefined, null)).toBe('bg')
    expect(chooseLang('xx', 'en-US')).toBe('en')
  })
})

describe('translateContent', () => {
  it('превежда и копира Wi-Fi и телефон', async () => {
    const complete = jest.fn().mockResolvedValue('Ето:\n{"rules":"No noise after 10pm","wifiName":"HACK","faq":[{"q":"Is there AC?","a":"Yes."}]}')
    const out = await translateContent(bg, complete)
    expect(out.rules).toBe('No noise after 10pm')
    expect(out.wifiName).toBe('Net')
    expect(out.wifiPassword).toBe('pw1')
    expect(out.phone).toBe('+359 888 000 000')
    const sent = JSON.parse(complete.mock.calls[0][1])
    expect(sent.wifiPassword).toBeUndefined()
    expect(sent.phone).toBeUndefined()
  })
  it('празно съдържание не вика модела', async () => {
    const complete = jest.fn()
    expect(await translateContent(EMPTY_CONTENT, complete)).toEqual(EMPTY_CONTENT)
    expect(complete).not.toHaveBeenCalled()
  })
  it('хвърля при невалиден отговор или различен брой въпроси', async () => {
    await expect(translateContent(bg, async () => 'sorry')).rejects.toThrow()
    await expect(translateContent(bg, async () => '{"faq":[]}')).rejects.toThrow()
  })
})

import { appendGuestLink } from './guest-message'
describe('appendGuestLink', () => {
  it('добавя линка най-отдолу', () => {
    expect(appendGuestLink('Здравейте', 'https://x/g/abc')).toBe('Здравейте\n\nВсичко за престоя ви (плащане, инструкции, въпроси): https://x/g/abc')
  })
  it('без линк текстът не се променя', () => {
    expect(appendGuestLink('Здравейте', null)).toBe('Здравейте')
  })
})

describe('mapUrl', () => {
  it('приема https линк и празно, отказва друго', () => {
    const ok = parseGuestContent({ mapUrl: ' https://maps.app.goo.gl/abc ' })
    expect(ok.ok && ok.value.mapUrl).toBe('https://maps.app.goo.gl/abc')
    expect(parseGuestContent({ mapUrl: '' }).ok).toBe(true)
    expect(parseGuestContent({ mapUrl: 'javascript:alert(1)' })).toEqual({ ok: false, error: 'Линкът към картата трябва да започва с https://' })
    expect(parseGuestContent({ mapUrl: 'http://x.y' }).ok).toBe(false)
  })
  it('вижда се при потвърдена, не се превежда', async () => {
    const c = contentFromDb({ address: 'ул. Морска 5', mapUrl: 'https://maps.app.goo.gl/abc' })
    const v = buildGuestView({ ...base, content: c, contentEn: EMPTY_CONTENT, lang: 'en' })
    expect(v.state === 'ok' && v.info?.mapUrl).toBe('https://maps.app.goo.gl/abc')
    const sent = jest.fn().mockResolvedValue('{"address":"5 Morska St"}')
    const out = await translateContent(c, sent)
    expect(JSON.parse(sent.mock.calls[0][1]).mapUrl).toBeUndefined()
    expect(out.mapUrl).toBe('https://maps.app.goo.gl/abc')
  })
})
