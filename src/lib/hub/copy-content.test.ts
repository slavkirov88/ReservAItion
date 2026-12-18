import { EMPTY_CONTENT, type GuestContent } from './guest-page-content'
import { mergeGuestContent, parseCopyBody, sameGroup } from './copy-content'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

describe('mergeGuestContent', () => {
  it('takes everything from the source but keeps the target entrance and Wi-Fi', () => {
    const src: GuestContent = { ...EMPTY_CONTENT, address: 'ул. Бряг 1', parking: 'Безплатен', entrance: 'код 1111', wifiName: 'src', wifiPassword: 'srcpw', faq: [{ q: 'Q', a: 'A' }] }
    const tgt: GuestContent = { ...EMPTY_CONTENT, address: 'старо', entrance: 'код 2222', wifiName: 'tgt', wifiPassword: 'tgtpw' }
    const m = mergeGuestContent(src, tgt)
    expect(m.address).toBe('ул. Бряг 1')
    expect(m.parking).toBe('Безплатен')
    expect(m.faq).toEqual([{ q: 'Q', a: 'A' }])
    expect([m.entrance, m.wifiName, m.wifiPassword]).toEqual(['код 2222', 'tgt', 'tgtpw'])
  })
})

describe('parseCopyBody', () => {
  const parts = { texts: true }
  it('accepts targets and at least one part', () => {
    const r = parseCopyBody({ targetIds: [B, C, B], parts }, A)
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.value.targetIds).toEqual([B, C]); expect(r.value.parts.appliances).toBe(false) }
  })
  it('rejects the source as its own target, no parts, no targets', () => {
    expect(parseCopyBody({ targetIds: [A], parts }, A).ok).toBe(false)
    expect(parseCopyBody({ targetIds: [B], parts: {} }, A)).toEqual({ ok: false, error: 'Избери поне едно нещо за копиране' })
    expect(parseCopyBody({ targetIds: [], parts }, A).ok).toBe(false)
    expect(parseCopyBody({ targetIds: ['x'], parts }, A).ok).toBe(false)
  })
})

describe('sameGroup', () => {
  const props = [
    { id: A, group_label: 'Комплекс Лазур' }, { id: B, group_label: ' комплекс лазур ' }, { id: C, group_label: 'Други' }, { id: 'd', group_label: null },
  ]
  it('finds the other apartments in the same group, ignoring case and spaces', () => {
    expect(sameGroup(props, props[0]).map(p => p.id)).toEqual([B])
  })
  it('is empty without a group', () => expect(sameGroup(props, props[3])).toEqual([]))
})
