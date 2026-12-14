import { parseGuestCreate, parseGuestPatch, patchColumns } from './guest-body'

describe('guest patch', () => {
  it('rejects empty and unknown fields', () => {
    expect(parseGuestPatch({}).ok).toBe(false)
    expect(parseGuestPatch({ tenant_id: 'x' }).ok).toBe(false)
    expect(parseGuestPatch({ stage: 'nope' }).ok).toBe(false)
  })
  it('normalizes the phone into phone_norm', () => {
    const r = parseGuestPatch({ phone: '0888 123 456', name: ' Иван ' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(patchColumns(r.value)).toEqual({ name: 'Иван', phone: '0888 123 456', phone_norm: '359888123456' })
  })
  it('clears phone_norm for a short phone', () => {
    const r = parseGuestPatch({ phone: '12' })
    if (r.ok) expect(patchColumns(r.value).phone_norm).toBeNull()
  })
})

describe('guest create', () => {
  it('needs a name or a usable phone', () => {
    expect(parseGuestCreate({}).ok).toBe(false)
    expect(parseGuestCreate({ phone: '12' }).ok).toBe(false)
    expect(parseGuestCreate({ name: 'Иван' }).ok).toBe(true)
    expect(parseGuestCreate({ phone: '0888 123 456' }).ok).toBe(true)
  })
  it('rejects unknown fields', () => {
    expect(parseGuestCreate({ name: 'Иван', tenant_id: 'x' }).ok).toBe(false)
  })
})
