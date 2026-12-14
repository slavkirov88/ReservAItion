import { ownerColumns, parseOwnerCreate, parseOwnerLead, parseOwnerPatch } from './owner-body'

describe('owner bodies', () => {
  it('create needs a name and rejects unknown fields', () => {
    expect(parseOwnerCreate({}).ok).toBe(false)
    expect(parseOwnerCreate({ name: 'Иван', tenant_id: 'x' }).ok).toBe(false)
    expect(parseOwnerCreate({ name: 'Иван' }).ok).toBe(true)
  })
  it('patch rejects empty and bad stage', () => {
    expect(parseOwnerPatch({}).ok).toBe(false)
    expect(parseOwnerPatch({ stage: 'nope' }).ok).toBe(false)
  })
  it('stage change stamps stage_changed_at and phone is normalized', () => {
    const r = parseOwnerPatch({ stage: 'signed', phone: '0888 123 456' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(ownerColumns(r.value, '2026-12-14T10:00:00Z')).toEqual({
      stage: 'signed', stage_changed_at: '2026-12-14T10:00:00Z', phone: '0888 123 456', phone_norm: '359888123456',
    })
  })
  it('lead needs a phone or an email', () => {
    expect(parseOwnerLead({ name: 'Иван' }).ok).toBe(false)
    expect(parseOwnerLead({ name: 'Иван', phone: '0888123456', source: 'meta' }).ok).toBe(true)
    expect(parseOwnerLead({ name: 'Иван', email: 'a@b.bg', source: 'tiktok' }).ok).toBe(false)
  })
})

describe('owner lead cleaning', () => {
  it('strips asterisks and extra spaces from email fields', () => {
    const r = parseOwnerLead({ name: '* Поли   Богатова *', phone: '* 0878616131 *', location: '*Приморско*' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toMatchObject({ name: 'Поли Богатова', phone: '0878616131', location: 'Приморско' })
  })
})
