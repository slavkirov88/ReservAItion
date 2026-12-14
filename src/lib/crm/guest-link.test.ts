import { linkGuest } from './guest-link'

type Call = { op: string; args: unknown[] }

/** Фалшив клиент: пази извикванията, връща подготвени отговори по ред. */
function fakeDb(responses: Array<{ data: unknown; error: unknown }>) {
  const calls: Call[] = []
  let i = 0
  const chain: Record<string, unknown> = {}
  for (const op of ['from', 'select', 'insert', 'eq']) {
    chain[op] = (...args: unknown[]) => { calls.push({ op, args }); return chain }
  }
  chain.maybeSingle = () => Promise.resolve(responses[i++])
  chain.single = () => Promise.resolve(responses[i++])
  return { db: chain as never, calls }
}

describe('linkGuest', () => {
  it('returns null without a valid phone and makes no query', async () => {
    const { db, calls } = fakeDb([])
    expect(await linkGuest(db, 't1', { name: 'Иван', phone: '123' })).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('returns the existing guest id', async () => {
    const { db, calls } = fakeDb([{ data: { id: 'g1' }, error: null }])
    expect(await linkGuest(db, 't1', { name: 'Иван', phone: '0888 123 456' })).toBe('g1')
    expect(calls.some(c => c.op === 'insert')).toBe(false)
  })

  it('creates a guest when none exists', async () => {
    const { db, calls } = fakeDb([{ data: null, error: null }, { data: { id: 'g2' }, error: null }])
    expect(await linkGuest(db, 't1', { name: 'Иван', phone: '0888 123 456' })).toBe('g2')
    const ins = calls.find(c => c.op === 'insert')!.args[0] as Record<string, unknown>
    expect(ins).toMatchObject({ tenant_id: 't1', phone_norm: '359888123456', source: 'reservation', stage: 'booked' })
  })

  it('re-reads after a unique violation', async () => {
    const { db } = fakeDb([
      { data: null, error: null },
      { data: null, error: { code: '23505' } },
      { data: { id: 'g3' }, error: null },
    ])
    expect(await linkGuest(db, 't1', { name: 'Иван', phone: '0888 123 456' })).toBe('g3')
  })

  it('returns null instead of throwing on a database error', async () => {
    const { db } = fakeDb([{ data: null, error: { code: 'XX000', message: 'boom' } }])
    expect(await linkGuest(db, 't1', { name: 'Иван', phone: '0888 123 456' })).toBeNull()
  })
})
